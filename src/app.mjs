import {defaults,placementDefaults,positionErrors,placement,worldPoint,solve,makeCSV,makeJSON,readJSON,canonical} from './optics.mjs'
import {arraySVG,sectionSVG} from './draw.mjs'
import {icon} from './icons.mjs'
const $=id=>document.getElementById(id)
const all=s=>Array.from(document.querySelectorAll(s))
const press=(el,b)=>el.setAttribute('aria-pressed',String(b))
const storage='lensgrid.current.1'
let p={...defaults},res
try{
  const saved=localStorage.getItem(storage)
  if(saved)p=readJSON(saved)
}catch{}
const view={tab:'array',zoom:1,x:0,y:0,selected:1,grid:true,dims:true,numbers:false}
let toastTimer,drag
function toast(msg){
  $('toast').textContent=msg
  $('toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').hidden=true,3000)
}
const str=(v,d=3)=>!Number.isFinite(v)?'—':v!==0&&Math.abs(v)<Math.pow(10,-d)?v.toExponential(3):v.toFixed(d)
const fieldVal=(v,d)=>Number.isFinite(v)?(d?v.toFixed(d):String(+v.toPrecision(12))):''
const numKeys=Object.keys(defaults).filter(k=>typeof defaults[k]==='number'&&!Object.hasOwn(placementDefaults,k))
const compact=v=>Number.isFinite(v)?String(+v.toPrecision(12)):'—'
const positionLabel=()=>[p.posX,p.posY,p.posZ].map(compact).join(', ')+' mm'
function updatePositionText(){
  $('positionText').textContent=positionLabel()
  $('place').title='前顶点基准 (X, Y, Z) = '+positionLabel()
  $('place').classList.toggle('placed',!!(p.posX||p.posY||p.posZ))
  if($('macroPosition'))$('macroPosition').textContent=positionLabel()
}
const axesKeys=Object.keys(placementDefaults)
function checkPlacement(){
  const candidate={}
  for(const key of axesKeys){
    const raw=$(key).value.trim().replace('−','-')
    candidate[key]=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)?Number(raw):NaN
  }
  const errors=positionErrors(candidate),msg=Object.values(errors).join('。')
  for(const key of axesKeys)$(key).setAttribute('aria-invalid',String(!!errors[key]))
  $('placeError').textContent=msg
  $('placeError').hidden=!msg
  $('placeApply').disabled=!!msg
  const base=placement({...p,...candidate}),tValid=Number.isFinite(p.t)&&p.t>=.001&&p.t<=10000
  $('frontValue').textContent=errors.posZ?'—':compact(base.front)+' mm'
  $('thickValue').textContent=tValid?compact(p.t)+' mm':'—'
  $('rearValue').textContent=errors.posZ||!tValid?'—':compact(base.rear)+' mm'
  return msg?null:candidate
}
function editPosition(){
  for(const key of axesKeys)$(key).value=p[key]
  $('originHint').textContent='X、Y 定位阵列原点。'+(p.layout==='matrix'?'矩形阵列取网格中心，偶数行或列时原点可在单元之间。':'蜂窝阵列取 1 号单元中心，外圈未填满也保持不变。')+'单片导出时，母透镜前顶点就在输入的坐标上。'
  checkPlacement()
  $('placementDialog').showModal()
}
$('place').onclick=editPosition
$('positionForm').oninput=checkPlacement
$('positionForm').onsubmit=e=>{
  e.preventDefault()
  const next=checkPlacement()
  if(!next)return
  Object.assign(p,next)
  $('placementDialog').close()
  update()
  if(!$('modal').open)toast('已应用前顶点位置')
}
$('placeCancel').onclick=$('placeClose').onclick=()=>$('placementDialog').close()
$('placeReset').onclick=()=>{
  for(const key of axesKeys)$(key).value='0'
  checkPlacement()
}

