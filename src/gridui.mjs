import {gridUnits,decodeGrid,inspectGrid,parseGrid,gridDemo,gridStats,gridCSV} from './grid.mjs'
import {plotGrid,gridNumber} from './gridplots.mjs'

const $=id=>document.getElementById('an'+id)
const f=gridNumber
const format={xyz:'X、Y、数值列',axis:'含首行首列坐标',matrix:'纯数值矩阵',choose:'请选择三列坐标或纯矩阵'}
const guide='<h3>准备接收器数据</h3><p>在 LightTools 完成追迹后，导出平面接收器的辐照度或照度网格，或复制数值表格。只读取规则直角网格，不能直接打开工程、光线文件或图片。分析在浏览器内完成，切换模块可保留数据，刷新或关闭会清空。</p>'+
  '<h3>支持的三种排布</h3><p>下列小表只演示格式，数值为数学算例。逗号、制表符、分号或空格均可分隔。</p>'+
  '<div class="math anExamples"><div>坐标列<pre>X(mm),Y(mm),E(W/m²)\n-1,1,2\n1,1,3\n-1,-1,4\n1,-1,5</pre></div><div>坐标矩阵<pre>Y/X,-1,1\n1,2,3\n-1,4,5</pre></div><div>纯矩阵<pre>2,3\n4,5</pre></div></div>'+
  '<p>坐标为每格中心。矩阵首行给 X，首列给 Y。纯矩阵请填写接收器实际宽高并核实首行方向，不能用评价区尺寸替代。全行或全列缺测时请保留坐标并填 NA。每组不超过 32 MB、1,048,576 格。同批导入请使用相同格式和单位。</p>'
const formulas='<h3>评价区域与零值</h3><p>按每格中心是否在区域内选取整格，包含边界。默认计入零值。排除零值会改变均值、极值和不均匀度，可能掩盖暗区。缺失格始终不参与统计。越界或缺测时，结果限于已知部分。</p>'+
  '<div class="math">不均匀度 = (最大值 − 最小值) / (最大值 + 最小值) × 100%</div>'+
  '<p>越小表示越均匀。全零或无有效样本时显示「—」。这是网格统计，不判定标准等级。</p>'+
  '<h3>功率与光斑</h3><p>辐照度统一为 W/m²，已知格功率之和为 ΣE × Δx × Δy × 10⁻⁶ W，步长以 mm 计。照度 lx 或相对值不推算瓦数。</p>'+
  '<p>以区域内数值加权计算质心。偏移为质心到评价中心的距离。D80 是以质心为圆心、累计权重达到区域内总量 80% 的最小格心包围圆直径。稀疏网格可能得到 0，裁切区域也会影响结果。</p>'+
  '<h3>图表与对比</h3><p>热图与三维图显示全网格，色标按各组峰值缩放。热图虚线是评价边界，灰格为缺失。水平和垂直截面经过离评价中心最近的行与列。径向截面以评价中心分环，环宽取较大步长，横坐标为环带中点。截面仅使用区内格点。</p>'+
  '<p>对比时共用区域与零值设置。「全网格」按各组自身范围和中心计算，比较前请核对单位、范围与采样步长。数学算例来自超高斯函数，不代表实际追迹。</p>'
