import {xeSampleMesh,isXeMesh,isXeVL,checkXeMesh,readXeMesh,xeAnglePoints} from './apod.mjs'
import {arcDefaults,arcErrors,arcParts,arcPlan,arcPicker,arcStart} from './arc.mjs'
// Single solid volume or three nested emitting surfaces. Coordinates in the design are always mm.
// An empty optical flux means 1 W for normalization, never the electrical rating.
export const xeDefaults=Object.freeze({
  shape:'ellipsoid',diameter:1,length:3,axis:'+Z',x:0,y:0,z:0,
  electrical:5000,flux:null,count:10000,angle:xeSampleMesh,spectrum:null,wavelength:550
})
export const xeComposite=Object.freeze({...xeDefaults,shape:'composite',arc:arcDefaults})
export const xePolarAxis=p=>p.shape==='composite'?(p.axis[0]==='+'?'-':'+')+p.axis[1]:p.axis
const limits={
  diameter:['直径',.001,1000],length:['轴向长度',.001,1000],x:['中心 X',-1e6,1e6],y:['中心 Y',-1e6,1e6],z:['中心 Z',-1e6,1e6],
  electrical:['额定电功率',1e-9,1e9],flux:['辐射功率',1e-9,1e9],count:['光线数量',1,500000],wavelength:['波长',1,1e6]
}
const radians=Math.PI/180
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
function checkPairs(pairs,kind){
  const angular=kind==='angle'
  if(!Array.isArray(pairs)||pairs.length<2||pairs.length>10000)throw Error('请输入 2 至 10000 行数据')
  let last=-Infinity,positive=false
  for(const [i,row] of pairs.entries()){
    if(!Array.isArray(row)||row.length!==2||!row.every(Number.isFinite))throw Error('第 '+(i+1)+' 行需要两列有效数字')
    const [x,y]=row
    if(angular?(x<0||x>180):(x<1||x>1e6))throw Error(angular?'极角应在 0° 至 180° 之间':'波长应在 1 至 1000000 nm 之间')
    if(y<0||y>1e100)throw Error('相对值应为非负数且不超过 10¹⁰⁰')
    if(x<=last)throw Error('第一列必须严格递增，不能有重复值')
    if(angular&&x-last<1e-5)throw Error('角度间隔过小，请合并相邻点')
    positive||=y>0
    last=x
  }
  if(!positive)throw Error('相对值不能全部为零')
  if(angular&&(pairs[0][0]!==0||pairs.at(-1)[0]!==180))throw Error('请提供完整的 0° 至 180° 数据，首行取 0，末行取 180')
}
export function readXeCurve(text,kind,options){
  if(kind==='angle'){
    const mesh=readXeMesh(text,options)
    if(mesh)return mesh
  }
  const rows=[]
  for(const [i,line] of text.replace(/^\uFEFF/,'').split(/\r\n?|\n/).entries()){
    const s=line.trim().replace(/−/g,'-')
    if(!s||s.startsWith('#'))continue
    const fields=s.split(/[,，;；\t]/.test(s)?/[,，;；\t]/:/\s+/).map(v=>v.trim())
    if(!rows.length&&fields.length===2&&/^(angle|theta|θ|极角|角度|波长|lambda|λ|wavelength)/i.test(fields[0]))continue
    if(fields.length!==2||!fields.every(v=>number.test(v)))throw Error('第 '+(i+1)+' 行应为两列数字，使用逗号、空格或制表符分隔')
    rows.push(fields.map(Number))
  }
  checkPairs(rows,kind)
  return rows
}
export function xeErrors(p){
  const errors={}
  for(const [k,[label,lo,hi]] of Object.entries(limits)){
    if(k==='length'&&p.shape==='sphere')continue
    if(p.shape==='composite'&&['diameter','length'].includes(k))continue
    const n=p[k]
    if(n===null&&['flux','electrical'].includes(k))continue
    if(!Number.isFinite(n)||n<lo||n>hi)errors[k]=(p.shape==='composite'?label.replace('中心','阴极'):label)+'应在 '+lo+' 至 '+hi+' 之间'
  }
  if(!Number.isInteger(p.count))errors.count='光线数量应为 1 至 500000 的整数'
  if(p.flux!=null&&p.electrical!=null&&p.flux>p.electrical)errors.flux='辐射功率不能超过额定电功率'
  if(p.shape==='composite'){
    const err=arcErrors(p.arc)
    Object.assign(errors,err)
    if(!Object.keys(err).length&&p.count<arcParts(p.arc).filter(q=>q.fraction>0).length)errors.count='每个有功率的子光源至少需要一条光线'
  }
  if(!['sphere','ellipsoid','cylinder','composite'].includes(p.shape))errors.shape='发光区形状无效'
  if(!['+X','-X','+Y','-Y','+Z','-Z'].includes(p.axis))errors.axis='灯轴方向无效'
  for(const key of ['angle','spectrum'])if(p[key]!==null){
    try{
      if(key==='angle'&&isXeMesh(p.angle))checkXeMesh(p.angle)
      else checkPairs(p[key],key)
    }catch(e){errors[key]=e.message}
  }
  return errors
}
function assertXe(p){
  const error=Object.values(xeErrors(p))[0]
  if(error)throw Error(error)
}
export const xeLength=p=>p.shape==='composite'?p.arc.outerH:p.shape==='sphere'?p.diameter:p.length
export const xeVolume=p=>p.shape==='composite'?null:Math.PI*(p.diameter/2)**2*xeLength(p)*(p.shape==='cylinder'?1:2/3)
export function xeArcModel(p){
  const point=t=>orient(0,0,t,p.axis).map((v,k)=>v+[p.x,p.y,p.z][k])
  return {spatial:'nested_emitting_surfaces',reference:'cathode',cathode_mm:point(0),anode_mm:point(p.arc.gap),
    cathodeToAnode:p.axis,polarZero:xePolarAxis(p),axialLength_mm:xeLength(p),
    method:'Uniform-area normal quantiles coupled to global angular CDF. Outward antipodal correction if needed. Closed cylinders.',
    sources:arcPlan(p).map(q=>({...q,center_mm:point(q.centerOffset_mm),power_W:(p.flux??1)*q.fraction}))}
}
export function xeJSON(p){
  assertXe(p)
  const inputs={...p,length:xeLength(p)}
  if(p.shape==='composite'){delete inputs.diameter;delete inputs.length}
  else delete inputs.arc
  return JSON.stringify({schema:'LensGrid/Xenon/1',inputs,model:{
    units:{position:'mm',size:'mm',angle:'deg',wavelength:'nm',flux:'W',electrical:'W'},
    ...(p.shape==='composite'?xeArcModel(p):{axialLength_mm:xeLength(p),volume_mm3:xeVolume(p),spatial:'uniform_volume'}),
    radiantFlux_W:p.flux??1,normalized:p.flux===null,angular:!p.angle?'isotropic':isXeMesh(p.angle)&&p.angle.mode==='bins'?'spheremesh_intensity_constant_per_bin':'axisymmetric_intensity_linear_in_cos_theta',
    spectrum:p.spectrum?'relative_density_per_nm_linear':'monochromatic',seed:20261213,
    note:'Emission model only. No propagation, measurement or optical ray tracing.'
  }},null,2)
}
export function readXeJSON(text){
  const data=JSON.parse(text)
  if(data?.schema!=='LensGrid/Xenon/1'||!data.inputs)throw Error('请导入氙灯模型 JSON 文件')
  const p=Object.fromEntries(Object.keys(xeDefaults).map(k=>[k,data.inputs[k]]))
  if(p.shape==='composite'){
    p.length=xeDefaults.length;p.diameter=xeDefaults.diameter
    p.arc=Object.fromEntries(Object.keys(arcDefaults).map(k=>[k,data.inputs.arc?.[k]]))
  }
  if(p.shape==='sphere')p.length=p.diameter
  assertXe(p)
  return p
}
// Piecewise linear probability density. For an axisymmetric intensity, dΩ=2π d(-cos θ).
// The same inverse CDF works for wavelength density and for intensity per steradian.
function sampler(points,angular){
  const max=points.reduce((m,r)=>Math.max(m,r[1]),0)
  const xs=points.map(([x])=>angular?-Math.cos(x*radians):x)
  const ys=points.map(([,y])=>y/max)
  const bins=[]
  let total=0
  for(let i=1;i<xs.length;i++){
    const a=ys[i-1],b=ys[i],dx=xs[i]-xs[i-1],area=(a+b)*dx/2
    if(area>0){bins.push({start:total,end:total+area,area,a,b,x:xs[i-1],dx});total+=area}
  }
  if(!(total>0))throw Error('分布积分过小，请核对数据')
  return u=>{
    const s=u*total
    let lo=0,hi=bins.length-1
    while(lo<hi){const mid=(lo+hi)>>1;if(s<bins[mid].end)hi=mid;else lo=mid+1}
    const {start,area,a,b,x,dx}=bins[lo],t=Math.min(1,Math.max(0,(s-start)/area))
    const f=t>0?t*(a+b)/(a+Math.sqrt((1-t)*a*a+t*b*b)):0
    return x+dx*f
  }
}
function rng(){
  let state=20261213
  return ()=>{
    state=(state+0x6D2B79F5)|0
    let v=Math.imul(state^(state>>>15),1|state)
    v^=v+Math.imul(v^(v>>>7),61|v)
    return ((v^(v>>>14))>>>0)/4294967296
  }
}
function orient(x,y,z,axis){
  const sign=axis[0]==='+'?1:-1
  if(axis[1]==='X')return [sign*z,y,-sign*x]
  if(axis[1]==='Y')return [x,sign*z,-sign*y]
  return [sign*x,y,sign*z]
}
export function xeSampler(p){
  assertXe(p)
  const rand=rng(),R=p.diameter/2,H=xeLength(p)/2,turn=2*Math.PI
  const polar=p.angle?sampler(xeAnglePoints(p.angle),true):u=>2*u-1
  const lambda=p.spectrum?sampler(p.spectrum,false):()=>p.wavelength
  if(p.shape==='composite'){
    const pick=arcPicker(p)
    return ()=>{
      // 0 degrees points towards the cathode, opposite to the construction axis.
      const part=pick(),u=rand(),az=turn*rand(),mu=Math.max(-1,Math.min(1,polar(u)))
      const s=Math.sqrt(1-mu*mu),direction=orient(s*Math.cos(az),s*Math.sin(az),mu,p.axis)
      const local=arcStart(part,u,az,mu,rand)
      const [x,y,z]=orient(...local,p.axis)
      return {local,pos:[x+p.x,y+p.y,z+p.z],direction,source:part.id,weight:part.weight,nm:lambda(rand())}
    }
  }
  return ()=>{
    const u=2*rand()-1,phi=turn*rand(),r=rand()
    const cylinder=p.shape==='cylinder',radius=cylinder?Math.sqrt(r):Math.cbrt(r)
    const radial=R*radius*(cylinder?1:Math.sqrt(1-u*u))
    const local=[radial*Math.cos(phi),radial*Math.sin(phi),H*u*(cylinder?1:radius)]
    const [x,y,z]=orient(...local,p.axis)
    const az=turn*rand(),mu=Math.min(1,Math.max(-1,-polar(rand()))),s=Math.sqrt(1-mu*mu)
    const direction=orient(s*Math.cos(az),s*Math.sin(az),mu,p.axis)
    return {local,pos:[x+p.x,y+p.y,z+p.z],direction,weight:1/p.count,nm:lambda(rand())}
  }
}
// LightTools ASCII RDF 2.0, Sentaurus Device User Guide H-2013.03, example n99_000000_des_lighttools.txt.
// Use micrometers exactly as in the specification example. Ray weights are fractions of total power.
export function xeHeader(p){
  return ['# LensGrid Xenon - synthetic emission only',
    ...(p.shape==='composite'?['# Nested surfaces. Cathode (mm) '+[p.x,p.y,p.z].join(' ')+' to anode '+p.axis+' polar zero '+xePolarAxis(p),
      ...arcPlan(p).map(q=>'# '+q.id+' R_mm '+q.radius_mm+' '+(q.height_mm?'H_mm '+q.height_mm:'center_offset_mm '+q.centerOffset_mm)+' fraction '+q.fraction+' rays '+q.count)]:[]),
    ...(isXeVL(p.angle)?['# V-L polar bin centers, azimuth column '+p.angle.vlAzimuth+' deg, assumed axisymmetric']:[]),
    ...(isXeMesh(p.angle)?['# SPHEREMESH 1 x '+p.angle.values.length+' '+p.angle.lo+'..'+p.angle.hi+' deg '+p.angle.order+' '+p.angle.mode+' axis '+xePolarAxis(p)]:[]),
    p.flux===null?'# NORMALIZED 1 W - not measured lamp output':'# User supplied radiant flux (W)',
    'LT_RDF_VERSION: 2.0','DATANAME: LensGridXenon','LT_DATATYPE: radiant_power',
    'LT_RADIANT_FLUX: '+(p.flux??1).toExponential(12),'LT_FAR_FIELD_DATA: NO','LT_COLOR_INFO: wavelength',
    'LT_LENGTH_UNITS: micrometers','LT_DATA_ORIGIN: 0 0 0','LT_STARTOFDATA'].join('\r\n')+'\r\n'
}
export function* xeFile(p,csv=false){
  const next=xeSampler(p)
  yield csv?'x_mm,y_mm,z_mm,l,m,n,power_fraction,wavelength_nm,power_W,normalized'+(p.shape==='composite'?',source':'')+'\r\n':xeHeader(p)
  let lines=[]
  for(let i=0;i<p.count;i++){
    const r=next()
    const data=[...r.pos.map(v=>csv?v:v*1000),...r.direction,r.weight,r.nm].map(v=>v.toExponential(12))
    if(csv)data.push(((p.flux??1)*r.weight).toExponential(12),p.flux===null?'1':'0')
    if(csv&&r.source)data.push(r.source)
    lines.push(data.join(csv?',':' ')+'\r\n')
    if(lines.length===2048){yield lines.join('');lines=[]}
  }
  if(lines.length)yield lines.join('')
  if(!csv)yield 'LT_ENDOFDATA\r\n'
}
