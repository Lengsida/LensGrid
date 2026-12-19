import {ltDefaultFolder,ltFolder,ltPlan} from './ltmacro.mjs'
import {ltDownloadBlob} from './ltpackage.mjs'
import {icon} from './icons.mjs'

// Both export dialogs share a single workflow. The path is a literal for LT
// on a Windows PC, never a browser upload destination.
let ltLastFolder=ltDefaultFolder
export function openLTExport({modal,toast,lamp,mirror=null,back}){
  const $=id=>document.getElementById(id)
  const coords=[lamp.x,lamp.y,lamp.z].join(', ')
  const title=(mirror?'椭球镜':'氙灯')+' · LightTools 宏'
  const caption=mirror?'F₁ = 双柱左端面中心 ('+coords+') mm · 灯轴 '+lamp.axis:
    (lamp.shape==='composite'?'双柱一球 · 左端面':'单体光源 · 中心')+' ('+coords+') mm · 灯轴 '+lamp.axis
  const raySummary=lamp.count.toLocaleString('en-US')+' 条光线 · '+(lamp.flux===null?'归一化 1 W':lamp.flux+' W')+' · '+(lamp.angle?'按当前角度分布':'各向同性')+' · '+(lamp.spectrum?'自定义光谱':lamp.wavelength+' nm')
  modal(title,'<div class="ltForm"><p class="ltCaption">'+caption+'</p>'+
    (mirror?'<label class="ltOption"><input id="ltTogether" type="checkbox">同时导入组合氙灯光线</label>':'')+
    '<p id="ltRays" class="ltSummary">'+raySummary+'。采用光线数据源，保留全局坐标，不生成发光实体。</p>'+
    (mirror?'<div class="ltMir"><label class="ltOption"><input id="ltPoints" type="checkbox" checked>标出顶点、双焦点和口径边缘</label>'+
      '<label class="ltOption"><input id="ltAutoStep" type="checkbox" checked>尝试自动导入 STEP 镜体</label>'+
      '<p class="ltHint">ImportSTEP 命令待核实。若不支持，在“文件 → 导入 → STEP”载入镜体。请手动给凹面设置 '+mirror.rho+'% 镜面反射率。</p></div>':'')+
    '<label class="ltFolder">电脑上的数据文件夹<span class="box"><input id="ltPath" maxlength="150" spellcheck="false" autocomplete="off" aria-describedby="ltHow"></span></label>'+
    '<p class="ltHint" id="ltHow">请先在 Windows 建好该文件夹，使用英文路径。在毫米制空白模型中运行宏，尚未在 LightTools 9.0 实机验证。</p>'+
    '<div class="ltChoices"><button id="ltSingle" class="outline"><i>'+icon('code')+'</i>下载单个宏 (.ltb)</button>'+
      '<button id="ltBundle" class="primary"><i>'+icon('download')+'</i>下载宏包 (.zip)</button></div>'+
    '<p id="ltGuide" class="ltHint"></p><p id="ltStatus" role="status" hidden></p></div>','返回')
  const dialog=$('modal'),field=$('ltPath'),status=$('ltStatus'),single=$('ltSingle'),pack=$('ltBundle')
  field.value=ltLastFolder
  const withLamp=()=>!mirror||$('ltTogether').checked
  const items=()=>[mirror?'镜体 STEP':'',withLamp()?'光线 TXT':''].filter(Boolean).join(' 和 ')
  const pathError=()=>{
    try{ltFolder(field.value);return ''}catch(e){return e.message}
  }
  function message(s,error=false){
    status.hidden=!s;status.textContent=s;status.classList.toggle('ltProblem',error)
  }
  function refresh(){
    $('ltRays').hidden=!withLamp()
    const err=pathError()
    field.setAttribute('aria-invalid',String(!!err))
    const noAction=mirror&&!withLamp()&&!$('ltAutoStep').checked&&!$('ltPoints').checked
    single.disabled=pack.disabled=!!(err||noAction)
    $('ltGuide').textContent='单个宏运行时会在该目录写出'+items()+'。推荐使用宏包，解压后将 .ltb 和数据文件直接放入上述目录，保留原文件名。'
    message(err||(noAction?'请至少选择一个宏操作。':''),!!(err||noAction))
  }
  $('ok').onclick=()=>{dialog.close();back()}
  field.oninput=refresh
  if(mirror)for(const key of ['ltTogether','ltAutoStep','ltPoints'])$(key).onchange=refresh
  refresh()
  async function download(bundle){
    const controls=Array.from(dialog.querySelectorAll('.ltForm input,.ltForm button'))
    const button=bundle?pack:single
    const label=button.innerHTML
    try{
      const tag=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('')
      const plan=ltPlan({lamp,mirror,tag,folder:field.value,includeLamp:withLamp(),
        points:!!mirror&&$('ltPoints').checked,autoStep:!!mirror&&$('ltAutoStep').checked})
      ltLastFolder=ltFolder(field.value)
      for(const c of controls)c.disabled=true
      message('正在生成'+items()+'，请保持面板打开。')
      const blob=await ltDownloadBlob(plan,bundle,percentage=>{
        if(!dialog.open||!field.isConnected)throw Error('已取消导出')
        button.textContent='生成中 '+percentage+'%'
      })
      if(!dialog.open||!field.isConnected)return
      const a=document.createElement('a')
      a.download=plan.stem+(bundle?'.zip':'.ltb')
      a.href=URL.createObjectURL(blob)
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      dialog.close()
      toast(bundle?'宏包已生成，请解压到所填目录':'已生成 .ltb，请确认数据文件夹存在')
    }catch(error){message(error.message||'生成失败，请改用宏包或减少光线数。',true)}
    finally{
      for(const c of controls)c.disabled=false
      button.innerHTML=label
    }
  }
  single.onclick=()=>download(false)
  pack.onclick=()=>download(true)
}