function save(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='LensGrid_'+name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function coord(x,y){return x==null?'—':'('+f(x,4)+', '+f(y,4)+')'}
function dataName(g,index){return (index+1)+' · '+g.name}
function source(g){return g.demo?'数学算例 · 非追迹':'用户导入'}
function metric(title,value,unit=''){
  return '<div><span>'+title+'</span><strong>'+f(value)+'</strong><small>'+unit+'</small></div>'
}
function compare(groups,index,select){
  const table=document.createElement('table')
  const tr=table.createTHead().insertRow()
  tr.append(document.createElement('th'));tr.cells[0].textContent='数据组'
  for(const [k,{g}] of groups.entries()){
    const th=document.createElement('th'),btn=document.createElement('button')
    btn.textContent=btn.title=dataName(g,k);btn.onclick=()=>select(k)
    btn.setAttribute('aria-pressed',k===index);th.append(btn);tr.append(th)
  }
  const body=table.createTBody()
  const rows=[
    ['来源',g=>source(g)],['单位',g=>g.unit],['网格',g=>g.nx+' × '+g.ny],
    ['步长 X / Y (mm)',g=>f(g.dx)+' / '+f(g.dy)],['有效 / 区内',(_,s)=>s.n+' / '+s.total],
    ['零值 / 缺失',(_,s)=>s.zeros+' / '+s.missing],['不均匀度 (%)',(_,s)=>f(s.nu)],
    ['均值',(_,s)=>f(s.avg)],['最小 / 最大',(_,s)=>f(s.min)+' / '+f(s.max)],
    ['已知格功率 (W)',(_,s)=>f(s.power)],['质心 (mm)',(_,s)=>coord(s.cx,s.cy)],
    ['中心偏移 (mm)',(_,s)=>f(s.offset)],['D80 (mm)',(_,s)=>f(s.d80)],['提示',(_,s)=>s.note||'—']
  ]
  for(const [label,get] of rows){
    const row=body.insertRow();row.insertCell().textContent=label
    for(const {g,s} of groups)row.insertCell().textContent=get(g,s)
  }
  $('Compare').replaceChildren(table)
}
export function initAnalysis({modal,toast}){
  let data=[],groups=[],index=0,view='heat',shape='circle',picking=false,angle=.64
  let plotted={},drag,raf=0
  const canvas=$('Plot'),dialog=$('Input')
  const modes=Array.from($('Modes').querySelectorAll('button'))
  const shapes=Array.from($('Shapes').querySelectorAll('button'))
  const region=()=>({shape,x:$('X').valueAsNumber,y:$('Y').valueAsNumber,d:$('D').valueAsNumber,w:$('W').valueAsNumber,h:$('H').valueAsNumber,omit:$('Zero').value==='omit'})
  function plot(){
    if($('Page').hidden||!groups.length||view==='compare')return
    const {g,s}=groups[index]
    plotted=plotGrid(canvas,g,s,view,angle)
    $('Hint').textContent=picking?'点击热图中的目标格心，或再次点选取消':plotted.hint
  }
  function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(plot)}
  new ResizeObserver(schedule).observe($('Stage'))
  function display(){
    const g=data[index],s=groups[index]?.s,ok=!!s,table=view==='compare'
    $('Start').hidden=!!g
    canvas.hidden=!ok||table
    $('Compare').hidden=!ok||!table
    $('SavePlot').disabled=!ok||table
    $('Pick').disabled=!ok
    $('Align').disabled=!g
    $('Export').disabled=!ok
    $('Add').disabled=$('Load').disabled=$('Paste').disabled=data.length>=6
    $('Delete').disabled=$('Set').disabled=!g
    $('Pick').setAttribute('aria-pressed',picking)
    canvas.dataset.view=view;canvas.dataset.picking=picking
    for(const b of modes){b.disabled=!ok;b.setAttribute('aria-pressed',view===b.dataset.view)}
    $('Count').textContent=data.length+' / 6 组'
    $('Detail').textContent=g?g.nx+' × '+g.ny+' 格  ·  步长 '+f(g.dx,4)+' × '+f(g.dy,4)+' mm':'可同时导入多组数据进行对比'
    $('Source').textContent=g?source(g):'仅在本机处理'
    $('Source').classList.toggle('anDemo',!!g?.demo)
    $('Hint').textContent=g?(ok?'':'请检查评价区域'):'等待导入 · 不运行光线追迹'
    $('Units').textContent=g?.unit||''
    $('Coverage').innerHTML=[['有效格',s?.n],['零值格',s?.zeros],['缺失格',s?.missing]].map(([k,v])=>'<div><strong>'+(v??'—')+'</strong>'+k+'</div>').join('')
    $('Values').innerHTML=metric(g?.unit==='W/m²'?'辐照不均匀度':'不均匀度',s?.nu,'%')+
      metric(g?.unit==='lx'?'平均照度':g?.unit==='相对值'?'平均值':'平均辐照度',s?.avg,g?.unit||'')+
      metric('区域功率',s?.power,g&&g.unit!=='W/m²'?'不适用':'W')+metric('光斑 D80',s?.d80,'mm')
    $('More').replaceChildren()
    for(const [key,val] of [['最小',f(s?.min)],['最大',f(s?.max)],['质心',coord(s?.cx,s?.cy)+' mm'],['中心偏移',f(s?.offset)+' mm']]){
      const span=document.createElement('span'),b=document.createElement('b')
      span.textContent=key+' ';b.textContent=val;span.append(b);$('More').append(span)
    }
    $('Note').textContent=s?.note||'';$('Note').hidden=!s?.note
    if(!ok)return
    if(table){
      compare(groups,index,select)
      const mixed=new Set(data.map(d=>d.unit)).size>1
      $('Hint').textContent=data.length===1?'添加更多网格，即可并排比较':mixed?'含不同单位，请勿直接比较绝对数值':'各组共用区域设置 · 点列名切换当前组'
      if(data.some(d=>d.demo)){
        $('Source').textContent='含数学算例 · 非追迹';$('Source').classList.add('anDemo')
      }
    }else schedule()
  }
  function refresh(){
    const r=region()
    for(const b of shapes)b.setAttribute('aria-pressed',b.dataset.shape===shape)
    $('Circle').hidden=shape!=='circle';$('Rect').hidden=shape!=='rect'
    $('Center').hidden=$('Aim').hidden=shape==='full'
    $('Problem').hidden=true
    try{
      const positive=a=>Number.isFinite(a)&&a>0
      if(shape!=='full'&&(![r.x,r.y].every(Number.isFinite)||!(shape==='circle'?positive(r.d):positive(r.w)&&positive(r.h))))throw Error('请填写中心坐标和大于零的评价尺寸')
      groups=data.map(g=>({g,s:gridStats(g,r)}))
    }catch(e){groups=[];picking=false;$('Problem').hidden=false;$('Problem').textContent=e.message}
    display()
  }
  function select(k){
    picking=false;index=k;$('Set').selectedIndex=k;display()
  }
  function switchSet(k){
    index=Math.max(0,k);picking=false
    $('Set').replaceChildren(...(data.length?data.map((g,i)=>new Option(dataName(g,i),String(i))):[new Option('尚未导入数据')]))
    $('Set').selectedIndex=index
    if(!data.length)view='heat'
    refresh()
  }
  $('Set').onchange=()=>select($('Set').selectedIndex)
  $('Delete').onclick=()=>{
    data.splice(index,1);switchSet(Math.min(index,data.length-1))
  }
  $('Example').onclick=()=>{
    data.push(gridDemo());$('Reset').click();switchSet(data.length-1)
  }
  $('Help').onclick=$('Format').onclick=()=>modal('LightTools 仿真分析',guide+formulas)
  $('Info').onclick=()=>modal('统计口径与图表',formulas)
  for(const b of shapes)b.onclick=()=>{shape=b.dataset.shape;picking=false;refresh()}
  for(const b of modes)b.onclick=()=>{view=b.dataset.view;picking=false;display()}
  $('Region').oninput=()=>{picking=false;refresh()}
  $('Reset').onclick=()=>{
    for(const id of ['D','W','H'])$(id).value=150
    $('X').value=$('Y').value=0;$('Zero').value='keep';shape='circle';picking=false;refresh()
  }
  function center(x,y){
    $('X').value=+x.toPrecision(14);$('Y').value=+y.toPrecision(14)
    picking=false;refresh()
  }
  $('Align').onclick=()=>{
    const g=data[index];center(g.x0+(g.nx-1)*g.dx/2,g.y0+(g.ny-1)*g.dy/2)
  }
  $('Pick').onclick=()=>{view='heat';picking=!picking;display()}
  canvas.onpointerdown=e=>{
    if(view==='surface'){canvas.setPointerCapture(e.pointerId);drag={a:angle,x:e.clientX}}
    if(picking){
      const hit=plotted.hit?.(e.offsetX,e.offsetY)
      if(hit?.x!=null)center(hit.x,hit.y)
    }
  }
  canvas.onpointermove=e=>{
    if(drag){angle=drag.a+(e.clientX-drag.x)*.012;schedule();return}
    const hit=plotted.hit?.(e.offsetX,e.offsetY)
    $('Hint').textContent=hit?.label||plotted.hint||''
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointerleave=()=>{$('Hint').textContent=plotted.hint||''}
  $('Export').onclick=()=>{
    modal('导出分析结果','<p>将所有组的区域、单位、数据来源和结果保存为 CSV。空字段表示缺失或指标无定义。数学算例单独标明。</p><label class="box"><select id="anCSV" aria-label="导出内容" style="appearance:auto"><option value="summary">各组统计汇总</option><option value="profiles">各组水平、垂直与径向截面</option></select></label>','下载 CSV',()=>{
      const key=$('CSV').value
      save(new Blob([gridCSV(groups,key)],{type:'text/csv;charset=utf-8'}),'Receiver_'+key+'.csv')
    })
  }
  $('SavePlot').onclick=()=>{
    plot()
    const {g,s}=groups[index],out=document.createElement('canvas'),p=s.p
    const d=canvas.width/canvas.clientWidth
    out.width=canvas.width;out.height=canvas.height+Math.ceil(100*d)
    const c=out.getContext('2d'),w=out.width/d
    c.scale(d,d);c.fillStyle='white';c.fillRect(0,0,w,out.height/d)
    c.drawImage(canvas,0,48,w,canvas.height/d)
    c.fillStyle='#172e50';c.font='bold 14px sans-serif'
    c.fillText(source(g)+'  ·  '+modes.find(b=>b.dataset.view===view).textContent+'  ·  '+g.name,12,20,w-24)
    c.font='12px sans-serif'
    const shapeName=p.full?'全网格':p.circle?'Ø '+f(p.a*2)+' mm':f(p.a*2)+' × '+f(p.b*2)+' mm'
    c.fillText(shapeName+'  ·  中心 '+coord(p.x,p.y)+' mm  ·  '+(p.omit?'排除零值':'计入零值')+'  ·  '+s.note,12,39,w-24)
    c.fillText(plotted.hint,12,canvas.height/d+68,w-24)
    c.fillText('均值 '+f(s.avg)+' '+g.unit+'    不均匀度 '+f(s.nu)+' %    D80 '+f(s.d80)+' mm    偏移 '+f(s.offset)+' mm',12,canvas.height/d+87,w-24)
    out.toBlob(blob=>blob?save(blob,'Receiver_'+view+(g.demo?'_demo':'')+'.png'):toast('图表保存失败'))
  }
for(const u of gridUnits)$('Unit').add(new Option(u,u))
  let queue=[],guess,serial=0
  const error=t=>{$('Error').textContent=t;$('Error').hidden=!t}
  function fields(){
    const k=$('Kind').value==='auto'?guess?.guess:$('Kind').value
    $('Axis').hidden=k==='matrix';$('Calibrate').hidden=k!=='matrix'
  }
  function trimHeader(text){
    const n=$('Skip').valueAsNumber
    if(!Number.isInteger(n)||n<0||n>9999)throw Error('跳过行数应在 0 至 9999 之间')
    if(!n)return text
    const re=/\r\n?|\n/g
    for(let i=0;i<n;i++)if(!re.exec(text))throw Error('跳过后没有数据，请减小跳过行数')
    return text.slice(re.lastIndex)
  }
  function readInfo(){
    guess=null;error('')
    $('Detected').textContent='';$('Unit').value=$('Coord').value=''
    const text=queue[0]?.text||$('Text').value
    if(text.trim())try{
      const body=trimHeader(text)
      if(queue.length)$('Raw').textContent=body.slice(0,2000).split(/\r\n?|\n/).slice(0,6).join('\n')
      guess=inspectGrid(body)
      $('Detected').textContent=(queue.length>1?'首份文件 · ':'')+guess.shape+'  ·  '+format[guess.guess]
      $('Unit').value=guess.unit;$('Coord').value=guess.coord
    }catch(e){error(e.message)}
    fields()
  }
  $('Kind').onchange=fields
  $('Text').oninput=$('Skip').oninput=readInfo
  $('Cancel').onclick=$('Close').onclick=()=>dialog.close()
  dialog.onclose=()=>{serial++;queue=[];$('Text').value=''}
  function start(files=[]){
    if(files.length+data.length>6||data.length>=6){toast('最多保留 6 组，请先移除一组');return}
    queue=[]
    $('Kind').value='auto';$('First').value='top'
    $('Width').value=$('Height').value=$('Text').value=''
    $('Skip').value=0;$('Raw').textContent='';$('Raw').hidden=!files.length
    $('Text').hidden=!!files.length
    $('FileName').textContent=files.length?files.map(f=>f.name).join('、'):'请粘贴原始表格，保留表头和分隔符'
    $('Title').textContent=files.length?'导入接收器数据':'粘贴接收器数据'
    $('Apply').disabled=!!files.length
    readInfo()
    dialog.showModal()
    if(!files.length){$('Text').focus();return}
    const token=++serial
    ;(async()=>{
      try{
        for(const file of files){
          if(file.size>32*1024*1024)throw Error('每份文件不能超过 32 MB')
          const bytes=await file.arrayBuffer()
          if(token!==serial)return
          queue.push({text:decodeGrid(bytes),name:file.name})
        }
        readInfo();$('Apply').disabled=false
      }catch(e){if(token===serial)error(e.message)}
    })()
  }
  $('Add').onclick=$('Open').onclick=$('Load').onclick=()=>$('File').click()
  $('File').onchange=()=>{
    const files=Array.from($('File').files)
    $('File').value=''
    if(files.length)start(files)
  }
  $('Paste').onclick=()=>start()
  let count=0
  $('Apply').onclick=()=>{
    const opts={kind:$('Kind').value,unit:$('Unit').value,coord:$('Coord').value,width:$('Width').value,height:$('Height').value,bottom:$('First').value==='bottom'}
    const pending=queue.length?queue:[{name:'粘贴表格 '+(count+1),text:$('Text').value}]
    let name=''
    try{
      const added=pending.map(file=>{
        name=file.name
        const g=parseGrid(trimHeader(file.text),opts)
        if(pending.length>1&&opts.kind==='auto'&&g.kind!==guess?.guess)throw Error('同批文件的网格格式应一致，请分别导入')
        return {...g,name}
      })
      if(!queue.length)count++
      const k=data.length
      data.push(...added);dialog.close();view=added.length>1?'compare':'heat';switchSet(k)
      toast('已导入 '+added.length+' 组接收器数据')
    }catch(e){error((pending.length>1?name+' · ':'')+e.message)}
  }
  $('Page').ondragover=e=>{
    if(!e.dataTransfer.types.includes('Files'))return
    e.preventDefault();$('Drag').hidden=false
  }
  $('Page').ondragleave=e=>{if(!$('Page').contains(e.relatedTarget))$('Drag').hidden=true}
  $('Page').ondrop=e=>{
    e.preventDefault();$('Drag').hidden=true
    if(e.dataTransfer.files.length)start(Array.from(e.dataTransfer.files))
  }
  switchSet(0)
  return {refresh}
}