const places={width:2,height:2,gap:2,t:2,n:4,r1:2,r2:2}
const fmt=(k,v)=>places[k]&&Number.isFinite(v)&&+v.toFixed(places[k])===v?fieldVal(v,places[k]):fieldVal(v)
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i))
function syncInputs(){
  for(const k of numKeys)$(k).value=fmt(k,p[k])
  $('layout').value=p.layout
  $('flat1').checked=p.flat1
  $('flat2').checked=p.flat2
}
function update(discrete=false){
  if(discrete)syncInputs()
  res=solve(p)
  updatePositionText()
  const {geo:g,lens:l,errors:e}=res
  if(l){
    if(l.r1!=null&&p.mode!=='radius'&&!p.flat1)p.r1=l.r1
    if(l.r2!=null&&p.mode!=='radius'&&p.flat1)p.r2=l.r2
    if(p.mode!=='focus')p.focus=l.f
    if(p.mode!=='aperture')p.fNumber=l.fNumber
    try{localStorage.setItem(storage,JSON.stringify({schema:'LensGrid/1',inputs:canonical(p,res)}))}catch{}
  }
  all('[data-shape]').forEach(b=>press(b,b.dataset.shape===p.shape))
  all('[data-mode]').forEach(b=>press(b,b.dataset.mode===p.mode))
  $('widthLabel').textContent={hex:'对边距 D',circle:'直径 D',rect:'宽度 W'}[p.shape]
  $('heightWrap').hidden=p.shape!=='rect'
  $('colWrap').hidden=p.layout!=='matrix'
  $('less').disabled=p.count<=1
  $('more').disabled=p.count>=2500
  const angle=Number.isFinite(p.rotation)?p.rotation:0
  $('rotate').value=angle>180?angle-360:angle< -180?angle+360:angle
  $('rotate').style.setProperty('--degree',(+($('rotate').value)+180)/3.6+'%')
  $('targetRow').hidden=p.mode==='radius'
  $('focusWrap').hidden=p.mode!=='focus'
  $('apertureWrap').hidden=p.mode!=='aperture'
  $('method').textContent=(p.flat1?'自动反算 R₂':'固定 R₂，反算 R₁')+(p.mode==='aperture'&&g?'，D = '+fieldVal(g.D)+' mm':'')
  for(const i of [1,2]){
    const input=$('r'+i)
    input.disabled=p['flat'+i]
    input.readOnly=!input.disabled&&p.mode!=='radius'&&(p.flat1?i===2:i===1)
    if(input.disabled)input.value='∞'
    if(input.readOnly)input.value=l?fieldVal(l['r'+i]):'—'
  }
  for(const k of numKeys)$(k).setAttribute('aria-invalid',String(!!e[k]))
  const arrayKeys=['shape','layout','count','columns','width','height','rotation','gap']
  for(const group of ['array','lens']){
    const messages=Object.entries(e).filter(([k])=>arrayKeys.includes(k)===(group==='array')).map(([,msg])=>msg)
    $(group+'Errors').textContent=messages.join('。')
    $(group+'Errors').hidden=!messages.length
  }
  $('valid').hidden=!l
  fitInputs()
  $('export').disabled=!l
  if(!l)menu(false)
  if(g&&view.selected>g.cells.length)view.selected=1
  metrics()
  refresh()
}
function metrics(){
  const {lens:l}=res
  $('mobileInfo').textContent=l?'焦距 '+str(l.f)+' mm　 1 : '+str(l.fNumber,2):'请检查输入参数'
  const data=[['有效焦距 EFL',str(l?.f),'mm'],['后焦距 BFL',str(l?.bfl),'mm'],['相对孔径 D/f′',l?'1 : '+str(l.fNumber,2):'—',''],['边缘厚度',str(l?.edge),'mm']]
  $('metrics').innerHTML=data.map(([name,value,unit])=>`<div class="metric"><span>${name}</span><div class="${value.length>8?'longValue':''}">${value}${unit?'<small>'+unit+'</small>':''}</div></div>`).join('')
}
function status(){
  const {geo:g,lens:l}=res
  let text=''
  if(g&&view.tab!=='section'){
    const c=worldPoint(res.base,g.cells[view.selected-1])
    text=`<span><i>${icon('layers')}</i><b>${g.cells.length} 个单元</b><b class="separator mobileHide"></b><span class="mobileHide">${str(g.spanX,2)} × ${str(g.spanY,2)} mm</span></span>
      <span><i class="selected"></i><b>${String(c.id).padStart(2,'0')} 号</b><b class="separator"></b><span class="coords">X ${str(c.x,2)}　Y ${str(c.y,2)}　Z ${compact(c.z)} mm</span></span>`
  }else if(l){
    text=`<span>R₁ ${l.r1==null?'∞':str(l.r1)}　R₂ ${l.r2==null?'∞':str(l.r2)} mm</span><span>n = ${fieldVal(p.n)}<span class="mobileHide">　光沿 +Z 传播</span></span>`
  }else text='<span>修正参数后将自动更新</span>'
  $('status').innerHTML=text
}
function plot(){
  const {geo:g,lens:l}=res,W=$('drawing').clientWidth,H=$('drawing').clientHeight
  if(!W||!H||!g||view.tab==='table'||(view.tab==='section'&&!l))return
  $('plot').setAttribute('viewBox',`0 0 ${W} ${H}`)
  $('plot').setAttribute('aria-label',view.tab==='array'?`${g.cells.length} 个单元，${str(g.spanX,2)} × ${str(g.spanY,2)} mm`:'母透镜最大径向剖面')
  $('plot').innerHTML=view.tab==='array'?arraySVG(p,g,view,W,H):sectionSVG(p,g,l,view,W,H)
  $('drawing').classList.toggle('dotted',view.grid)
  $('zoomLabel').textContent=Math.round(view.zoom*100)+'%'
  $('minus').disabled=view.zoom<=.2
  $('plus').disabled=view.zoom>=12
}
function table(){
  const cells=res.geo.cells.map(c=>worldPoint(res.base,c))
  $('tableWrap').innerHTML=`<table><thead><tr><th>单元编号</th><th>X (mm)</th><th>Y (mm)</th><th>前顶点 Z (mm)</th><th>后顶点 Z (mm)</th><th>转角 (°)</th></tr></thead>
  <tbody>${cells.map(c=>`<tr tabindex="0" data-row="${c.id}" class="${view.selected===c.id?'active':''}"><td>${String(c.id).padStart(2,'0')}</td><td>${str(c.x,6)}</td><td>${str(c.y,6)}</td><td>${str(c.z,6)}</td><td>${p.t>0?str(res.base.rear,6):"—"}</td><td>${p.rotation}</td></tr>`).join('')}</tbody></table>`
}
function refresh(){
  const isTable=view.tab==='table'
  const valid=view.tab==='section'?res.lens:res.geo
  $('empty').hidden=!!valid
  $('empty').textContent=valid?'':Object.values(res.errors)[0]
  $('drawing').hidden=isTable||!valid
  $('tableWrap').hidden=!isTable||!valid
  all('[data-view]').forEach(b=>press(b,b.dataset.view===view.tab))
  for(const k of ['numbers','grid','dims']){
    $(k).hidden=isTable||k==='numbers'&&view.tab!=='array'
    press($(k),view[k])
  }
  if(valid){if(isTable)table();else plot()}
  status()
}
function fit(){Object.assign(view,{x:0,y:0,zoom:1});plot()}
function zoom(factor,x=0,y=0){
  const next=Math.min(12,Math.max(.2,view.zoom*factor))
  const ratio=next/view.zoom
  view.x=x+(view.x-x)*ratio
  view.y=y+(view.y-y)*ratio
  view.zoom=next
  plot()
}
function tab(t){
  Object.assign(view,{tab:t,x:0,y:0,zoom:1})
  refresh()
  if(t==='table')$('tableWrap').scrollTop=Math.max(0,(view.selected-2)*44)
}
$('mobileResult').onclick=()=>$('preview').scrollIntoView({block:'start'})
function choose(id){
  if(!id||!res.geo)return
  view.selected=id
  status()
  if(view.tab==='table'){
    document.querySelector('tr.active')?.classList.remove('active')
    document.querySelector('[data-row="'+id+'"]').classList.add('active')
  }else plot()
}
function toggleFull(){
  const on=document.body.classList.toggle('full')
  press($('expand'),on)
  $('expand').setAttribute('aria-label',on?'退出全屏':'全屏预览')
  $('expand').innerHTML='<i>'+icon(on?'collapse':'expand')+'</i>'
  fit()
}
function changeLayout(key,value){
  p[key]=value
  Object.assign(view,{x:0,y:0,zoom:1,selected:1})
  if(view.tab==='section')view.tab='array'
  update(true)
}
all('[data-shape]').forEach(b=>b.onclick=()=>changeLayout('shape',b.dataset.shape))
$('layout').onchange=()=>changeLayout('layout',$('layout').value)
all('[data-mode]').forEach(b=>b.onclick=()=>{
  if(b.dataset.mode===p.mode)return
  p.mode=b.dataset.mode
  update(true)
})
for(const i of [1,2])$('flat'+i).onchange=()=>{
  const flat=$('flat'+i).checked
  p['flat'+i]=flat
  if(flat&&p['flat'+(3-i)]){
    p['flat'+(3-i)]=false
    const c=i===1?res.lens?.c1:res.lens?.c2
    if(c)p['r'+(3-i)]=-1/c
  }
  update(true)
}
for(const k of numKeys){
  $(k).oninput=()=>{
    const raw=$(k).value.trim().replace('−','-')
    p[k]=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)?Number(raw):NaN
    update()
  }
  $(k).onblur=()=>{
    if(!$(k).disabled&&!$(k).readOnly&&Number.isFinite(p[k]))$(k).value=fmt(k,p[k])
  }
}
$('less').onclick=()=>{p.count=Math.max(1,Math.floor(p.count||1)-1);update(true)}
$('more').onclick=()=>{p.count=Math.min(2500,Math.floor(p.count||0)+1);update(true)}
$('rotate').oninput=()=>{p.rotation=+$('rotate').value;$('rotation').value=p.rotation;update()}
// Measure real form height, including optional rows, localized text and validation.
const inputs=$('inputs'),panelButtons=all('[data-panel]')
function selectPanel(id){
  for(const button of panelButtons)press(button,button.dataset.panel===id)
}
for(const button of panelButtons)button.onclick=()=>selectPanel(button.dataset.panel)
inputs.addEventListener('focusin',event=>{
  const card=event.target.closest('.panel')
  if(card)selectPanel(card.id)
})
let previousLayout
function fitInputs(){
  if($('lensPage').hidden)return
  const layout=[inputs.clientWidth,inputs.clientHeight,$('heightWrap').hidden,$('colWrap').hidden,
    $('targetRow').hidden,$('method').textContent,$('arrayErrors').textContent,$('lensErrors').textContent,
    $('arrayFields').hidden,$('lensFields').hidden].join('|')
  if(previousLayout===layout)return
  previousLayout=layout
  if(!matchMedia('(min-width:900px)').matches){
    delete inputs.dataset.fit
    return
  }
  for(const size of ['wide','regular','compact','small']){
    inputs.dataset.fit=size
    if(inputs.scrollHeight<=inputs.clientHeight)return
  }
  // The group switch replaces folding in small windows. Keep both groups accessible.
  for(const button of all('.fold[aria-expanded=false]'))setFold(button,false)
  inputs.dataset.fit='single'
}
new ResizeObserver(fitInputs).observe(inputs)
function setFold(btn,hidden){
  const panel=$(btn.getAttribute('aria-controls'))
  panel.hidden=hidden
  btn.setAttribute('aria-expanded',String(!panel.hidden))
  btn.setAttribute('aria-label',(panel.hidden?'展开':'收起')+btn.previousElementSibling.textContent)
}
all('.fold').forEach(btn=>btn.onclick=()=>{
  setFold(btn,btn.getAttribute('aria-expanded')==='true')
  fitInputs()
})
all('[data-view]').forEach(b=>b.onclick=()=>tab(b.dataset.view))
for(const k of ['numbers','dims','grid'])$(k).onclick=()=>{view[k]=!view[k];press($(k),view[k]);plot()}
$('expand').onclick=toggleFull
$('plus').onclick=()=>zoom(1.25)
$('minus').onclick=()=>zoom(.8)
$('zoomLabel').onclick=$('fit').onclick=fit
$('plot').onwheel=e=>{
  e.preventDefault()
  const rect=$('plot').getBoundingClientRect()
  zoom(Math.exp(-Math.max(-150,Math.min(150,e.deltaY))*.0017),e.clientX-rect.x-rect.width/2,e.clientY-rect.y-rect.height/2)
}
$('plot').onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,cell:+e.target.closest('[data-cell]')?.dataset.cell,dx:view.x,dy:view.y}
  $('plot').setPointerCapture(e.pointerId)
}
$('plot').onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(Math.abs(x)+Math.abs(y)<4&&!drag.moved)return
  drag.moved=true
  $('plot').classList.add('drag')
  view.x=drag.dx+x;view.y=drag.dy+y
  plot()
}
$('plot').onpointerup=e=>{
  if(e.pointerId===drag?.id&&!drag.moved)choose(drag.cell)
  drag=null
  $('plot').classList.remove('drag')
}
$('plot').onpointercancel=()=>{drag=null;$('plot').classList.remove('drag')}
$('plot').onkeydown=e=>{
  if(['+','=','-','0','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault()
  if(e.key==='0')fit()
  if(['+','='].includes(e.key))zoom(1.25)
  if(e.key==='-')zoom(.8)
  if(view.tab==='array'&&res.geo){
    if(e.key==='ArrowLeft')choose(Math.max(1,view.selected-1))
    if(e.key==='ArrowRight')choose(Math.min(res.geo.cells.length,view.selected+1))
  }
}
$('tableWrap').onclick=e=>choose(+e.target.closest('tr')?.dataset.row)
$('tableWrap').onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){
    e.preventDefault();choose(+e.target.closest('tr')?.dataset.row)
  }
}
new ResizeObserver(()=>plot()).observe($('drawing'))

