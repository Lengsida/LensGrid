import {mirrorSag,miFmt} from './mirror.mjs'
import {arcOffset,arcColors} from './arc.mjs'

const blue='#245dd3',teal='#007f7a',amber='#d6750b',ink='#284366',gray='#647a96'
const fmt=x=>miFmt(x,6)
export function drawMirror(canvas,m,lamp,view,angle,trace){
  const W=canvas.clientWidth,H=canvas.clientHeight
  if(!W||!H)return
  const d=Math.min(3,window.devicePixelRatio||1),ctx=canvas.getContext('2d')
  canvas.width=Math.round(W*d);canvas.height=Math.round(H*d)
  ctx.scale(d,d)
  ctx.lineJoin=ctx.lineCap='round'
  const small=W<520||H<220,fs=small?11:13,mid=H/2,margin=small?13:23
  function path(pts,stroke,width=1,fill,dash=[]){
    ctx.beginPath();ctx.moveTo(...pts[0])
    for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i])
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();ctx.setLineDash([])}
  }
  function dot(x,y,r,color,border,width=1){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
    if(color){ctx.fillStyle=color;ctx.fill()}
    if(border){ctx.strokeStyle=border;ctx.lineWidth=width;ctx.stroke()}
  }
  function text(x,y,s,color=ink,align='center',size=fs,bold=false){
    ctx.fillStyle=color;ctx.font=(bold?'600 ':'400 ')+size+'px Arial,"Microsoft YaHei",sans-serif'
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y)
  }
  function legend(items){
    let x=margin
    for(const [s,color] of items){
      dot(x+4,margin,4,color)
      text(x+15,margin,s,ink,'left',fs)
      x+=ctx.measureText(s).width+(small?26:39)
    }
  }
  function dimension(x1,x2,y,s){
    const x=(x1+x2)/2
    path([[x1,y],[x2,y]],'#95a9c5')
    for(const [u,t] of [[x1,1],[x2,-1]]){
      path([[u,y-5],[u,y+5]],gray)
      if(x2-x1>20)path([[u,y],[u+t*7,y-3],[u+t*7,y+3]],null,1,gray)
    }
    text(x,y-13,s,ink,'center',fs,true)
  }
  function axis(x1,x2){
    path([[x1,mid],[x2,mid]],'#8499b6',1,null,[9,5,2,5])
    path([[x2,mid],[x2-8,mid-4],[x2-8,mid+4]],null,1,gray)
  }
  if(view==='align'){
    const a=lamp.arc,d=arcOffset(a),s=Math.max(.0001,Math.min(W*.68/a.outerH,(H-100)/(2*a.outerR)))
    const x=(W-s*a.outerH)/2,b=x+s*a.outerH,t=mid-s*a.outerR
    legend([['非核心区',blue],['核心区',teal],['阴极斑',amber]])
    for(const [k,col,bg] of [['outer',blue,'#deebff'],['core',teal,'#acebe6']]){
      const r=a[k+'R']*s,h=a[k+'H']*s
      path([[x,mid-r],[x+h,mid-r],[x+h,mid+r],[x,mid+r]],col,1.6,bg)
    }
    dot(x+s*d,mid,s*a.spotR,'#ffcf71',amber,1.7)
    axis(margin,W-margin)
    path([[x,t-14],[x,H-margin]],blue,1.5,null,[5,4])
    dot(x,mid,5,blue,'#fff',2);dot(x+s*d,mid,2.5,amber)
    text(x-10,mid-13,'F₁',blue,'right',fs+3,true)
    text(x,Math.max(margin+20,t-26),'左端面',blue,'center',fs,true)
    text(W-margin,mid-17,m.axis,gray,'right')
    dimension(x,b,H-16,'大圆柱长度  '+fmt(a.outerH)+' mm')
    return
  }
  if(view==='spot'){
    legend([['非核心区',blue],['核心区',teal],['阴极斑',amber]])
    const pts=trace.points
    if(!pts.length){text(W/2,mid,'焦面上没有反射能量',gray);return}
    const extent=Math.max(.00001,pts.at(-1).r),s=Math.max(1,Math.min(W/2-40,mid-41))/extent
    const x=W/2,R=s*extent
    for(const k of [.25,.5,.75,1])dot(x,mid,R*k,'','#d6e1f0')
    path([[x-R-6,mid],[x+R+6,mid]],'#869bbb')
    path([[x,mid-R-6],[x,mid+R+6]],'#869bbb')
    ctx.globalAlpha=.44
    for(const p of pts){
      ctx.fillStyle=arcColors[p.source];ctx.fillRect(x+p.x*s-1,mid-p.y*s-1,2,2)
    }
    ctx.globalAlpha=1
    ctx.setLineDash([4,3]);dot(x,mid,trace.r80*s,null,ink,1.4);ctx.setLineDash([])
    text(x,H-16,'虚线 R80 = '+fmt(trace.r80)+' mm   ·   外圈 '+fmt(extent)+' mm')
    return
  }
  if(view==='solid'){
    const {yaw,tilt}=angle
    const sin=Math.sin(yaw),cos=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt)
    const z0=(m.start+m.end-m.thickness)/2,ext=(m.depth+m.thickness)/2
    const s=Math.max(.00001,Math.min((W-60)/(2*(m.ro*Math.abs(cos)+ext*Math.abs(sin))||1),(H-63)/(2*(m.ro+Math.abs(st)*ext))))
    const project=(r,phi,z)=>{
      const x=r*Math.cos(phi),y=r*Math.sin(phi),h=(z-z0)*cos-x*sin
      return [W/2+(x*cos+(z-z0)*sin)*s,mid-(y*ct-h*st)*s,y*st+h*ct]
    }
    const facets=[]
    function band(r1,z1,r2,z2,wall=false,rear=false){
      for(let i=0;i<112;i++){
        const t=i*Math.PI/56,t1=(i+1)*Math.PI/56,phi=(t+t1)/2
        // Discard faces looking away from the camera before depth sorting.
        const radial=-sin*ct*Math.cos(phi)+st*Math.sin(phi)
        const front=(r2-r1)*cos*ct-(z2-z1)*radial
        if((wall?(r1===m.ro?radial:-radial):rear?-front:front)<=0)continue
        const q=[project(r1,t,z1),project(r1,t1,z1),project(r2,t1,z2),project(r2,t,z2)]
        const light=(Math.cos(t+2.2)+1)/2
        const l=wall?40+light*22:rear?51+light*18:68+light*23-8*r1/m.ro
        const fill='hsl('+(wall?219:214)+','+(wall?51:73)+'%,'+l+'%)'
        facets.push({p:q.map(([x,y])=>[x,y]),z:q.reduce((total,p)=>total+p[2],0),fill,grid:i%8===0})
      }
    }
    for(let j=0;j<28;j++){
      const lo=m.ri+(m.ro-m.ri)*j/28,hi=m.ri+(m.ro-m.ri)*(j+1)/28
      for(const dz of [0,-m.thickness])band(lo,mirrorSag(m,lo)+dz,hi,mirrorSag(m,hi)+dz,false,!!dz)
    }
    for(const [r,z] of [[m.ro,m.end],[m.ri,m.start]])if(r)band(r,z,r,z-m.thickness,true)
    for(const q of facets.sort((a,b)=>a.z-b.z)){
      path(q.p,q.fill,1,q.fill)
      if(q.grid)path([q.p[0],q.p[3]],'#12459655',.85)
    }
    legend([['镜口 Ø'+fmt(m.diameter),blue],['顶孔 Ø'+fmt(m.hole),ink]])
    text(W/2,H-16,'拖动旋转   ·   双击复位',gray)
    return
  }
  const L=small?29:55,B=small?38:70
  const s=Math.max(.000001,Math.min((W-L-B)/(m.far+m.thickness),(H-100)/m.diameter))
  const x0=L+(W-L-B-(m.far+m.thickness)*s)/2+m.thickness*s
  const f=x0+m.near*s,g=x0+m.far*s,D=m.ro*s
  const X=r=>x0+mirrorSag(m,r)*s
  const p=[f,mid],q=[g,mid]
  legend([['入射',amber],['反射',teal],['镜体',blue]])
  if(W>430)text(W-margin,margin,'光轴  '+m.axis+'   →',gray,'right')
  axis(Math.max(6,x0-m.thickness*s-25),Math.min(W-9,g+B-9))
  for(const t of [-1,1]){
    const curve=Array.from({length:81},(_,i)=>{
      const r=m.ri+(m.ro-m.ri)*i/80
      return [X(r),mid+t*r*s]
    })
    path([p,...curve],null,1,'#f7aa281a')
    path([q,...curve],null,1,'#12b8ae12')
    for(let i=0;i<=6;i++){
      const r=m.ri+(m.ro-m.ri)*i/6
      if(!r)continue
      const hit=[X(r),mid+t*r*s]
      path([p,hit],amber,1.25)
      path([hit,q],i===6||i===0?'#008b86':'#27a3a585',i===6||i===0?1.3:1)
    }
    path([...curve,...curve.map(([x,y])=>[x-m.thickness*s,y]).reverse()],blue,1.2,'#82adf5')
    path(curve,blue,2.3)
  }
  if(!small&&D>26){
    const x=x0-m.thickness*s-23
    path([[x,mid-D],[x,mid+D]],gray)
    for(const y of [mid-D,mid+D])path([[x-4,y],[X(m.ro)-4,y]],'#97aec8',1,null,[4,3])
    ctx.save();ctx.translate(x-13,mid);ctx.rotate(-Math.PI/2);text(0,0,'Ø '+fmt(m.diameter),gray);ctx.restore()
  }
  const ly=Math.max(margin+21,mid-D-25),labelX=Math.min(W-(small?66:112),Math.max(f+40,X(m.ro)+20))
  if(g-f>100){
    path([p,[labelX,ly+7]],'#bb7517',1.1,null,[4,3])
    text(labelX,ly,small?'F₁ 左端面':'F₁ · 氙灯左端面',amber,'left',fs,true)
  }else text(f-6,mid-15,'F₁',amber,'right',fs,true)
  dot(f,mid,6,'#f89917','#fff',2)
  dot(g,mid,5,teal,'#fff',2)
  text(g,mid-17,'F₂',teal,'center',fs+2,true)
  const y=Math.min(H-16,mid+Math.max(54,D+42))
  for(const x of [f,g])path([[x,mid+9],[x,y]],'#9ab0cd',1,null,[4,5])
  dimension(f,g,y,'焦点间距   '+fmt(m.spacing)+' mm')
}
