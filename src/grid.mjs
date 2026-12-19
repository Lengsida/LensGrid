// Receiver samples are cell averages at their centres. Internal axes increase in mm.
const cap=1048576
const units={'W/m²':1,'mW/cm²':10,'W/cm²':1e4,'W/mm²':1e6,'mW/mm²':1e3,'mW/m²':.001,'µW/cm²':.01,'lx':null,'相对值':null}
export const gridUnits=Object.keys(units)
const scales={mm:1,cm:10,m:1000,'µm':.001}
function check(ok,msg){if(!ok)throw Error(msg)}
function num(s){
  check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?$/.test(s),'无法读取数值「'+String(s).slice(0,36)+'」')
  const n=Number(s.replace(/[dD]/,'e'))
  check(Number.isFinite(n)&&Math.abs(n)<=1e100,'数值超出可计算范围')
  return n
}
function sample(s){
  if(/^(?:|na|n\/a|nan|null|--|—|#n\/a)$/i.test(s))return NaN
  const n=num(s)
  check(n>=0,'检测到负值，请核对列顺序和网格类型')
  return n
}
function fields(line){
  let a
  if(/[,;，]/.test(line))a=line.split(/[,;，]/)
  else if(line.includes('\t'))a=line.split('\t')
  else a=line.trim().split(/\s+/)
  return a.map(v=>v.trim().replace(/^"(.*)"$/,'$1').trim())
}
function record(t){
  return /^(?:[+-]?(?:\d|\.\d)|(?:na|n\/a|nan|null|--|—|#n\/a)?(?:$|[\s,;，]))/i.test(t)
}
export function decodeGrid(bytes){
  const b=new Uint8Array(bytes)
  if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(b)
  if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(b)
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}
  catch{return new TextDecoder('gb18030').decode(b)}
}
function readTable(text){
  check(typeof text==='string'&&text.length<=32*1024*1024,'每个文件最多 32 MB')
  check(!/\0|LT_RDF_VERSION|LT_STARTOFDATA|power_fraction|wavelength_nm|^PK\u0003|^\s*[{<]|^.*(?:direction.cosine|ray_number|^ray_id)/im.test(text),'请导入接收器网格文本。工程、光线、Excel 工作簿请先转换为网格表。')
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  const header=[],rows=[]
  for(let i=0;i<lines.length;i++){
    const raw=lines[i],t=raw.trim()
    if(!t&&!/^\t+$/.test(raw))continue
    if(/^(?:#(?!N\/A)|!|\/\/)/i.test(t)){if(!rows.length)header.push(t);continue}
    const a=fields(raw)
    if(!rows.length)check(!/^(?:inf(?:inity)?|err|invalid|\*+|#value!|#ref!)$/i.test(a[0]),'首行存在非法数值，请核对数据')
    if(!rows.length&&(!record(a[0])||(!a[0]&&!a.slice(1).every(record)))){
      header.push(raw);continue
    }
    check(!rows.length||a.length===rows[0].length,'第 '+(i+1)+' 行的列数与首行不一致，请移除说明行或检查分隔符')
    check(a.length*(rows.length+1)<=cap*3+4096,'网格过大，请减少网格数量')
    rows.push(a)
  }
  check(rows.length>1&&rows[0].length>1,'未找到二维网格。请粘贴至少 2 行、2 列数据。')
  const title=header.at(-1)?.replace(/^\s*#\s*/,'')||''
  const labels=fields(title.replace(/([a-zA-Z])\s+(?=[[(])/g,'$1')),axisTitle=/^(?:y[\\\/]x|x[\\\/]y|x|y|mm|cm|m|µm)\b/i.test(labels[0])&&labels.slice(1).every(record)&&labels.length>=3
  const order=['x','y','e'].map((k,i)=>labels.findIndex(s=>i<2?new RegExp('^'+k+'(?:$|[^a-z])','i').test(s):/^(?:e(?:$|[^a-z])|value|cellvalue|irradiance|illuminance|辐照度|照度|数值|z$)/i.test(s)))
  const xyz=labels.length>=3&&order.every(n=>n>=0)
  check(!xyz||labels.length===rows[0].length,'坐标列表头与数据列数不匹配，请检查单位和分隔符')
  if(axisTitle){
    check(rows[0].length===labels.length,'首行 X 坐标数与每行数据列数不一致')
    rows.unshift(['',...labels.slice(1)])
  }
  const axis=axisTitle||(rows.length>2&&rows[0].length>2&&!rows[0][0]&&rows[0].slice(1).every(v=>v!==''))
  const guess=xyz?'xyz':axis?'axis':rows[0].length===3?'choose':'matrix'
  const meta=header.join('\n').replace(/μ/g,'µ').replace(/\^?2/g,'²').replace(/\buW/g,'µW').replace(/\b(µ?m?W)\s*\/\s*/g,'$1/')
  const hints=gridUnits.filter(u=>u==='lx'?/\blux\b|\blx\b/i.test(meta):u==='相对值'?/relative|normalized|相对值/i.test(meta):new RegExp('(?:^|[^a-zA-Zµ])'+u.replace('/','\\s*/\\s*')).test(meta))
  const lengths=[...new Set([...meta.matchAll(/(?:^|[\s,;_[(])([cµm]?m)(?![a-zA-Z²])/gi)].map(m=>m[1].toLowerCase().replace('μ','µ')))]
  return {rows,axisTitle,order:xyz?order:[0,1,2],xyz,guess,unit:hints.length===1?hints[0]:'',coord:lengths.length===1?lengths[0]:'',hints,lengths}
}
export function inspectGrid(text){
  const {rows,guess,unit,coord,hints,lengths}=readTable(text)
  return {guess,unit,coord,hints,lengths,shape:rows[0].length+' 列 × '+rows.length+' 行'}
}
function axisInfo(vals,k,scale){
  check(vals.length>=2&&vals.length<=16384,k+' 轴需有 2 至 16384 个位置')
  const step=(vals.at(-1)-vals[0])/(vals.length-1)
  check(Math.abs(step*scale)>=1e-9&&Math.abs(step*scale)<=1e9&&Math.abs(vals[0]*scale)<=1e10,k+' 轴步长或坐标无效')
  check(vals.every((v,i)=>Math.abs(v-(vals[0]+step*i))<=Math.abs(step)*.001),k+' 轴需严格单调、等间距，不能有重复坐标')
  return {start:Math.min(vals[0],vals.at(-1))*scale,step:Math.abs(step)*scale,flip:step<0}
}
export function parseGrid(text,options={}){
  const t=readTable(text),rows=t.rows
  const kind=options.kind&&options.kind!=='auto'?options.kind:t.guess
  const rawUnit=options.unit||t.unit,coord=options.coord||t.coord
  check(gridUnits.includes(rawUnit),'请选择数值单位。未知标定请用相对值。')
  check(!t.hints.length||(t.hints.length===1&&rawUnit===t.unit),'表头数值单位与设置不符或存在多种单位，请核实表头后分开导入')
  check(['matrix','axis','xyz'].includes(kind),'三列无标题数据有歧义，请选三列坐标或纯矩阵')
  check(!t.axisTitle||kind==='axis','首行已标明坐标，请选含首行首列坐标')
  check(!t.xyz||kind==='xyz','表头含 X、Y、数值列，请选坐标列格式')
  const factor=units[rawUnit]??1,unit=units[rawUnit]==null?rawUnit:'W/m²'
  let nx,ny,x0,y0,dx,dy,v
  function allocate(){
    check(nx>=2&&ny>=2&&nx<=16384&&ny<=16384&&nx*ny<=cap,'请用至少 2 × 2 的网格，每轴最多 16384 点、总计不超过 1,048,576 点')
    v=new Float64Array(nx*ny).fill(NaN)
  }
  if(kind==='matrix'){
    nx=rows[0].length;ny=rows.length;allocate()
    const w=Number(options.width),h=Number(options.height)
    check(w>0&&h>0&&w<=1e9&&h<=1e9&&w/nx>=1e-9&&h/ny>=1e-9,'请填写接收器实际全宽和全高，单位 mm')
    dx=w/nx;dy=h/ny;x0=(dx-w)/2;y0=(dy-h)/2
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)v[(options.bottom?j:ny-1-j)*nx+i]=sample(rows[j][i])*factor
  }else{
    check(Object.hasOwn(scales,coord),'请选择坐标单位')
    check(!t.lengths.length||(t.lengths.length===1&&coord===t.coord),'表头坐标单位与设置不符，请统一坐标单位后导入')
    const [xi,yi,ei]=t.order
    if(kind==='xyz')check(t.xyz?Math.max(xi,yi,ei)<rows[0].length:rows[0].length===3,'请使用 X、Y、数值三列，或提供带列名的表头')
    const sorted=k=>Array.from(new Set(rows.map(a=>num(a[k])))).sort((a,b)=>a-b)
    const xs=kind==='xyz'?sorted(xi):rows[0].slice(1).map(num)
    const ys=kind==='xyz'?sorted(yi):rows.slice(1).map(a=>num(a[0]))
    nx=xs.length;ny=ys.length;allocate()
    const x=axisInfo(xs,'X',scales[coord]),y=axisInfo(ys,'Y',scales[coord])
    x0=x.start;y0=y.start;dx=x.step;dy=y.step
    if(kind==='xyz'){
      const map=a=>new Map(a.map((n,i)=>[n,i]))
      const mx=map(xs),my=map(ys),used=new Uint8Array(nx*ny)
      for(const a of rows){
        const idx=my.get(num(a[yi]))*nx+mx.get(num(a[xi]))
        check(!used[idx],'检测到重复的 X、Y 坐标。每格只允许一个值。')
        used[idx]=1;v[idx]=sample(a[ei])*factor
      }
    }else for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      v[(y.flip?ny-1-j:j)*nx+(x.flip?nx-1-i:i)]=sample(rows[j+1][i+1])*factor
    }
  }
  let peak=-Infinity,missing=0
  for(const e of v)if(Number.isNaN(e))missing++;else peak=Math.max(e,peak)
  check(peak>=0,'网格没有可用数值')
  return {nx,ny,x0,y0,dx,dy,v,peak,missing,unit,rawUnit,kind,coord:kind==='matrix'?'mm':coord}
}
export function gridDemo(){
  // Synthetic super-Gaussian only. Never label this as traced or measured.
  const nx=121,ny=101,x0=-120,y0=-100,dx=2,dy=2,v=new Float64Array(nx*ny)
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=x0+dx*i,y=y0+dy*j,r2=((x-4)/89)**2+((y+3)/86)**2
    v[j*nx+i]=1000*Math.exp(-(r2**5))*(1+.038*Math.cos(.12*x)*Math.cos(.12*y))
  }
  return {nx,ny,x0,y0,dx,dy,v,peak:1038,missing:0,unit:'W/m²',rawUnit:'W/m²',kind:'matrix',coord:'mm',demo:true,name:'超高斯数学算例'}
}
export function gridRegion(g,r){
  const w=g.nx*g.dx,h=g.ny*g.dy,cx=g.x0+(g.nx-1)*g.dx/2,cy=g.y0+(g.ny-1)*g.dy/2
  const full=r.shape==='full',circle=r.shape==='circle'
  const x=full?cx:+r.x,y=full?cy:+r.y,a=full?w/2:(circle?r.d:r.w)/2,b=full?h/2:(circle?r.d:r.h)/2
  check((circle||full||r.shape==='rect')&&[x,y,a,b].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e12)&&a>0&&b>0,'请填写有效的中心坐标和正的评价尺寸')
  const outside=Math.abs(cx-x)+a>w*.5+g.dx*1e-7||Math.abs(cy-y)+b>h*.5+g.dy*1e-7
  return {x,y,a,b,full,circle,outside,omit:!!r.omit}
}
export function inRegion(p,x,y){
  if(p.full)return true
  const u=Math.abs(x-p.x)/p.a,v=Math.abs(y-p.y)/p.b
  return (p.circle?u*u+v*v:Math.max(u,v))<=1+1e-10
}
export function gridStats(g,r){
  const p=gridRegion(g,r),{nx,ny,x0,y0,dx,dy,v}=g
  let min=Infinity,max=-Infinity,n=0,zeros=0,missing=0,sum=0,sx=0,sy=0,total=0
  const indices=new Uint32Array(v.length)
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=x0+i*dx,y=y0+j*dy
    if(!inRegion(p,x,y))continue
    total++
    const k=j*nx+i,e=v[k]
    if(Number.isNaN(e)){missing++;continue}
    if(!e){zeros++;if(p.omit)continue}
    min=Math.min(e,min);max=Math.max(e,max)
    sum+=e;sx+=(x-p.x)*e;sy+=(y-p.y)*e
    indices[n++]=k
  }
  const area=dx*dy*1e-6
  const power=g.unit==='W/m²'&&total>missing?sum*area:null
  const avg=n?sum/n:null,nu=max>0?(max-min)/(max+min)*100:null
  let cx=null,cy=null,offset=null,d80=null
  if(sum>0){
    cx=p.x+sx/sum;cy=p.y+sy/sum;offset=Math.hypot(sx/sum,sy/sum)
    const distance=new Float64Array(v.length),ids=indices.subarray(0,n)
    for(const k of ids)distance[k]=(x0+k%nx*dx-cx)**2+(y0+Math.floor(k/nx)*dy-cy)**2
    ids.sort((a,b)=>distance[a]-distance[b])
    let acc=0
    for(const k of ids){
      acc+=v[k]
      if(acc>=.8*sum){d80=2*Math.sqrt(distance[k]);break}
    }
  }
  const messages=[]
  if(p.outside)messages.push('超出网格，仅统计交集')
  if(missing)messages.push('含缺失，仅统计已知值')
  if(!total)messages.push('区域内无格心')
  else if(!n)messages.push('无有效样本')
  else if(!sum)messages.push('全零，不均匀度与光斑未定义')
  else if(n===1)messages.push('仅一个有效网格')
  if(p.omit&&zeros)messages.push('已排除零值')
  return {p,n,total,missing,zeros,avg,min:n?min:null,max:n?max:null,power,nu,cx,cy,offset,d80,note:messages.join(' · ')}
}
export function gridProfile(g,p,mode){
  const {nx,ny,x0,y0,dx,dy,v}=g,radial=mode==='radial',horizontal=mode==='horizontal'
  const axis=horizontal?'X':radial?'R':'Y',out=[]
  const row=Math.round((p.y-y0)/dy),col=Math.round((p.x-x0)/dx)
  const line=horizontal?y0+row*dy:x0+col*dx
  const width=Math.max(dx,dy),bins=new Map()
  function value(k){
    const e=v[k]
    return Number.isNaN(e)||(!e&&p.omit)?null:e
  }
  if(radial){
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=x0+i*dx,y=y0+j*dy
      if(!inRegion(p,x,y))continue
      const k=Math.floor(Math.hypot(x-p.x,y-p.y)/width),e=value(j*nx+i)
      if(!bins.has(k))bins.set(k,{sum:0,n:0})
      const b=bins.get(k)
      if(e!=null){b.sum+=e;b.n++}
    }
    const keys=Array.from(bins.keys()).sort((a,b)=>a-b)
    let prev
    for(const k of keys){
      if(prev!=null&&k>prev+1)out.push({u:(prev+1.5)*width,e:null,n:0})
      const b=bins.get(k)
      out.push({u:(k+.5)*width,e:b.n?b.sum/b.n:null,n:b.n})
      prev=k
    }
  }else{
    for(let k=0;k<(horizontal?nx:ny);k++){
      const i=horizontal?k:col,j=horizontal?row:k,x=x0+i*dx,y=y0+j*dy
      if(i<0||i>=nx||j<0||j>=ny||!inRegion(p,x,y))continue
      const e=value(j*nx+i)
      out.push({u:horizontal?x:y,e,n:e==null?0:1})
    }
  }
  return {axis,line:radial?null:line,width:radial?width:null,out}
}
function csvRow(values){
  return values.map(v=>{
    if(v==null)return ''
    if(typeof v==='number')return String(v)
    const s=String(v).replace(/[\r\n\t]/g,' ')
    return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  }).join(',')
}
export function gridCSV(groups,mode='summary'){
  const rows=[]
  if(mode==='summary')rows.push(csvRow(['组','数据','来源','输入单位','统计单位','网格列','网格行','左下格心X_mm','左下格心Y_mm','步长X_mm','步长Y_mm','区域','中心X_mm','中心Y_mm','宽或直径_mm','高_mm','零值','总格数','有效格数','零值格','缺失格','不均匀度_pct','均值','最小','最大','已知格功率_W','质心X_mm','质心Y_mm','偏移_mm','D80_mm','备注']))
  else rows.push(csvRow(['组','数据','来源','统计单位','截面轴','固定坐标_mm','环宽_mm','位置_mm','数值','有效格数','区域','中心X_mm','中心Y_mm','宽或直径_mm','高_mm','零值','备注']))
  for(const [index,{g,s}] of groups.entries()){
    const {p}=s,tag=[index+1,g.name,g.demo?'数学算例 · 非追迹':'用户导入'],region=[p.full?'全网格':p.circle?'圆形':'矩形',p.x,p.y,p.a*2,p.b*2,p.omit?'排除':'计入']
    if(mode==='summary'){
      rows.push(csvRow([...tag,g.rawUnit,g.unit,g.nx,g.ny,g.x0,g.y0,g.dx,g.dy,...region,s.total,s.n,s.zeros,s.missing,s.nu,s.avg,s.min,s.max,s.power,s.cx,s.cy,s.offset,s.d80,s.note]))
    }else for(const key of ['horizontal','vertical','radial']){
      const l=gridProfile(g,p,key)
      for(const q of l.out)rows.push(csvRow([...tag,g.unit,l.axis,l.line,l.width,q.u,q.e,q.n,...region,s.note]))
    }
  }
  return '\uFEFF'+rows.join('\r\n')+'\r\n'
}
