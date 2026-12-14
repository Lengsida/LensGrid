// Zhu et al., Acta Optica Sinica 36, 0422003 (2016), Fig. 2 & sections 2.1–2.3.
// Each cylinder starts at the cathode. The published weights are powers, not densities.
export const arcDefaults=Object.freeze({
  gap:10,spotR:.25,coreR:1,coreH:3.5,outerR:1.25,outerH:6,spotP:1,coreP:11.5,outerP:5
})
export const arcIsPaper=a=>Object.keys(arcDefaults).every(k=>a[k]===arcDefaults[k])
export const arcOffset=a=>a.gap*7/100
export const arcLabels={spot:'阴极斑',core:'核心区',outer:'非核心区'}
export const arcColors={spot:'#ba5706',core:'#007f7a',outer:'#2563cf'}
export function arcErrors(a){
  const e={}
  if(!a||typeof a!=='object'||Array.isArray(a))return {arc:'缺少双柱一球参数'}
  const names={gap:'极间距',spotR:'阴极斑半径',coreR:'小圆柱半径',coreH:'小圆柱高度',outerR:'大圆柱半径',outerH:'大圆柱高度'}
  for(const [k,name] of Object.entries(names)){
    if(!Number.isFinite(a[k])||a[k]<.001||a[k]>1000)e[k]=name+'应在 0.001 至 1000 mm 之间'
  }
  for(const [id,name] of Object.entries(arcLabels)){
    const v=a[id+'P']
    if(!Number.isFinite(v)||v<0||v>1e9||(v>0&&v<1e-9))e[id+'P']=name+'功率比应为 0 或 10⁻⁹ 至 10⁹ 的数值'
  }
  if(Object.keys(e).length)return e
  if(a.spotP+a.coreP+a.outerP===0)e.spotP='至少保留一个正功率比'
  if(a.coreR>=a.outerR)e.outerR='大圆柱半径须大于小圆柱半径'
  if(a.coreH>=a.outerH)e.outerH='大圆柱高度须大于小圆柱高度'
  if(a.outerH>a.gap)e.gap='极间距不能小于大圆柱高度'
  const d=arcOffset(a)
  if(a.spotR>a.coreR||a.spotR>d||d+a.spotR>a.coreH+1e-12)e.spotR='阴极斑球须完全落在小圆柱内，请核对半径、极间距和高度'
  return e
}
export function arcParts(a){
  const sum=a.spotP+a.coreP+a.outerP
  return Object.keys(arcLabels).map(id=>{
    const r=a[id+'R'],h=a[id+'H']??0
    return {id,shape:h?'cylinder':'sphere',radius_mm:r,height_mm:h||null,
      centerOffset_mm:h?h/2:arcOffset(a),area_mm2:h?2*Math.PI*r*(r+h):4*Math.PI*r*r,
      fraction:a[id+'P']/sum}
  })
}
// Round quotas with a guaranteed ray for each live emitter. Use weights for the
// exact fractional flux, even when the requested count is small or indivisible.
export function arcPlan(p){
  if(!Number.isInteger(p.count)||p.count<1||p.count>500000||Object.keys(arcErrors(p.arc)).length)throw Error('组合光源参数无效')
  const parts=arcParts(p.arc)
  let n=0
  for(const q of parts){
    q.count=q.fraction?Math.max(1,Math.floor(q.fraction*p.count)):0
    n+=q.count
  }
  while(n!==p.count){
    const step=Math.sign(p.count-n)
    let best,deficit=-Infinity
    for(const q of parts){
      const d=step*(q.fraction*p.count-q.count)
      if(q.fraction&&q.count+step>0&&d>deficit){best=q;deficit=d}
    }
    if(!best)throw Error('光线数量小于发光子光源数')
    best.count+=step;n+=step
  }
  return parts
}
export function arcPicker(p){
  const parts=arcPlan(p).filter(q=>q.count)
  for(const q of parts){q.used=0;q.weight=q.fraction/q.count}
  return ()=>{
    // Interleave at the midpoint of each stratum for a representative preview.
    let next=null,t=Infinity
    for(const q of parts){
      const v=(q.used+.5)/q.count
      if(v<t){next=q;t=v}
    }
    next.used++
    return next
  }
}
// Match the quantile of the axial component of the ray to that of the surface
// normal under uniform area. This preserves the input global angular distribution.
// If a strongly one-sided file would point into a surface, use its opposite point.
export function arcStart(part,u,az,mu,rand){
  const {radius_mm:r,height_mm:h,centerOffset_mm:d}=part
  const x=Math.cos(az),y=Math.sin(az)
  if(!h){
    const z=2*u-1,s=Math.sqrt(Math.max(0,1-z*z))
    const sign=z*mu+s*Math.sqrt(1-mu*mu)<0?-1:1
    return [sign*r*s*x,sign*r*s*y,d+sign*r*z]
  }
  const cap=r/(2*(h+r))
  if(u<cap||u>=1-cap){
    const a=2*Math.PI*rand(),b=r*Math.sqrt(rand())
    return [b*Math.cos(a),b*Math.sin(a),mu<0?0:h]
  }
  return [r*x,r*y,h*rand()]
}