function menu(open){
  $('formats').hidden=!open
  $('export').setAttribute('aria-expanded',String(open))
}
$('export').onclick=()=>menu($('formats').hidden)
document.addEventListener('click',e=>{if(!e.target.closest('.exportWrap'))menu(false)})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!$('formats').hidden)menu(false)
    else if(document.body.classList.contains('full'))toggleFull()
  }
})
function download(kind){
  if(!res.lens)return
  const data=kind==='csv'?makeCSV(p,res):makeJSON(p,res)
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([data],{type:kind==='csv'?'text/csv;charset=utf-8':'application/json;charset=utf-8'}))
  a.href=url
  a.download='LensGrid_'+p.shape+'_'+p.count+'.'+kind
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  menu(false)
  toast('已生成 '+p.count+' 个单元的 '+kind.toUpperCase()+' 文件')
}
$('csv').onclick=()=>download('csv')
$('json').onclick=()=>download('json')
$('load').onclick=()=>$('file').click()
function loadInputs(input){
  p={...input}
  Object.assign(view,{selected:1,tab:'array',x:0,y:0,zoom:1})
  all('.fold[aria-expanded=false]').forEach(b=>b.click())
  update(true)
}
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file)return
  $('file').value=''
  try{
    if(file.size>5000000)throw Error('文件大于 5 MB')
    const next=readJSON(await file.text())
    modal('导入设计','<p>使用文件中的 '+next.count+' 个单元替换当前设计？导入后将根据输入参数重新计算坐标与光学数据。</p>','确认导入',()=>{loadInputs(next);toast('已导入设计')})
  }catch(e){toast(e instanceof SyntaxError?'文件不是有效的 JSON':'导入失败，'+e.message)}
}
function modal(title,body,action='知道了',onConfirm=null){
  $('dialogTitle').textContent=title
  $('dialogContent').innerHTML=body
  $('dialogActions').innerHTML=(onConfirm?'<button class="outline" id="cancel">取消</button>':'')+'<button class="primary" id="ok">'+action+'</button>'
  if(onConfirm)$('cancel').onclick=()=>$('modal').close()
  $('ok').onclick=()=>{$('modal').close();onConfirm?.()}
  $('modal').showModal()
  $('modal').scrollTop=0
}
$('close').onclick=()=>$('modal').close()
$('modal').onclick=e=>{
  if(e.target!==$('modal'))return
  const b=$('modal').getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('modal').close()
}
$('reset').onclick=()=>modal('重置参数','<p>将恢复 19 个六边形单元的示例设计和默认显示设置。要保留当前参数，请先导出 JSON。</p>','确认重置',()=>{
  Object.assign(view,{grid:true,dims:true,numbers:false})
  loadInputs(defaults);toast('已恢复示例设计')
})
$('help').onclick=()=>modal('使用说明',`
<h3>从示例开始</h3>
<p>初始示例采用 19 片六边形子透镜，对边距 5.4 mm，相对孔径 1∶4。间隙 0.1 mm、厚度 2 mm 和折射率 1.5 都是演示输入，请按实际材料在设计波长下的折射率修改。有效设计自动保存在当前浏览器，跨设备使用请导出并导入 JSON。</p>
<h3>设置阵列</h3>
<p>长度单位为 mm，角度为度（°），折射率和相对孔径无量纲。支持 1 至 2500 个单元。蜂窝阵列从原点向外逐圈排列，每圈从 +X 开始逆时针编号，完整圈数对应 1、7、19、37、61… 个单元。数量不足一圈时，外圈只填充一部分。</p>
<p>矩形阵列从左上角按行编号，末行居中。旋转前，六边形上下为顶点，左右为平边。间隙 g 是同一行相邻边界的水平间隔。圆形和六边形蜂窝的行距是 (D + g) × √3/2，矩形子透镜用错行排列，行距为 H + g。矩形阵列行距为外形高度加 g。</p>
<h3>输入母透镜</h3>
<p>母透镜是复制到各个位置的单元原型。光沿 +Z 传播，前表面顶点默认在 Z = 0，后表面顶点比前顶点多一个中心厚度 t。球心在顶点的 +Z 一侧时半径为正，反向为负。平面请勾选“平面”。选择焦距或相对孔径可反求半径，蓝底为计算值。相对孔径 1∶4 输入分母 4。</p>
<h3>设置 LightTools 位置</h3>
<p>点击阵列参数下的“LightTools 位置”，输入全局坐标 X、Y、Z（mm），可以使用负值。XY 是阵列原点位置，Z 是所有单元的前顶点坐标。先在局部坐标内旋转，再平移。蜂窝原点是 1 号单元，矩形阵列用网格中心。例如输入 (10, −5, 600)，中心厚度为 2 mm 时，所有后顶点都在 Z = 602 mm。</p>
<p>平移不改变光学参数。坐标表、CSV、JSON 中的 centers_mm 和宏已经包含平移，不要重复加偏移。旧 JSON 未指定位置时按 (0, 0, 0) 读取。宏在毫米制空白模型内生成指定位置的实体，不会直接修改已打开的光路。</p>
<h3>查看几何与坐标</h3>
<p>点选单元查看中心坐标，按 # 显示编号。密集阵列可放大查看。拖动平移，滚轮或加减按钮缩放，按适应窗口复位。剖面通过最远顶点，标注尺寸为最大径向跨度。图中颜色只用于区分单元与选中状态，网格用于定位。</p>
<h3>用于 LightTools 9.0 建模</h3>
<p>CSV 每行给出单元前顶点坐标、绕 Z 轴的逆时针转角、形状、宽高、半径、平面标记、厚度及折射率。hex 表示六边形，circle 表示圆形，rect 表示矩形。平面对应的半径留空，平面标记为 1。JSON 中平面半径为 null，master 下的顶点偏移已旋转，圆形使用直径。</p>
<p>按导出的参数建立母透镜，再按坐标复制并转动各单元。文件提供建模数据，使用宏时需匹配宏的字段和坐标约定。本站不连接 LightTools，也未执行光线追迹。</p>`)
$('formula').onclick=()=>{
  const {geo:g,lens:l}=res
  modal('一阶光学计算说明',`
  ${l?`<h3>当前设计</h3><p>基准口径 D = ${str(g.D,5)} mm，相对孔径 D/f′ = ${str(l.relative,6)}，F 数为 ${str(l.fNumber,5)}。光焦度 Φ = ${str(l.power,7)} mm⁻¹。</p>
  <p>水平节距 ${str(g.pitchX,4)} mm，行距 ${str(g.pitchY,4)} mm。以阵列原点为圆心的包络直径为 ${str(g.diameter,4)} mm，总通光几何面积为 ${str(g.area*p.count,4)} mm²。</p>
  <p>最远顶点处前、后表面矢高分别为 ${str(l.s1,5)} mm、${str(l.s2,5)} mm，最小厚度为 ${str(Math.min(l.edge,p.t),5)} mm。</p>`:''}
  <h3>空气中单片厚透镜</h3>
  <p>取 C₁ = 1/R₁，C₂ = 1/R₂，平面曲率为 0。n 为指定波长的介质折射率，t 为中心厚度。半径和厚度均用 mm。</p>
  <div class="math">Φ = (n − 1) [C₁ − C₂ + (n − 1) t C₁ C₂ / n]<br>有效焦距 f′ = 1 / Φ<br>后焦距 BFL = f′ [1 − (n − 1) t C₁ / n]</div>
  <p>有效焦距从后主面量起，后焦距从后表面顶点量起。此处仅设计正光焦度单元。反算模式默认固定后表面求前表面，前表面为平面时改求后表面。</p>
  <h3>口径与厚度</h3>
  <p>本工具按单元内切圆直径定义 D。六边形取对边距，圆形取直径，矩形取较短边。相对孔径采用 D/f′ = 1∶F，F = f′/D。未计入其他光阑。</p>
  <div class="math">s(C, r) = C r² / [1 + √(1 − C² r²)]<br>边缘厚度 = t + s(C₂, r) − s(C₁, r)</div>
  <p>r 取距光轴最远的边界点半径。六边形为 D/√3，矩形为半对角线，圆形为 D/2。参数校验检查数值、球面覆盖和厚度，不判断加工可行性。</p>
  <h3>适用范围</h3>
  <p>结果是单片母透镜的近轴理论值。未计算光斑、均匀性、透过率、像差或系统准直性能，实际结果需另做光线追迹或实测。</p>
  <p><a target="_blank" rel="noreferrer" href="https://www.ncbi.nlm.nih.gov/books/NBK594278/">厚透镜公式参考</a>　<a target="_blank" rel="noreferrer" href="https://www.edmundoptics.com/knowledge-center/application-notes/imaging/lens-iris-aperture-setting/">F 数定义参考</a></p>`)
}
update(true)

