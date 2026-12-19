import {openLTExport} from './ltui.mjs'
import {mirrorDefaults,mirrorInputs,mirrorSurface,editMirrorValue,adjustMirrorFocus,solveMirror,mirrorProfile,mirrorJSON,readMirrorJSON,mirrorTrace,miFmt} from './mirror.mjs'
import {mirrorSTEP} from './mistep.mjs'
import {drawMirror} from './miplots.mjs'
import {xeErrors,xeFile} from './xenon.mjs'
import {arcOffset} from './arc.mjs'
import {icon} from './icons.mjs'

export function initMirror({modal,toast,storage,lamp}){
  const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
  const press=(el,on)=>el.setAttribute('aria-pressed',String(on))
  const fmt=(x,n=7)=>Number.isFinite(x)?miFmt(x,n):'—'
  const xyz=a=>'('+a.map(v=>fmt(v,12)).join(', ')+')'
  const canvas=$('miCanvas'),preview=$('miPreview')
  let p={...mirrorDefaults},view='section',m,source,trace,drag
  const angle={yaw:.7,tilt:.22}
  try{
    const saved=JSON.parse(localStorage.getItem(storage))
    if(saved&&['foci','conic'].includes(saved.mode))p=mirrorInputs(saved)
  }catch{}
  function draw(){
    if(!m||$('miPage').hidden)return
    drawMirror(canvas,m,source,view,angle,trace)
  }
  function render(){
    for(const b of all('[data-miview]'))press(b,b.dataset.miview===view)
    const spot=view==='spot',align=view==='align',solid=view==='solid'
    canvas.classList.toggle('interactive',solid)
    canvas.setAttribute('aria-label',({section:'F₁ 至 F₂ 理想反射光路',solid:'椭球镜三维旋转预览',align:'两个圆柱左端面中心与第一焦点重合',spot:'第二焦平面光线落点'})[view])
    $('miHeading').textContent=spot?'第二焦平面':'面型与光路'
    $('miBadge').textContent=spot?'网页估算':'理论值'
    $('miNote').textContent=spot?'只算一次理想镜面反射，忽略电极、泡壳、遮挡和多次反射。未运行 LightTools。':
      '理想点源光路用于检查几何关系。实际氙灯有尺寸，焦斑请查看“焦面采样”。'
    $('miMetrics').innerHTML=''
    $('miStatus').textContent=''
    if(!m)return
    if(spot&&!trace)trace=mirrorTrace(m,source)
    const metrics=spot?[
      ['发射样本',trace.count,'条'],['镜面截获功率比',trace.intercepted*100,'%'],['到达焦面功率比',trace.planeFraction*100,'%'],['包围能量 R80',trace.r80,'mm']
    ]:[
      ...(p.mode==='foci'?[['顶点曲率半径 R',m.R,'mm'],['圆锥常数 K',m.K,'']]:[['顶点至 F₁',m.near,'mm'],['顶点至 F₂',m.far,'mm']]),
      ['环带轴向深度',m.depth,'mm'],['收集立体角',m.omega,'sr']
    ]
    $('miMetrics').innerHTML=metrics.map(([label,v,unit])=>{
      const s=fmt(v,spot?5:6)
      return '<div class="metric"><span>'+label+'</span><div class="'+(s.length>(unit?7:9)?'longValue':'')+'" title="'+fmt(v,14)+'">'+s+'<small>'+unit+'</small></div></div>'
    }).join('')
    const messages=spot?['击中镜面 '+trace.hitCount+' 条','到达焦面 '+trace.points.length+' 条','反射率 '+fmt(m.rho)+'%']:
      align?['左端面中心与 F₁ 重合','球心沿 '+m.axis+' 偏移 '+fmt(arcOffset(source.arc))+' mm']:
      solid?['旋转椭球面','轴向厚度 '+fmt(m.thickness)+' mm','镜口朝 '+m.axis]:
      ['顶点至 F₁  '+fmt(m.near)+' mm','顶点至 F₂  '+fmt(m.far)+' mm','近轴放大率 |M| = '+fmt(m.mag)]
    $('miStatus').innerHTML=messages.map((s,i)=>'<span><i>'+icon((spot?['mirror','points','pulse']:align?['locate','sphere']:solid?['cube','ruler','locate']:['locate','locate','ruler'])[i])+'</i>'+s+'</span>').join('')
    draw()
  }
  function refresh(){
    source=lamp.assembly()
    const result=solveMirror(p,source)
    m=result.m;trace=null
    const errs=result.errs
    const surface=m||mirrorSurface(p)
    // Preserve the typed text and caret in the input pair being edited.
    for(const el of fields){
      const key=el.dataset.mi
      if(key in p)el.title=titles.get(el)
      else{
        const v=surface[key]
        el.value=Number.isFinite(v)?miFmt(v,key==='near'||key==='far'?7:9):''
        el.title=Number.isFinite(v)?'自动换算，输入可修改 · '+fmt(v,14):''
      }
    }
    for(const b of nudges){
      const key=b.dataset.nudge
      const value=p.mode==='foci'?p[key]:surface[key]
      b.disabled=!Number.isFinite(value)
    }
    for(const el of all('[data-mi]'))el.setAttribute('aria-invalid',String(!!errs[el.dataset.mi]))
    $('miError').hidden=!!m;canvas.hidden=!m
    $('miError').textContent=Object.values(errs).join('\n')
    $('miExport').disabled=$('miDetails').disabled=!m
    $('miLock').innerHTML='<i>'+icon('check')+'</i>双柱左端面中心 = 第一焦点 F₁'
    $('miAxis').textContent=(lamp.isComposite()?'灯轴 ':'组合副本 · ')+source.axis
    const list=[['镜顶点 V',m?.vertex],['左端面 F₁',m?.left],['远焦点 F₂',m?.f2],['阴极斑球心',m?.spot]]
    $('miPositions').innerHTML='<b>坐标 (mm)</b><b>X</b><b>Y</b><b>Z</b>'+list.map(([k,v])=>'<span>'+k+'</span>'+(v||[null,null,null]).map(x=>'<span title="'+fmt(x,14)+'">'+fmt(x,6)+'</span>').join('')).join('')
    if(m)try{localStorage.setItem(storage,JSON.stringify(mirrorInputs(p)))}catch{}
    render()
  }
  const fields=all('[data-mi]'),nudges=all('[data-nudge]')
  const titles=new Map(fields.map(el=>[el,el.title]))
  function sync(){
    for(const el of fields){
      const value=p[el.dataset.mi]
      el.value=Number.isFinite(value)?miFmt(value,14):''
    }
    refresh()
  }
  function stepFocus(key,sign){
    const next=adjustMirrorFocus(p,key,sign*Number($('miStep').value))
    if(next===p)return
    if(next[key]<.01||next[key]>1e6){toast('焦距应在 0.01 至 1000000 mm 之间');return}
    p=next
    sync()
  }
  for(const b of nudges)b.onclick=()=>stepFocus(b.dataset.nudge,Number(b.dataset.sign))
  for(const el of fields){
    const key=el.dataset.mi
    el.oninput=()=>{
      p=editMirrorValue(p,key,el.valueAsNumber)
      refresh()
    }
    if(key==='near'||key==='far')el.onkeydown=e=>{
      if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return
      e.preventDefault()
      stepFocus(key,e.key==='ArrowUp'?1:-1)
    }
  }
  for(const b of all('[data-miview]'))b.onclick=()=>{view=b.dataset.miview;render()}
  canvas.onpointerdown=e=>{
    if(view!=='solid'||!m)return
    drag={x:e.clientX,y:e.clientY,...angle};canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!drag||view!=='solid')return
    angle.yaw=drag.yaw+(e.clientX-drag.x)*.012
    angle.tilt=Math.max(-1.4,Math.min(1.4,drag.tilt+(e.clientY-drag.y)*.012))
    draw()
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null}
  canvas.ondblclick=()=>{angle.yaw=.7;angle.tilt=.22;draw()}
  function full(on){
    preview.classList.toggle('miFull',on)
    press($('miExpand'),on)
    $('miExpand').firstElementChild.innerHTML=icon(on?'collapse':'expand')
    $('miExpand').setAttribute('aria-label',on?'退出全屏预览':'全屏反射镜预览')
  }
  $('miExpand').onclick=()=>full(!preview.classList.contains('miFull'))
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&preview.classList.contains('miFull'))full(false)})
  new ResizeObserver(draw).observe(canvas.parentElement)
  $('miLamp').onclick=()=>{lamp.showComposite();$('goXe').click()}
  $('miPlace').onclick=()=>{
    const axes=['+Z','-Z','+X','-X','+Y','-Y']
    const inputs=['x','y','z'].map(k=>'<label>第一焦点 '+k.toUpperCase()+'<span class="box"><input id="miCoord'+k+'" type="number" step="any" value="'+(Number.isFinite(source[k])?source[k]:'')+'"><em>mm</em></span></label>').join('')
    modal('定位氙灯与椭球镜','<p>以下坐标同时定位第一焦点和两个圆柱的左端面中心。镜口朝向阳极，镜体随氙灯一起移动。</p><div class="row miPlaceGrid">'+inputs+
      '<label>阴极 → 阳极<span class="box select"><select id="miDirection">'+axes.map(a=>'<option'+(a===source.axis?' selected':'')+'>'+a+'</option>').join('')+'</select><i>'+icon('chevron')+'</i></span></label></div>'+
      '<p>应用后同步更新“氙灯建模”中的双柱一球模型及导出光线的全局坐标。</p><div id="miEditError" class="errors" role="alert" hidden></div>','应用位置',()=>{})
    $('ok').onclick=()=>{
      const model={...source,axis:$('miDirection').value}
      for(const k of ['x','y','z'])model[k]=$('miCoord'+k).valueAsNumber
      const err=Object.values(xeErrors(model))[0]
      if(err){$('miEditError').hidden=false;$('miEditError').textContent=err;return}
      lamp.setAssembly(model);$('modal').close();refresh();toast('已同步氙灯左端面与第一焦点')
    }
  }
  $('miReset').onclick=()=>modal('重置椭球镜','<p>恢复示例镜面、厚度和反射率，保留当前氙灯坐标、尺寸和切趾数据。</p>','确认重置',()=>{
    p={...mirrorDefaults};$('miStep').value='1';view='section';sync()
  })
  $('miLoad').onclick=()=>$('miFile').click()
  $('miFile').onchange=async e=>{
    const f=e.target.files[0];e.target.value=''
    if(!f)return
    try{
      if(f.size>16*1024*1024)throw Error('文件超过 16 MB')
      const next=readMirrorJSON(await f.text())
      modal('导入组合模型','<p>将同时更新反射镜和氙灯，重新计算坐标及面型。镜口直径 '+fmt(next.p.diameter)+' mm，灯轴 '+next.lamp.axis+'。如需保留旧设计，请先导出组合 JSON。</p>','确认导入',()=>{
        p=next.p;lamp.setAssembly(next.lamp);view='section';sync();toast('已导入氙灯与反射镜')
      })
    }catch(error){toast(error instanceof SyntaxError?'文件不是有效的 JSON':'导入失败，'+error.message)}
  }
  const help='<h3>先定位氙灯，再设置反射镜</h3><p>共用的左端面中心固定在 F₁。选择“位置与轴向”设置全局坐标，或在“氙灯建模”里编辑双柱一球、功率比和角度切趾。若原光源为单体，镜面页使用同位置的双柱一球副本，点击“编辑氙灯”切换为组合模型。</p>'+
    '<h3>调节近焦距与远焦距</h3><p>直接输入 f₁、f₂，或用加减按钮和键盘上下键按步长微调。两个焦距都从理论顶点起算，必须满足 0 &lt; f₁ &lt; f₂。改变 f₁ 时镜体随动，改变 f₂ 时第二焦点移动。第一焦点始终锁定在双柱左端面中心。也可编辑 R、K 反算两焦距，最后编辑的一组用作设计输入。</p>'+
    '<h3>面型约定</h3><p>从镜面理论顶点 V 沿灯轴到 F₁、F₂ 的距离分别为 f₁ 和 f₂，开孔后仍沿用这个顶点。V = F₁ − f₁ w，F₂ = F₁ + (f₂ − f₁) w，w 为阴极指向阳极的单位向量。左侧指局部光轴的起点。</p>'+
    '<p>a = (f₁ + f₂)/2，b² = f₁ f₂，e = (f₂ − f₁)/(f₂ + f₁)，R = b²/a，K = −e²。镜面满足 r² = 2Rz − (1 + K)z²，z 从 V 起算。仅取近顶点到赤道前的部分，镜口直径小于 2b，顶孔直径可设为 0。背面由正面逆灯轴平移 t 得到。</p>'+
    '<h3>LightTools 宏</h3><p>在“导出模型”里选择宏。支持单独镜体和镜体加组合氙灯。自动导入 STEP 尚待 LT 9.0 实机验证。可取消自动导入，运行宏后手动加载同一份 STEP。镜体保留顶孔与轴向厚度。请核对定位点，给凹面指定反射属性。添加光线时不再插入发光区参考实体，以免额外遮挡。</p>'+
    '<h3>参数与估算的范围</h3><p>初始焦距 20、680 mm，镜口 150 mm、顶孔 45 mm、轴向厚度 3 mm、反射率 86% 均为可改示例。请按实物尺寸和波段更新。收集立体角按 F₁ 处的几何视角计算，不能直接用作配光效率。</p>'+
    '<p>焦面采样采用当前双柱一球与角度切趾，最多重采样 2 万条发射光线。只统计命中有效镜面且反射后能到达 F₂ 平面的光线，按光线权重和恒定反射率计算功率比。R80 以 F₂ 为圆心包围到达功率的 80%。没有计入直达光、遮挡、散射、多次反射或波长依赖。三维预览使用离散网格，STEP 使用解析曲面。</p>'
  $('miHelp').onclick=$('miInfo').onclick=()=>modal('椭球反射镜使用说明',help)
  $('miDetails').onclick=()=>{
    const data=[['理论顶点 V',xyz(m.vertex)],['第一焦点 F₁ / 左端面',xyz(m.f1)],['第二焦点 F₂',xyz(m.f2)],['球心',xyz(m.spot)],['椭球中心',xyz(m.center)],['光轴',m.axis],['顶点至 F₁ / F₂',fmt(m.near,12)+' / '+fmt(m.far,12)],['长半轴 a / 短半轴 b',fmt(m.a,12)+' / '+fmt(m.b,12)],['偏心率 e',fmt(m.e,12)],['顶点半径 R',fmt(m.R,12)],['圆锥常数 K',fmt(m.K,12)],['内缘 / 外缘矢高',fmt(m.start,12)+' / '+fmt(m.end,12)],['从阴极方向起算的极角',fmt(m.alpha)+'° 至 '+fmt(m.beta)+'°'],['F₂ 边缘会聚半角',fmt(m.outputAngle)+'°']]
    modal('建模参数 · mm','<p>全局坐标按 X、Y、Z 排列。曲率半径按局部镜口朝正轴为正。请核对外部软件坐标及符号。</p><div class="miData">'+data.map(([k,v])=>'<b>'+k+'</b><span>'+v+'</span>').join('')+'</div>')
  }
  function save(kind){
    const [data,name,type]={
      assembly:[()=>[mirrorSTEP(m,source,true)],'Assembly.step','model/step'],
      mirror:[()=>[mirrorSTEP(m,source)],'Reflector.step','model/step'],
      rays:[()=>Array.from(xeFile(source)),'Xenon.txt','text/plain'],
      profile:[()=>[mirrorProfile(m)],'Profile.csv','text/csv'],
      json:[()=>[mirrorJSON(p,source)],'Mirror.json','application/json']
    }[kind]
    try{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob(data(),{type}))
      a.download='LensGrid_'+name
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      toast('已生成 '+a.download)
    }catch{toast('生成失败，请检查参数或减少光线数量')}
  }
  $('miExport').onclick=()=>{
    if(!m)return
    const list=[['ltb','code','LightTools 宏 (.ltb)','导入镜体与定位点 · 可选同时带上组合氙灯光线'],
      ['assembly','cube','装配参考模型 (.step)','镜体、两个圆柱和阴极斑球 · 用于核对左端面与 F₁'],
      ['mirror','mirror','反射镜实体 (.step)','解析椭球面与背面、顶孔 · 单位 mm'],
      ['rays','lamp','组合氙灯光线 (.txt)','ASCII RDF 2.0 · '+source.count+' 条 · 起点 μm · 含角度分布'],
      ['profile','sheet','镜面轮廓 (.csv)','257 点 · 半径、前后矢高、全局坐标与法线'],
      ['json','code','组合参数 (.json)','含氙灯、切趾及镜面设置，可导入恢复']]
    modal('导出氙灯与椭球镜','<p>F₁ = 左端面中心 '+xyz(m.f1)+' mm，光轴 '+m.axis+'。所有文件使用同一个全局坐标系。</p><div class="xeDownloads">'+list.map(([k,ic,title,detail])=>'<button data-misave="'+k+'"><i>'+icon(ic)+'</i><span><b>'+title+'</b><small>'+detail+'</small></span><i>'+icon('download')+'</i></button>').join('')+'</div>'+
      '<p class="xeFine">STEP 只含几何。装配中的三个发光区实体互相嵌套，仅供对位。做追迹时请用反射镜单体和光线 TXT，在 LightTools 中给凹面设置反射属性，避免重复平移。尚未在 LightTools 9.0 实机验证。</p>','关闭')
    for(const b of all('[data-misave]'))b.onclick=()=>{
      if(b.dataset.misave!=='ltb')return save(b.dataset.misave)
      $('modal').close()
      openLTExport({modal,toast,mirror:mirrorInputs(p),lamp:{...source},back:$('miExport').onclick})
    }
  }
  sync()
  return {refresh,exitFull:()=>full(false)}
}
