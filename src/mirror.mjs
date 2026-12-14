// Prolate ellipsoid, near vertex at s=0, mechanical axis from F1 to F2.
// Lengths are mm. The attached arc's two flat bases share the F1 plane.
import {xeJSON,readXeJSON,xeSampler,xeErrors} from './xenon.mjs'
import {arcOffset} from './arc.mjs'
export const mirrorDefaults=Object.freeze({mode:'foci',near:20,far:680,diameter:150,hole:45,thickness:3,rho:86})
export const miFmt=(v,n=8)=>String(+v.toPrecision(n))
export function mirrorFrame(axis){
  const s=axis[0]==='+'?1:-1
  if(axis[1]==='X')return [[0,0,-s],[0,1,0],[s,0,0]]
  if(axis[1]==='Y')return [[1,0,0],[0,0,-s],[0,s,0]]
  return [[s,0,0],[0,1,0],[0,0,s]]
}
export function mirrorPoint(m,x,y,z){
  return m.f1.map((v,i)=>v+x*m.u[i]+y*m.v[i]+z*m.w[i])
}
export const mirrorSag=(m,r)=>r*r/(m.R+Math.sqrt(Math.max(0,m.R*m.R-m.g*r*r)))
export function mirrorInputs(p){
  const keys=['mode','diameter','hole','thickness','rho',...(p.mode==='foci'?['near','far']:['R','K'])]
  return Object.fromEntries(keys.map(k=>[k,p[k]]))
}
// Keep the two parameter pairs synchronized even while an unrelated input
// (e.g. aperture) is invalid. Only the last edited pair is authoritative.
export function mirrorSurface(p){
  if(p.mode==='conic'){
    if(!(p.R>0&&p.K>-1&&p.K<0))return {}
  }else if(!(p.near>0&&p.far>p.near))return {}
  let {near,far}=p
  if(p.mode==='conic'){
    const ecc=Math.sqrt(-p.K)
    near=p.R/(1+ecc)
    far=p.R*(1+ecc)/(1+p.K)
  }
  const a=(near+far)/2,c=(far-near)/2,b=Math.sqrt(near*far),e=c/a
  const R=p.mode==='conic'?p.R:(near*far)/a,K=p.mode==='conic'?p.K:-e*e
  const g=p.mode==='conic'?1+K:near*far/(a*a)
  return {near,far,a,b,c,e,R,K,g}
}
export function editMirrorValue(p,key,value){
  const mode=key==='near'||key==='far'?'foci':key==='R'||key==='K'?'conic':p.mode
  if(mode===p.mode)return {...p,[key]:value}
  return mirrorInputs({...p,...mirrorSurface(p),mode,[key]:value})
}
export function adjustMirrorFocus(p,key,delta){
  const value=p.mode==='foci'?p[key]:mirrorSurface(p)[key]
  if(!Number.isFinite(value))return p
  const next=Number((value+delta).toPrecision(14))
  return editMirrorValue(p,key,next)
}
export function solveMirror(p,lamp){
  const errs={}
  const valid=(k,name,lo,hi)=>{
    const x=p[k]
    if(!Number.isFinite(x)||x<lo||x>hi)errs[k]=name+'应在 '+lo+' 至 '+hi+' 之间'
  }
  valid('diameter','镜口直径',.01,1e5)
  valid('hole','顶孔直径',0,1e5)
  valid('thickness','镜体轴向厚度',.001,1e4)
  valid('rho','反射率 (%)',0,100)
  if(p.hole>=p.diameter)errs.hole='顶孔直径必须小于镜口直径'
  if(p.hole>0&&p.hole<.001)errs.hole='顶孔直径请设为 0 或至少 0.001 mm'
  if(p.mode==='foci'){
    valid('near','近焦距 f₁',.01,1e6)
    valid('far','远焦距 f₂',.01,1e6)
    if(p.near>=p.far)errs.far='远焦距 f₂ 必须大于近焦距 f₁'
  }else if(p.mode==='conic'){
    valid('R','顶点曲率半径 R',.01,1e6)
    if(!Number.isFinite(p.K)||p.K<=-1||p.K>=0)errs.K='长旋转椭球要求 −1 < K < 0'
  }else errs.mode='未知的椭球参数类型'
  if(lamp?.shape!=='composite')errs.lamp='请选择双柱一球组合氙灯'
  else if(Object.keys(xeErrors(lamp)).length)errs.lamp='请先修正氙灯建模中的无效参数'
  if(Object.keys(errs).length)return {errs}
  const {near,far,a,b,c,e,R,K,g}=mirrorSurface(p)
  const ri=p.hole/2,ro=p.diameter/2
  if(near<.01-1e-12||far>1e6+1e-8||!Number.isFinite(far)||!(K<0&&K>-1))errs.R='请调整面型，使焦距在 0.01 至 1000000 mm 内'
  if(ro>=b)errs.diameter='本模型取近顶点一侧，镜口直径须小于 2b ≈ '+miFmt(2*b)+' mm'
  if(ro-ri<.001)errs.hole='环带的径向宽度须至少为 0.001 mm'
  if(Object.keys(errs).length)return {errs}
  const [u,v,w]=mirrorFrame(lamp.axis),f1=[lamp.x,lamp.y,lamp.z]
  const m={...mirrorInputs(p),near,far,a,b,c,e,R,K,g,ri,ro,u,v,w,f1,axis:lamp.axis,spacing:far-near}
  const at=z=>mirrorPoint(m,0,0,z)
  const start=mirrorSag(m,ri),end=mirrorSag(m,ro)
  const alpha=Math.atan2(ri,near-start),beta=Math.atan2(ro,near-end)
  Object.assign(m,{start,end,depth:end-start,vertex:at(-near),f2:at(m.spacing),center:at(c),
    left:at(0),spot:at(arcOffset(lamp.arc)),outerEnd:at(lamp.arc.outerH),coreEnd:at(lamp.arc.coreH),
    alpha:alpha*180/Math.PI,beta:beta*180/Math.PI,omega:2*Math.PI*(Math.cos(alpha)-Math.cos(beta)),
    outputAngle:Math.atan2(ro,far-end)*180/Math.PI,mag:far/near})
  const A=lamp.arc
  if(A.outerR>=ro||mirrorSag(m,A.outerR)>=near)errs.diameter='组合氙灯与镜面干涉或超出镜口，请检查半径与近焦距'
  if(A.outerH>=m.spacing)errs.far='第二焦点落在发光区内，请增大两焦点间距'
  if(Object.keys(errs).length)return {errs}
  return {m,errs}
}
export function mirrorJSON(p,lamp){
  const {m,errs}=solveMirror(p,lamp)
  if(!m)throw Error(Object.values(errs)[0])
  return JSON.stringify({schema:'LensGrid/Mirror/1',inputs:mirrorInputs(p),xenon:JSON.parse(xeJSON(lamp)),
    geometry:{units:'mm',axis:m.axis,datum:'F1 = common left base center of both cylinders',F1:m.f1,F2:m.f2,
      cylinderLeftCenter:m.left,cathodeSpotCenter:m.spot,vertex:m.vertex,center:m.center,
      semiMajor:m.a,semiMinor:m.b,eccentricity:m.e,near:m.near,far:m.far,vertexRadius:m.R,conic:m.K,
      innerSag:m.start,outerSag:m.end,axialDepth:m.depth,acceptanceFromCathode_deg:[m.alpha,m.beta],
      solidAngle_sr:m.omega,paraxialMagnificationAbs:m.mag,reflectancePercent:m.rho,
      rearSurface:'front surface translated by -thickness along axis'}},null,2)
}
export function readMirrorJSON(text){
  const obj=JSON.parse(text)
  if(obj?.schema!=='LensGrid/Mirror/1'||!obj.inputs||!obj.xenon)throw Error('请选择包含镜面和氙灯的组合 JSON')
  const lamp=readXeJSON(JSON.stringify(obj.xenon)),p=mirrorInputs(obj.inputs)
  const {m,errs}=solveMirror(p,lamp)
  if(!m)throw Error(Object.values(errs)[0])
  return {p,lamp}
}
export function mirrorProfile(m,n=256){
  const rows=['radius_mm,sag_mm,back_sag_mm,x_mm,y_mm,z_mm,normal_x,normal_y,normal_z']
  for(let i=0;i<=n;i++){
    const r=m.ri+(m.ro-m.ri)*i/n,z=mirrorSag(m,r),v=m.R-m.g*z,h=Math.hypot(r,v)
    const norm=m.w.map((d,j)=>(v*d-r*m.u[j])/h)
    rows.push([r,z,z-m.thickness,...mirrorPoint(m,r,0,z-m.near),...norm].map(x=>miFmt(x,14)).join(','))
  }
  return rows.join('\r\n')+'\r\n'
}
// Local coordinates centered at F1. Pick the forward intersection from inside
// the ellipsoid, reject the far branch and both apertures, reflect once.
export function mirrorBounce(m,[x,y,z],[l,k,n]){
  const s=z+m.near
  const A=l*l+k*k+m.g*n*n,B=x*l+y*k+(m.g*s-m.R)*n,C=x*x+y*y+s*(m.g*s-2*m.R)
  const disc=B*B-A*C
  if(C>=0||disc<0||A<=0)return null
  const root=Math.sqrt(disc),t=B>0?-C/(B+root):(root-B)/A
  const X=x+t*l,Y=y+t*k,Z=s+t*n,r=Math.hypot(X,Y)
  if(Z>m.a||r<m.ri-1e-9||r>m.ro+1e-9)return null
  const v=m.g*Z-m.R,h=2*(l*X+k*Y+n*v)/(X*X+Y*Y+v*v)
  const L=l-X*h,M=k-Y*h,N=n-v*h,dt=(m.far-Z)/N
  const xy=dt>0&&Number.isFinite(dt)?[X+L*dt,Y+M*dt]:null
  return {hit:[X,Y,Z-m.near],out:[L,M,N],xy}
}
export function mirrorTrace(m,lamp){
  const count=Math.min(20000,lamp.count),sample=xeSampler({...lamp,count})
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  let intercepted=0,atPlane=0,hitCount=0
  const points=[]
  for(let i=0;i<count;i++){
    const {local,direction,weight,source}=sample()
    const q=mirrorBounce(m,local,[dot(m.u,direction),dot(m.v,direction),dot(m.w,direction)])
    if(!q)continue
    intercepted+=weight;hitCount++
    if(!q.xy||m.rho===0)continue
    const [x,y]=q.xy
    points.push({x,y,r:Math.hypot(x,y),weight,source})
    atPlane+=weight
  }
  points.sort((a,b)=>a.r-b.r)
  let sum=0,r80=null
  for(const q of points){sum+=q.weight;if(sum>=.8*atPlane){r80=q.r;break}}
  return {points,hitCount,count,intercepted,planeFraction:atPlane*m.rho/100,r80}
}
