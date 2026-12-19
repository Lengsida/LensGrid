import {gridProfile,inRegion} from './grid.mjs'

const ink='#455875',muted='#cdd8e8',blue='#235fea'
const ramp=['#211750','#303da1','#166cd5','#0ca5c9','#29c29e','#addd59','#ffe459','#ffa32e','#f35b2a','#b51e43']
const rgb=ramp.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)))
const palette=Array.from({length:256},(_,j)=>{
  const a=j/255*(ramp.length-1),i=Math.min(Math.floor(a),ramp.length-2)
  return rgb[i].map((v,k)=>Math.round(v+(rgb[i+1][k]-v)*(a-i)))
})
const colors=palette.map(c=>'rgb('+c.join(',')+')')
const rasters=new WeakMap(),meshes=new WeakMap()
export function gridNumber(x,n=5){
  if(x==null||!Number.isFinite(x))return '—'
  if(x===0)return '0'
  return Math.abs(x)>=1e5||Math.abs(x)<1e-3?x.toExponential(Math.max(1,n-2)):String(+x.toPrecision(n))
}
const fmt=gridNumber
function text(c,t,x,y,align='center',color=ink){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
}
function path(c,pts,color,width=1,fill=false){
  c.beginPath()
  for(const [x,y] of pts)c.lineTo(x,y)
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  c.lineWidth=width;c.strokeStyle=color;c.stroke()
}
function legend(c,g,x,y,h){
  const grad=c.createLinearGradient(x,y+h,x,y)
  ramp.forEach((color,i)=>grad.addColorStop(i/(ramp.length-1),color))
  c.fillStyle=g.peak?grad:ramp[0];c.fillRect(x,y,11,h)
  text(c,g.unit,x-3,y-16,'left')
  for(let i=0;i<=4;i++)text(c,fmt(g.peak*i/4,4),x+16,y+h-h*i/4,'left')
}
function raster(g){
  if(rasters.has(g))return rasters.get(g)
  const a=document.createElement('canvas')
  a.width=g.nx;a.height=g.ny
  const ctx=a.getContext('2d'),im=ctx.createImageData(g.nx,g.ny)
  for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++){
    const v=g.v[(g.ny-1-j)*g.nx+i],k=(j*g.nx+i)*4
    im.data.set(Number.isNaN(v)?[194,201,214]:palette[Math.round(v/(g.peak||1)*255)],k)
    im.data[k+3]=255
  }
  ctx.putImageData(im,0,0);rasters.set(g,a)
  return a
}
function heat(c,w,h,g,s){
  const {x0,y0,dx,dy,nx,ny}=g,{p}=s
  const width=nx*dx,height=ny*dy,xmin=x0-dx/2,ymin=y0-dy/2
  const left=w<450?47:66,right=w<450?80:124
  const z=Math.min((w-left-right)/width,(h-68)/height)
  const x=left+(w-left-right-width*z)/2,y=30+(h-68-height*z)/2,W=width*z,H=height*z
  const X=a=>x+(a-xmin)*z,Y=b=>y+H-(b-ymin)*z
  c.imageSmoothingEnabled=false;c.drawImage(raster(g),x,y,W,H)
  c.strokeStyle='#bbc8de';c.lineWidth=1;c.strokeRect(x-.5,y-.5,W+1,H+1)
  text(c,'Y (mm)',x,y-15)
  text(c,'X (mm)',x+W/2,y+H+30)
  const xt=W<80?1:W<270?2:4,yt=H<70?1:H<170?2:4
  for(let i=0;i<=xt;i++){
    const u=x+W*i/xt
    path(c,[[u,y+H],[u,y+H+4]],ink)
    if(W>=44||!i)text(c,fmt(xmin+width*i/xt,4),u,y+H+14)
  }
  for(let j=0;j<=yt;j++){
    const v=y+H-H*j/yt
    path(c,[[x-4,v],[x,v]],ink)
    if(H>=23||!j)text(c,fmt(ymin+height*j/yt,4),x-8,v,'right')
  }
  legend(c,g,Math.min(x+W+(w<450?12:34),w-66),Math.max(30,h*.17),h*.66)
  c.save();c.beginPath();c.rect(x,y,W,H);c.clip()
  if(!p.full){
    c.beginPath()
    if(p.circle)c.arc(X(p.x),Y(p.y),p.a*z,0,Math.PI*2)
    else c.rect(X(p.x-p.a),Y(p.y+p.b),2*p.a*z,2*p.b*z)
    c.lineWidth=3.2;c.strokeStyle='#0b22449e';c.stroke()
    c.lineWidth=1.8;c.setLineDash([6,4]);c.strokeStyle='white';c.stroke();c.setLineDash([])
  }
  const u=X(p.x),v=Y(p.y)
  for(const [color,size] of [['#10254b',3.5],['#fff',1.5]]){
    path(c,[[u-8,v],[u+8,v]],color,size);path(c,[[u,v-8],[u,v+8]],color,size)
  }
  if(s.cx!=null){
    c.beginPath();c.arc(X(s.cx),Y(s.cy),4,0,Math.PI*2)
    c.strokeStyle='white';c.lineWidth=2;c.stroke();c.fillStyle='#10254b';c.fill()
  }
  c.restore()
  return {hint:'十字为区域中心，圆点为光斑质心',hit:(u,v)=>{
    const i=Math.floor((u-x)/W*nx),j=ny-1-Math.floor((v-y)/H*ny)
    if(i<0||i>=nx||j<0||j>=ny)return
    const a=x0+i*dx,b=y0+j*dy,e=g.v[j*nx+i]
    return {x:a,y:b,label:'('+fmt(a)+', '+fmt(b)+') mm   ·   '+(Number.isNaN(e)?'缺失':fmt(e,7)+' '+g.unit)+'   ·   '+(inRegion(p,a,b)?'区内':'区外')}
  }}
}
// Keep all samples for statistics. Aggregate large grids only for the 3D preview.
function mesh(g){
  if(meshes.has(g))return meshes.get(g)
  const sx=Math.ceil(g.nx/100),sy=Math.ceil(g.ny/100),rows=[]
  for(let j=0;j<g.ny;j+=sy){
    const row=[]
    for(let i=0;i<g.nx;i+=sx){
      let sum=0,n=0
      const mx=Math.min(i+sx,g.nx),my=Math.min(j+sy,g.ny)
      for(let b=j;b<my;b++)for(let a=i;a<mx;a++){sum+=g.v[b*g.nx+a];n++}
      row.push({x:((i+mx)-g.nx)*g.dx/2,y:((j+my)-g.ny)*g.dy/2,z:sum/n/(g.peak||1)})
    }
    rows.push(row)
  }
  const data={rows,sx,sy}
  meshes.set(g,data);return data
}
function surface(c,w,h,g,angle){
  const {rows,sx,sy}=mesh(g),A=Math.cos(angle),B=Math.sin(angle),a=g.nx*g.dx/2,b=g.ny*g.dy/2
  const rw=a*Math.abs(A)+b*Math.abs(B),rh=a*Math.abs(B)+b*Math.abs(A)
  const z=Math.min((w-165)/(2*rw),(h*.53-32)/(2*rh*.47)),lift=h*.33
  const cx=(w-63)/2,cy=h*.54+lift/2
  const q=(x,y,e=0)=>[cx+(x*A-y*B)*z,cy-(x*B+y*A)*z*.47-e*lift]
  const loX=g.x0-g.dx/2,loY=g.y0-g.dy/2
  for(let i=0;i<=8;i++){
    path(c,[q(-a+i*a/4,-b),q(-a+i*a/4,b)],muted)
    path(c,[q(-a,-b+i*b/4),q(a,-b+i*b/4)],muted)
  }
  const faces=[]
  for(let j=1;j<rows.length;j++)for(let i=1;i<rows[j].length;i++){
    const pts=[rows[j-1][i-1],rows[j-1][i],rows[j][i],rows[j][i-1]]
    if(pts.some(p=>!Number.isFinite(p.z)))continue
    faces.push({pts,d:pts[0].x*B+pts[0].y*A})
  }
  faces.sort((p,r)=>r.d-p.d)
  for(const {pts} of faces){
    const color=colors[Math.round(pts.reduce((s,p)=>s+p.z,0)*255/4)]
    path(c,pts.map(p=>q(p.x,p.y,p.z)),'#122e5733',.6,color)
  }
  if(!faces.length)for(const row of rows)for(const p of row)if(Number.isFinite(p.z)){
    path(c,[q(p.x,p.y),q(p.x,p.y,p.z)],colors[Math.round(p.z*255)],3)
  }
  const y=A>=0?-b:b,x=B>=0?-a:a
  for(const [pt,label] of [[q(0,y),'X'],[q(x,0),'Y']]){
    text(c,label+' (mm)',pt[0],pt[1]+16* (Math.abs(pt[0]-cx)>w*.23?-1:1),'center','#152b4c')
  }
  text(c,'X  '+fmt(loX,4)+' … '+fmt(loX+a*2,4)+' mm      Y  '+fmt(loY,4)+' … '+fmt(loY+b*2,4)+' mm',cx,14)
  legend(c,g,w-69,h*.17,h*.65)
  return {hint:'全网格 · 左右拖动旋转'+(sx>1||sy>1?' · 预览按 '+sx+'×'+sy+' 格取均值':'')+(g.missing?' · 缺失处留空':'')}
}
function profile(c,w,h,g,s,mode){
  const l=gridProfile(g,s.p,mode),points=l.out
  if(!points.length||!points.some(q=>q.n)){
    text(c,'该截面无有效数据，请调整评价区域',w/2,h/2);return {hint:'无有效截面'}
  }
  const x=66,y=36,W=w-x-34,H=h-y-43
  const max=points.reduce((m,p)=>Math.max(p.e||0,m),0)||1,lo=points[0].u,hi=points.at(-1).u
  const X=u=>x+W*(hi===lo ? .5 : (u-lo)/(hi-lo)),Y=e=>y+H-H*e/max
  text(c,g.unit,x,y-18)
  text(c,l.axis+' (mm)',x+W/2,h-9)
  const nx=w<450?3:6
  for(let i=0;i<=nx;i++){
    const u=lo+(hi-lo)*i/nx
    if(hi===lo&&i)break
    path(c,[[X(u),y],[X(u),y+H]],'#e0e7f1');text(c,fmt(u,4),X(u),y+H+16)
  }
  for(let i=0;i<=4;i++){
    const e=max*i/4
    path(c,[[x,Y(e)],[x+W,Y(e)]],muted);text(c,fmt(e,4),x-9,Y(e),'right')
  }
  let part=[]
  function flush(){
    if(!part.length)return
    path(c,part,blue,2.2)
    if(part.length<70)for(const [u,v] of part){c.beginPath();c.arc(u,v,3,0,2*Math.PI);c.fillStyle=blue;c.fill()}
    part=[]
  }
  for(const {u,e} of points)if(e==null)flush();else part.push([X(u),Y(e)])
  flush()
  return {hint:mode==='radial'?'以评价中心分环 · 环宽 '+fmt(l.width)+' mm · 显示环均值':(mode==='horizontal'?'Y':'X')+' = '+fmt(l.line)+' mm · 取最近格心',hit:(u,v)=>{
    if(u<x||u>x+W||v<y||v>y+H)return
    const at=lo+(hi-lo)*(u-x)/W
    let a=0,b=points.length-1
    while(a<b){const j=(a+b)>>1;if(points[j].u<at)a=j+1;else b=j}
    const p=a>0&&at-points[a-1].u<points[a].u-at?points[a-1]:points[a]
    return {label:l.axis+' = '+fmt(p.u)+' mm   ·   '+(p.n?fmt(p.e,7)+' '+g.unit+'   ·   '+p.n+' 格':'无有效值')}
  }}
}
export function plotGrid(canvas,g,s,mode,angle){
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1)
  canvas.width=w*dpr;canvas.height=h*dpr
  const c=canvas.getContext('2d')
  c.scale(dpr,dpr);c.fillStyle='#f9fbfe';c.fillRect(0,0,w,h)
  c.font=(w<450?10.5:12)+'px Arial, sans-serif'
  if(w<235||h<120)return {hint:'请扩大绘图区'}
  if(mode==='heat')return heat(c,w,h,g,s)
  if(mode==='surface')return surface(c,w,h,g,angle)
  return profile(c,w,h,g,s,mode)
}
