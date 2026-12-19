import {openLTExport} from './ltui.mjs'
import {xeSampleText,xeSampleMesh,isXeMesh,isXeVL,isXeVLText,isXeSample,xeMeshInfo,xeMeshText} from './apod.mjs'
import {arcDefaults,arcOffset,arcParts,arcErrors,arcIsPaper,arcLabels,arcColors} from './arc.mjs'
import {xeComposite,xePolarAxis,xeArcModel,xeDefaults,xeErrors,xeSampler,xeVolume,xeLength,xeJSON,readXeJSON,readXeCurve,xeFile} from './xenon.mjs'
import {xeVolumeSVG,xePolarSVG,xeSpectrumSVG} from './xeplots.mjs'
import {icon} from './icons.mjs'

export function initXenon({modal,toast,storage}){
  const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
  const press=(el,value)=>el.setAttribute('aria-pressed',String(value))
  const shapes={composite:'双柱一球',sphere:'球体',ellipsoid:'椭球',cylinder:'圆柱'}
  const fmt=v=>String(+v.toPrecision(6))
  let p={...xeComposite},tab='volume',samples=true,invalid=false,busy=false
  try{
    const saved=localStorage.getItem(storage)
    if(saved){
      p=readXeJSON(saved)
      // Migrate only the untouched, automatically saved example from the previous release.
      if(p.angle===null&&!localStorage.getItem(storage+'.mesh')&&Object.keys(xeDefaults).every(k=>k==='angle'||p[k]===xeDefaults[k]))p.angle=xeSampleMesh
    }
    localStorage.setItem(storage+'.mesh','1')
  }catch{}
  let lastArc=p.arc||arcDefaults
  // Keep the inactive geometry in this browser, separate from exported models.
  try{
    if(p.shape==='composite'){
      const other=JSON.parse(localStorage.getItem(storage+'.singleSize'))
      if(other&&[other.diameter,other.length].every(v=>Number.isFinite(v)&&v>=.001&&v<=1000)){
        p.diameter=other.diameter;p.length=other.length
      }
    }else{
      const other=JSON.parse(localStorage.getItem(storage+'.arc'))
      if(!Object.keys(arcErrors(other)).length)lastArc=other
    }
  }catch{}
  function changeShape(shape){
    if(shape==='composite'){
      p.arc=lastArc
      if(!Number.isFinite(p.diameter))p.diameter=xeDefaults.diameter
      if(!Number.isFinite(p.length))p.length=xeDefaults.length
    }else{
      delete p.arc
      if(location.hash==='#xenon-composite')try{history.replaceState(null,'','#xenon')}catch{}
    }
    p.shape=shape
    tab='volume'
    sync()
  }
  function sync(){
    for(const el of all('[data-xe]'))el.value=p[el.dataset.xe]??''
    refresh()
  }
  function refresh(){
    const errors=xeErrors(p)
    invalid=Object.keys(errors).length>0
    if(!invalid)try{
      localStorage.setItem(storage,xeJSON(p))
      localStorage.setItem(storage+'.arc',JSON.stringify(lastArc))
      localStorage.setItem(storage+'.singleSize',JSON.stringify({diameter:p.diameter,length:p.length}))
    }catch{}
    const composite=p.shape==='composite'
    $('xeSingleSize').hidden=composite
    $('arcEdit').hidden=!composite
    $('xeAxisLabel').textContent=composite?'阴极 → 阳极':'灯轴方向'
    for(const el of all('.xeOrigin'))el.textContent=composite?'阴极':'中心'
    if(composite){
      const a=p.arc
      $('arcRatio').textContent=[a.spotP,a.coreP,a.outerP].map(fmt).join(' ∶ ')
      $('arcRatio').title=$('arcRatio').textContent
    }
    $('xeLength').readOnly=p.shape==='sphere'
    if($('xeLength').readOnly)$('xeLength').value=Number.isFinite(p.diameter)?p.diameter:''
    for(const el of all('[data-xe]'))el.setAttribute('aria-invalid',String(!!errors[el.dataset.xe]))
    for(const b of all('[data-geometry]'))press(b,b.dataset.geometry===p.shape)
    $('xeGenerate').disabled=invalid||busy
    $('xeAngleText').textContent=isXeMesh(p.angle)?(isXeVL(p.angle)?'V-L':isXeSample(p.angle)?'样例':'切趾')+' · '+xeMeshInfo(p.angle).count:p.angle?'自定义 · '+p.angle.length+' 点':'各向同性'
    $('xeWaveText').textContent=p.spectrum?'自定义 · '+p.spectrum.length+' 点':'单色 · '+p.wavelength+' nm'
    $('xeError').hidden=!invalid
    $('xeError').textContent=Object.values(errors).join('。')
    const example=Object.keys(xeDefaults).every(key=>key==='angle'?isXeSample(p.angle):xeDefaults[key]===p[key])
    $('xeKind').textContent=composite?(arcIsPaper(p.arc)?'论文参数 · 三个面光源':'自定义 · 三个面光源'):example?'示例 · 均匀体光源':'均匀体光源'
    $('xeBadge').textContent=p.flux===null?'归一化模型':'等效模型'
    $('xeNote').textContent=(p.flux===null?'1 W 为归一化值。':'辐射功率取输入值。')+'额定电功率不参与换算。仅生成发射光线，未进行光线追迹。'
    const metric=v=>fmt(v).length>8?v.toExponential(2):fmt(v)
    const watts=v=>v>=.001&&v<1000?String(+v.toFixed(5)):metric(v)
    const parts=composite?arcParts(p.arc):[]
    if(composite)$('xeNote').textContent=(p.flux===null?'按 1 W 归一化。':'辐射功率按输入值分配。')+'额定电功率不参与换算。表面发射方向为近似，未做光线追迹。'
    const metrics=composite?[...parts.map(q=>[arcLabels[q.id],watts(q.fraction*(p.flux??1)),'W']),['总辐射功率',metric(p.flux??1),'W']]:[['发光体积',metric(xeVolume(p)),'mm³'],['总辐射功率',metric(p.flux??1),'W'],['光线数量',p.count.toLocaleString('en-US'),'条'],['单条功率',metric((p.flux??1)*1000/p.count),'mW']]
    $('xeMetrics').innerHTML=metrics.map(([name,val,unit])=>'<div class="metric"><span>'+name+'</span><div class="'+(val.length>7?'longValue':'')+'">'+(invalid?'—':val)+'<small>'+unit+'</small></div></div>').join('')
    if(composite)parts.forEach((q,i)=>{$('xeMetrics').children[i].firstElementChild.style.color=arcColors[q.id]})
    draw()
  }
  function draw(){
    if($('xePage').hidden)return
    const svg=$('xeSvg'),table=$('xeTable')
    for(const b of all('[data-plot]'))press(b,b.dataset.plot===tab)
    $('xeSamples').hidden=tab!=='volume'
    $('xeEditAngle').hidden=tab!=='angle'
    press($('xeSamples'),samples)
    table.hidden=invalid||tab!=='rays'
    svg.toggleAttribute('hidden',invalid||tab==='rays')
    if(invalid){$('xeStatus').textContent='请修正输入后生成光源';return}
    const center=[p.x,p.y,p.z].map(fmt).join(', ')
    const composite=p.shape==='composite'
    const zero='0° '+(composite?'指向阴极 ':'沿 ')+xePolarAxis(p)
    const [name,info]={
      volume:composite?['双柱一球 · 三个面光源','阴极 ('+center+') mm · 球心偏移 '+fmt(arcOffset(p.arc))+' mm']:[shapes[p.shape]+' · 均匀体发光','中心 ('+center+') mm'],
      angle:[$('xeAngleText').textContent,isXeMesh(p.angle)?'峰值 '+xeMeshInfo(p.angle).peak+' · '+zero:zero+' · 轴对称'],
      spectrum:[$('xeWaveText').textContent,p.spectrum?'按光谱功率密度采样':'单波长近似'],
      rays:['前 '+Math.min(100,p.count)+' 条 · 全局坐标','方向余弦 (l, m, n) · 起点 mm']
    }[tab]
    $('xeStatus').innerHTML='<span><i>'+icon(tab==='volume'?'lamp':tab==='rays'?'table':tab==='angle'?'polar':'pulse')+'</i><b>'+name+'</b></span><span>'+info+'</span>'
    if(tab==='angle'&&isXeMesh(p.angle)){
      const file=document.createElement('span')
      file.className='meshName'
      file.textContent=p.angle.name||'粘贴数据'
      file.title=file.textContent
      $('xeStatus').firstElementChild.append(file)
    }
    if(tab==='rays'){
      const next=xeSampler(p)
      let rows=''
      for(let i=1;i<=Math.min(100,p.count);i++){
        const r=next()
        rows+='<tr><td>'+i+'</td>'+(composite?'<td style="color:'+arcColors[r.source]+'">'+arcLabels[r.source]+'</td>':'')+[...r.pos,...r.direction,r.nm].map(v=>'<td>'+v.toFixed(5)+'</td>').join('')+'</tr>'
      }
      table.innerHTML='<table><thead><tr><th>序号</th>'+(composite?'<th>子光源</th>':'')+'<th>X</th><th>Y</th><th>Z</th><th>l</th><th>m</th><th>n</th><th>λ (nm)</th></tr></thead><tbody>'+rows+'</tbody></table>'
      return
    }
    const w=svg.clientWidth,h=svg.clientHeight
    if(!w||!h)return
    svg.setAttribute('viewBox','0 0 '+w+' '+h)
    svg.setAttribute('aria-label',name+'，'+info)
    svg.innerHTML=tab==='volume'?xeVolumeSVG(p,w,h,samples):tab==='angle'?xePolarSVG(p,w,h):xeSpectrumSVG(p,w,h)
  }
  function preview(){
    if(matchMedia('(width < 900px)').matches)$('xePreview').scrollIntoView({block:'start'})
  }
  $('xeReturn').onclick=preview
  for(const b of all('[data-plot]'))b.onclick=()=>{tab=b.dataset.plot;draw()}
  for(const b of all('[data-geometry]'))b.onclick=()=>changeShape(b.dataset.geometry)
  for(const el of all('[data-xe]'))el.oninput=()=>{
    const k=el.dataset.xe
    p[k]=k==='axis'?el.value:el.value===''&&!el.validity.badInput&&['flux','electrical'].includes(k)?null:el.valueAsNumber
    refresh()
  }
  const arcFields=all('[data-arc]')
  function inspectArc(){
    const a=Object.fromEntries(arcFields.map(el=>[el.dataset.arc,el.valueAsNumber]))
    const err=arcErrors(a),ok=!Object.keys(err).length
    for(const el of arcFields)el.setAttribute('aria-invalid',String(!!err[el.dataset.arc]))
    $('arcOffset').textContent=Number.isFinite(a.gap)&&!err.gap?fmt(arcOffset(a))+' mm (0.07 L)':'—'
    $('arcError').textContent=Object.values(err).join('。')
    $('arcError').hidden=ok
    $('arcApply').disabled=!ok
    $('arcReadout').hidden=!ok
    for(const id of Object.keys(arcLabels))$(id+'Share').textContent='—'
    if(ok){
      const parts=arcParts(a)
      for(const q of parts)$(q.id+'Share').textContent=(100*q.fraction).toFixed(2)+'%'
      $('arcReadout').textContent=(arcIsPaper(a)?'论文参考':'自定义')+' · 阴极斑与核心区合计 '+(100*(parts[0].fraction+parts[1].fraction)).toFixed(2)+'%　·　0° 沿 '+xePolarAxis(p)
      return a
    }
  }
  function fillArc(a){
    for(const el of arcFields)el.value=a[el.dataset.arc]
    inspectArc()
  }
  for(const el of arcFields)el.oninput=inspectArc
  $('arcEdit').onclick=()=>{fillArc(p.arc);$('arcDialog').showModal();$('arcDialog').scrollTop=0}
  $('arcReset').onclick=()=>fillArc(arcDefaults)
  $('arcClose').onclick=$('arcCancel').onclick=()=>$('arcDialog').close()
  $('arcApply').onclick=()=>{
    const arc=inspectArc()
    if(!arc)return
    lastArc=p.arc=arc
    $('arcDialog').close()
    tab='volume';refresh();preview()
  }
  $('xeSamples').onclick=()=>{samples=!samples;draw()}
  function full(on){
    $('xePreview').classList.toggle('xeFull',on)
    document.body.classList.toggle('xeFullscreen',on)
    press($('xeExpand'),on)
    $('xeExpand').innerHTML='<i>'+icon(on?'collapse':'expand')+'</i>'
    $('xeExpand').setAttribute('aria-label',on?'退出光源全屏':'全屏光源预览')
  }
  $('xeExpand').onclick=()=>full(!$('xePreview').classList.contains('xeFull'))
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('xePreview').classList.contains('xeFull'))full(false)
  })
  new ResizeObserver(draw).observe($('xePreview').querySelector('.stage'))
  let kind='angle',custom=false,sourceName='',pending=0,loading=false
  const curveError=msg=>{
    $('xeCurveError').hidden=!msg
    $('xeCurveError').textContent=msg
  }
  function inspect(){
    const active=kind==='angle'&&custom
    const vl=active&&isXeVLText($('xeRows').value)
    const mesh=active&&!vl&&/^\s*spheremesh\s*:/im.test($('xeRows').value)
    $('xeMeshOptions').hidden=!mesh
    $('xeReadout').hidden=true
    $('xeFilename').textContent=sourceName||'粘贴数据'
    $('xeFilename').title=sourceName
    $('xeInputHint').textContent=vl?
      '按单列轴对称配光处理。根据角度中心自动识别行序。每格内强度恒定，零值格不发光。':mesh?
      ($('xeMode').value==='bins'?'每格内强度恒定，零值格不发光。':'相邻端点按 cos θ 线性插值。')+'极角范围外不发光。':
      '两列按逗号、空格或制表符分隔。第一列严格递增，相对值非负。'
    curveError('')
    $('xeApply').disabled=loading
    if(!custom||loading)return null
    if(!$('xeRows').value.trim()){$('xeApply').disabled=true;return null}
    try{
      const result=readXeCurve($('xeRows').value,kind,{name:sourceName,order:$('xeOrder').value,mode:$('xeMode').value})
      if(isXeMesh(result)){
        const info=xeMeshInfo(result)
        $('xeReadout').textContent=isXeVL(result)?
          'V-L · '+info.count+' × '+info.step+' · '+info.order+' · '+info.range+'　峰值 '+info.high+(info.center?'，中心 '+info.center+'（'+info.peak+'）':'，多格并列'):
          '轴对称 · '+info.range+' · '+info.count+' · 间隔 '+info.step+'　峰值 '+info.peak
      }else{
        $('xeReadout').textContent='已识别 '+result.length+' 个采样点 · '+result[0][0]+'–'+result.at(-1)[0]+(active?'°':' nm')
      }
      $('xeReadout').hidden=false
      return result
    }catch(err){
      curveError(err.message)
      $('xeApply').disabled=true
      return null
    }
  }
  function mode(on){
    custom=on
    const a=kind==='angle'
    press($('xeSimple'),!on);press($('xeCustom'),on)
    $('xeData').hidden=!on
    $('xeMono').hidden=a||on
    $('xeCurveHint').textContent=a?(on?
      '支持 V-L 单列角度中心表、SPHEREMESH 和 0° 至 180° 两列数据。'+(p.shape==='composite'?'三个面光源共用此分布，0° 指向阴极 ':'0° 沿灯轴 ')+xePolarAxis(p)+'。':
      '各方向单位立体角的功率相同。应用后将移除当前角度切趾。'):(on?
      '输入每纳米的相对光谱功率密度。仅在给定波长范围内采样，辐射功率需对应这个波段。':
      '以一个波长代表全部光线。初始 550 nm 仅用于试建模型，真实氙灯可导入光谱。')
    inspect()
  }
  function setCurveData(text,name='',mesh=null){
    pending++
    loading=false
    sourceName=name
    $('xeRows').value=text
    $('xeRows').scrollTop=0
    $('xeOrder').value=mesh?.order||'descending'
    $('xeMode').value=mesh?.mode||'bins'
  }
  function edit(key){
    kind=key
    const a=kind==='angle',value=p[key]
    $('xeCurveTitle').textContent=a?'角度切趾':'光谱设置'
    $('xeSimple').textContent=a?'各向同性':'单色近似'
    $('xeCustom').textContent=a?'导入切趾文件':'自定义光谱'
    $('xeFormat').textContent=a?'文件内容或两列数据':'波长 (nm)，相对功率密度'
    $('xeUseSample').hidden=!a
    $('xeUploadLabel').textContent=a?'选择切趾文件':'读取 CSV'
    $('xeRows').placeholder=a?'粘贴含表头的 V-L 或 SPHEREMESH 文件，也可粘贴极角、强度两列数据':'粘贴两列数据，或读取本地 CSV'
    if(isXeMesh(value))setCurveData(isXeSample(value)?xeSampleText:xeMeshText(value),value.name,value)
    else setCurveData((value||[]).map(pair=>pair.join(', ')).join('\n'))
    $('xeLambda').value=p.wavelength
    mode(!!value)
    $('xeCurve').showModal()
    $('xeCurve').scrollTop=0
  }
  $('xeAngle').onclick=$('xeEditAngle').onclick=()=>edit('angle')
  $('xeSpectrum').onclick=()=>edit('spectrum')
  $('xeSimple').onclick=()=>mode(false)
  $('xeCustom').onclick=()=>mode(true)
  $('xeUseSample').onclick=()=>{setCurveData(xeSampleText,xeSampleMesh.name);inspect()}
  $('xeClose').onclick=$('xeCancel').onclick=()=>$('xeCurve').close()
  $('xeUpload').onclick=()=>$('xeInputCSV').click()
  $('xeRows').oninput=()=>{pending++;loading=false;sourceName='';inspect()}
  $('xeOrder').onchange=$('xeMode').onchange=inspect
  $('xeInputCSV').onchange=e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(file)return loadCurve(file)
  }
  async function loadCurve(file){
    const ticket=++pending
    loading=true
    $('xeApply').disabled=true
    try{
      if(file.size>2000000)throw Error('文件需小于 2 MB')
      const text=await file.text()
      if(ticket!==pending)return
      if(!text.trim())throw Error('文件为空，请重新选择')
      setCurveData(text,file.name)
      inspect()
    }catch(err){
      if(ticket!==pending)return
      setCurveData('',file.name)
      inspect()
      curveError(err.message)
    }
  }
  $('xeApply').onclick=()=>{
    const points=inspect()
    if(loading||custom&&!points)return
    if(!custom&&kind==='spectrum'){
      const wavelength=$('xeLambda').valueAsNumber
      const err=xeErrors({...p,wavelength}).wavelength
      if(err){curveError(err);return}
      p.wavelength=wavelength
    }
    p[kind]=points
    tab=kind
    $('xeCurve').close()
    refresh();preview()
    if(kind==='angle'&&custom)toast('已应用角度分布，导出将按此分布采样')
  }
  $('xeLoad').onclick=()=>$('xeFile').click()
  $('xeFile').onchange=async e=>{
    const f=e.target.files[0]
    if(!f)return
    e.target.value=''
    if(/\.(txt|csv|apd|dat)$/i.test(f.name)){
      edit('angle')
      mode(true)
      await loadCurve(f)
      return
    }
    try{
      if(f.size>5000000)throw Error('文件大于 5 MB')
      const model=readXeJSON(await f.text())
      modal('导入氙灯模型','<p>用文件中的'+shapes[model.shape]+'光源替换当前氙灯参数？积分器设计将保留。</p>','确认导入',()=>{
        p=model;lastArc=p.arc||arcDefaults;changeShape(p.shape);toast('已导入氙灯模型')
      })
    }catch(e){toast(e instanceof SyntaxError?'JSON 格式错误':e.message)}
  }
  $('xeReset').onclick=()=>modal('重置氙灯参数','<p>恢复双柱一球论文参数、xenon(1).txt 切趾样例和单色近似，清除当前氙灯的自定义数据。积分器设计将保留。</p>','确认重置',()=>{
    p={...xeComposite};lastArc=arcDefaults;tab='volume';samples=true;sync();toast('已恢复氙灯示例')
  })
  function save(parts,type,filename){
    const link=document.createElement('a'),url=URL.createObjectURL(new Blob(parts,{type}))
    link.href=url;link.download=filename;document.body.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  async function generate(ext){
    if(busy||invalid)return
    const model={...p},name='LensGrid_Xenon_'+model.shape+'_'+(model.flux===null?'normalized_1W':model.flux+'W')
    const button=$('xeGenerate')
    busy=true;button.disabled=true
    const html=button.innerHTML
    try{
      if(ext==='json')save([xeJSON(model)],'application/json',name+'.json')
      else{
        const parts=[]
        for(const chunk of xeFile(model,ext==='csv')){
          parts.push(new Blob([chunk]))
          if(parts.length%8===0){
            button.textContent='生成 '+Math.min(99,Math.floor((parts.length-1)*204800/model.count))+'%'
            await new Promise(resolve=>setTimeout(resolve,0))
          }
        }
        save(parts,ext==='csv'?'text/csv;charset=utf-8':'text/plain',name+'_'+model.count+'.'+ext)
      }
      toast(ext==='json'?'已生成氙灯模型 JSON':'已生成 '+model.count+' 条初始光线 · '+ext.toUpperCase())
    }catch(err){toast('生成失败，请减少光线数量后重试')}
    finally{busy=false;button.innerHTML=html;button.disabled=invalid}
  }
  $('xeGenerate').onclick=()=>{
    if(invalid)return
    const composite=p.shape==='composite'
    const description=composite?'双柱一球 · 阴极 → 阳极 '+p.axis+' · 0° 沿 '+xePolarAxis(p):shapes[p.shape]+' · Ø '+fmt(p.diameter)+' × '+fmt(xeLength(p))+' mm · '+p.axis
    modal('生成氙灯光源','<p>'+description+' · '+p.count.toLocaleString('en-US')+' 条光线</p>'+
      '<p>角度分布 '+$('xeAngleText').textContent+'　光谱 '+$('xeWaveText').textContent+' · '+(p.flux===null?'归一化 1 W':p.flux+' W')+'</p>'+
      (composite?'<div class="arcSummary"><b>子光源</b><b>中心坐标 (mm)</b><b>条数</b><b>功率 (W)</b>'+xeArcModel(p).sources.map(q=>'<span style="color:'+arcColors[q.id]+'">'+arcLabels[q.id]+'</span><span>('+q.center_mm.map(fmt).join(', ')+')</span><span>'+q.count+'</span><span>'+fmt(q.power_W)+'</span>').join('')+'</div>':'')+
      '<div class="xeDownloads">'+
      [['ltb','code','LightTools 宏 (.ltb)','导入当前氙灯光线 · 可下载配套数据包'],['txt','lamp','LightTools 光线文件 (.txt)','ASCII RDF 2.0 · 起点单位 μm · 待 LT 9.0 实机验证'],['csv','sheet','光线明细 (.csv)','起点 mm、方向余弦、权重、波长与功率'],['json','code','氙灯模型 (.json)','保存全部参数和自定义曲线，可重新导入']].map(([ext,ic,title,desc])=>'<button data-format="'+ext+'"><i>'+icon(ic)+'</i><span><b>'+title+'</b><small>'+desc+'</small></span><i>'+icon('download')+'</i></button>').join('')+
      '</div><p class="xeFine">TXT 包含起点、方向、功率权重和波长，不创建几何实体。请在 LightTools 中按光线数据源导入，勿作为宏运行。</p>','关闭')
    if(isXeMesh(p.angle)){
      const note=document.createElement('div'),info=xeMeshInfo(p.angle)
      note.className='meshExport'
      note.textContent=(p.angle.name||'粘贴数据')+' · '+info.order+' · 峰值 '+info.peak+'。生成的光线已包含切趾，导入时请勿重复施加。'
      $('dialogContent').querySelector('.xeDownloads').before(note)
    }
    for(const b of all('[data-format]'))b.onclick=()=>{
      $('modal').close()
      if(b.dataset.format==='ltb'){
        openLTExport({modal,toast,lamp:{...p},back:$('xeGenerate').onclick})
      }else generate(b.dataset.format)
    }
  }
  const help='<h3>双柱一球 · 三个同轴面光源</h3><p>参考朱新新等《弧光灯热流标定系统光源的仿真设计》第 2 节。X、Y、Z 为阴极点，灯轴指向阳极。两圆柱从阴极点起算，球心位于极间距的 7% 处。球、小圆柱、大圆柱的总功率比默认为 1 ∶ 11.5 ∶ 5。可在“尺寸与功率比”中修改。</p>'+
    '<p>用球面和两个含端面的圆柱面采样。为保留切趾文件的全局角度分布，按极角累计概率匹配表面法线的轴向分量，侧面法线与光线同方位。遇到指向内部的光线，将起点移至对侧。此近似不保证逐条沿法线发射，偏向一侧的配光可能改变两侧起点密度。</p>'+
    '<h3>单体模型</h3><p>选择球体、椭球或圆柱时，在体内均匀采样，X、Y、Z 指发光区中心。切换形状时坐标数值保留，请核对定位基准。</p>'+
    '<h3>功率与光谱</h3><p>5000 W 只记录额定电功率。请填写选定波段的总辐射功率，留空则以 1 W 做归一化，不用于预测绝对照度。默认 550 nm 为单色示例。可按波长导入相对光谱功率密度，相邻值线性插值。</p>'+
    '<h3>角度切趾</h3><p>从右上角“导入”选择 TXT，或点击“角度切趾”粘贴全文。V-L 单列角度中心表自动识别行序，假设各方位共用该列强度。请保留表头和零值行。单列 SPHEREMESH 需覆盖全周方位角，首行默认对应最大极角一侧。请按原始文件约定核对行序。双柱一球的 0° 指向阴极，180° 指向阳极，单体模型的 0° 沿选定的灯轴。方位角均匀。按文件本身的范围采样，不额外截取论文的 27° 至 122°。</p>'+
    '<p>示例 xenon(1).txt 以 72 格覆盖 0° 至 180°。等宽分格时，按每格相对强度乘对应立体角分配功率。若数据包含两端点，请改为端点模式，按 cos θ 线性插值。两列角度与强度数据也采用这种插值。极坐标图按强度最大值归一化。</p>'+
    '<h3>适用范围</h3><p>三个子光源共用角度与光谱设置，波长独立采样，固定随机种子可重复生成。未建模电极、石英泡壳、弧心亮度梯度或电弧漂移。采样点只表示光线起点，填色仅示意形状，未执行系统光线追迹。</p>'
  const guide='<h3>LightTools 宏</h3><p>点击“生成光源 → LightTools 宏”，填写电脑上已创建的英文目录。选择宏包后把压缩包内的文件解压到该目录，在空白 3D 模型中运行 .ltb。宏调用 RayDataSource，光线已含空间位置、方向、切趾和光谱。请保留 TXT，勿重复导入或偏移。</p>'+
    '<p>单个宏会尝试在指定目录写出 TXT。若 BASIC 文件写入或光线导入报错，改用宏包并手动载入 TXT。定位依次取原点 (0,0,0)、Z 轴点 (0,0,1)、Y 轴点 (0,1,0)。</p>'+
    '<h3>导出与核对</h3><p>点击“生成光源”，下载 LightTools 光线文件。在新的空白模型中选择光线数据源，尝试导入 ASCII TXT。建议先用少量光线检查尺寸、中心位置、方向和总辐射功率。文件已含全局偏移，避免二次平移。</p>'+
    '<h3>数据约定</h3><p>ASCII RDF 2.0 每行依次为起点 X、Y、Z（μm），方向余弦 l、m、n，功率占比和波长（nm）。CSV 用 mm 并附每条光线的功率。组合模型中 spot、core、outer 分别标记阴极斑、核心区和非核心区。JSON 用于恢复设计。TXT 在 LightTools 9.0 中的导入仍待实机验证。</p>'+
    '<p><a target="_blank" rel="noopener noreferrer" href="https://picture.iczhiku.com/resource/eetop/WYktazdUiUOSQVMc.pdf#page=900">格式参考 · Sentaurus Device User Guide（联网）</a></p>'
  $('xeGuide').onclick=()=>modal('LightTools 导入说明',guide)
  $('xeInfo').onclick=()=>modal('氙灯参数说明',help)
  $('xeHelp').onclick=()=>modal('氙灯建模使用说明',help+guide)
  sync()
  return {refresh,isComposite:()=>p.shape==='composite',
    assembly:()=>({...p,shape:'composite',arc:{...lastArc}}),
    setAssembly:model=>{p={...model};lastArc=p.arc;changeShape('composite')},
    showComposite:()=>changeShape('composite'),showAngle:()=>{tab='angle';draw()},exitFull:()=>full(false)}
}