import {macro} from './macro.mjs'
$('ltb').onclick=()=>{
  menu(false)
  modal('导出 LightTools 宏',`<p>按当前几何参数生成 .ltb 文件。沿用原有宏模板，尚未在 LightTools 9.0 实机运行验证。请先在毫米制的空白 3D 模型中试建单片。</p>
  <h3>建模范围</h3>
  <div class="box select"><select id="scope" aria-label="建模范围"><option value="one">单片母透镜 · 按前顶点定位</option><option value="all">完整阵列 · ${p.count} 个单元</option></select><i>${icon('chevron')}</i></div>
  <button id="macroEdit" class="positionBtn"><i>${icon('locate')}</i><span>前顶点基准</span><small id="macroPosition">${positionLabel()}</small><b>修改位置</b></button>
  <h3>材料库名称（可选）</h3>
  <label>留空只建几何模型。请按本机材料库确认名称及设计波长下的折射率，当前参考 n = ${p.n}。<span class="box"><input id="glass" placeholder="留空后在 LightTools 中指定材料" maxlength="64"></span></label>
  <div role="alert" class="errors" id="macroError" hidden></div>`,'下载 .ltb',()=>{})
  $('macroEdit').onclick=editPosition
  $('ok').onclick=()=>{
    try{
      const single=$('scope').value==='one'
      const data=macro(p,res,single,$('glass').value.trim())
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
      a.download='LensGrid_'+p.shape+'_'+(single?'mother':'array_'+p.count)+'.ltb'
      document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      $('modal').close()
      toast('已生成宏，请在空白模型中验证')
    }catch(e){$('macroError').hidden=false;$('macroError').textContent=e.message}
  }
}

import {initXenon} from './xeui.mjs'
const lamp=initXenon({modal,toast,storage:storage+'.xenon'})
import {initMirror} from './miui.mjs'
const mirror=initMirror({modal,toast,storage:storage+'.mirror',lamp})
import {initReview} from './reviewui.mjs'
const categories=[['integrator','lens','goLens'],['xenon','xe','goXe'],['mirror','mi','goMirror']]
const review=initReview({
  current:()=>categories.find(([,id])=>!$(id+'Page').hidden)?.[0]||'integrator',
  models:()=>({integrator:{...p},xenon:lamp.reviewModel(),assembly:lamp.assembly(),mirror:mirror.reviewModel()})
})
function openCategory(page){
  review.close()
  menu(false)
  if(document.body.classList.contains('full'))toggleFull()
  lamp.exitFull()
  mirror.exitFull()
  for(const [name,id,button] of categories){
    $(id+'Page').hidden=$(id+'Actions').hidden=name!==page
    press($(button),name===page)
  }
  if(page==='mirror')mirror.refresh()
  else if(page==='xenon')lamp.refresh()
  else {fitInputs();plot()}
}
for(const [page,,button] of categories)$(button).onclick=()=>{
  try{history.replaceState(null,'','#'+page)}catch{}
  openCategory(page)
}
function openRequestedCategory(){
  const angle=location.hash==='#xenon-angle'
  const arc=location.hash==='#xenon-composite'
  openCategory(arc||angle||location.hash==='#xenon'?'xenon':location.hash==='#mirror'?'mirror':'integrator')
  if(arc)lamp.showComposite()
  if(angle)lamp.showAngle()
}
window.addEventListener('hashchange',openRequestedCategory)
openRequestedCategory()
