import {xeAnglePoints} from './apod.mjs'
import {arcParts,arcOffset,arcLabels,arcColors} from './arc.mjs'
import {xeLength,xeSampler,xePolarAxis} from './xenon.mjs'
const blue='#2563eb',ink='#465e80'
const label=(x,y,value,anchor='middle',color=ink)=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+color+'" font-size="13">'+value+'</text>'
const line=(x,y,a,b,color='#b6c7dd',dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="'+color+'" stroke-dasharray="'+dash+'"/>'
const ellipse=(x,y,a,b,attr)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" '+attr+'/>'
const fmt=x=>+x.toPrecision(5)
function arcSVG(p,w,h,samples){
  const a=p.arc,parts=arcParts(a),dual=w>=650&&h>=226
  const split=dual?w*.675:w,ex=(w+split)/2,short=h<266
  const cy=(h-22)/2,scale=Math.max(.01,Math.min((split-108)/a.outerH,Math.max(22,h-(short?107:158))/(2*a.outerR),dual?(w-split-56)/(2*a.outerR):Infinity))
  const L=scale*a.outerH,R=scale*a.outerR,left=(split-L)/2,right=left+L,sx=left+scale*arcOffset(a)
  const color=arcColors
  let out='<defs>'
  for(const [id,c] of Object.entries(color)){
    out+='<linearGradient id="arc-'+id+'" x2="0" y2="1"><stop stop-color="'+c+'" stop-opacity=".26"/><stop offset=".5" stop-color="#fff" stop-opacity=".65"/><stop offset="1" stop-color="'+c+'" stop-opacity=".26"/></linearGradient>'
  }
  out+='<radialGradient id="arc-hot" cx="40%" cy="38%" r="65%"><stop stop-color="#fffbdc"/><stop offset="1" stop-color="#ffb746"/></radialGradient></defs>'
  if(dual){
    out+=line(split,18,split,h-54,'#c6d6eb','3 4')+label(ex,short?18:26,'端视图')
    out+=label(ex,h-48,'Ø '+fmt(a.outerR*2)+' mm')
  }
  if(!short)out+=label(split/2,26,'轴向视图 · 阴极 → 阳极  '+p.axis)
  for(const part of [...parts].reverse()){
    const r=part.radius_mm*scale,c=color[part.id]
    const attr='fill="url(#arc-'+(part.id==='spot'?'hot':part.id)+')" stroke="'+c+'" stroke-width="1.6"'
    if(part.height_mm)out+='<rect x="'+left+'" y="'+(cy-r)+'" width="'+part.height_mm*scale+'" height="'+2*r+'" '+attr+'/>'
    else out+=ellipse(sx,cy,r,r,attr)
    if(dual)out+=ellipse(ex,cy,r,r,attr)
  }
  out+=line(left-20,cy,right+25,cy,'#6985ac','7 5')
  out+='<path d="M'+(right+26)+' '+cy+'l-7 -4v8Z" fill="#6985ac"/>'
  out+=label(left-9,cy-9,'阴极','end')+label(right+8,cy-9,p.axis,'start')
  if(dual)out+=line(ex-R-16,cy,ex+R+16,cy,'#6985ac','7 5')+line(ex,cy-R-10,ex,cy+R+10,'#6985ac','7 5')
  if(samples){
    const next=xeSampler(p),dots={spot:'',core:'',outer:''}
    for(let i=0;i<Math.min(480,p.count);i++){
      const {local:[x,y,z],source}=next()
      const dot=(x,y)=>'M'+x.toFixed(2)+' '+y.toFixed(2)+'h.01'
      dots[source]+=dot(left+z*scale,cy-y*scale)
      if(dual)dots[source]+=dot(ex+x*scale,cy-y*scale)
    }
    for(const [id,path] of Object.entries(dots))if(path)out+='<path d="'+path+'" fill="none" stroke="'+color[id]+'" stroke-linecap="round" stroke-opacity=".54" stroke-width="'+(short?1.8:2.6)+'"/>'
  }
  out+=ellipse(left,cy,3,3,'fill="#1e3654"')+ellipse(sx,cy,2,2,'fill="#a75200"')
  const dimension=(id,y,d,dy)=>{
    const end=left+d*scale,c=color[id]
    return line(left,y,end,y,c)+line(left,y-4,left,y+4,c)+line(end,y-4,end,y+4,c)+
      label(Math.max(71,(left+end)/2),y+dy,(id==='core'?'小圆柱 ':'大圆柱 ')+fmt(d)+' mm','middle',c)
  }
  out+=dimension('outer',cy-R-(short?9:16),a.outerH,-7)
  out+=dimension('core',cy+R+(short?9:16),a.coreH,17)
  const step=Math.min(178,(w-8)/3)
  for(const [i,q] of parts.entries()){
    const x=w/2+step*(i-1),c=color[q.id],perc=+(100*q.fraction).toFixed(w<460?1:2)+'%'
    const title=arcLabels[q.id]+' '+perc
    out+=label(x,h-13,title,'middle',c)
    if(step>128)out+=ellipse(x-title.length*4.7-11,h-17,4,4,'fill="'+c+'"')
  }
  return out
}
export function xeVolumeSVG(p,w,h,samples){
  if(p.shape==='composite')return arcSVG(p,w,h,samples)
  const L=xeLength(p),D=p.diameter,narrow=w<520,tiny=h<230
  const dual=!narrow&&h>=205
  const split=dual?w*.66:w,cx=split/2+9,cy=h/2+(tiny?0:4),ex=(w+split)/2
  const scale=Math.max(.001,Math.min((split-110)/L,Math.max(24,h-(tiny?83:145))/D,dual?(w-split-50)/D:Infinity))
  const a=scale*L/2,b=scale*D/2,left=cx-a,right=cx+a,top=cy-b,bottom=cy+b
  const cylinder=p.shape==='cylinder'
  let out='<defs><radialGradient id="plasma" cx="50%" cy="50%" r="53%"><stop stop-color="#ffffff"/><stop offset=".23" stop-color="#ebfdff"/><stop offset=".55" stop-color="#b8e7ff"/><stop offset=".8" stop-color="#87c3ff"/><stop offset=".94" stop-color="#689ffa"/><stop offset="1" stop-color="#c3e2ff"/></radialGradient>'+
    '<linearGradient id="column" x2="0" y2="1"><stop stop-color="#609efa"/><stop offset=".22" stop-color="#b6e4ff"/><stop offset=".5" stop-color="#f3feff"/><stop offset=".78" stop-color="#b6e4ff"/><stop offset="1" stop-color="#609efa"/></linearGradient></defs>'
  if(dual)out+=line(split,25,split,h-25,'#ccdae9','3 4')+label(ex,25,'端视图')+label(ex,h-15,'Ø '+fmt(D)+' mm')
  if(!tiny)out+=label(cx,25,'轴向视图 · 灯轴 '+p.axis)
  const fill='fill="url(#plasma)" stroke="#397dea" stroke-width="1.5"'
  out+=cylinder?'<rect x="'+left+'" y="'+top+'" width="'+2*a+'" height="'+2*b+'" fill="url(#column)" stroke="#397dea" stroke-width="1.5"/>':ellipse(cx,cy,a,b,fill)
  if(dual)out+=ellipse(ex,cy,b,b,fill)
  out+=line(12,cy,split-12,cy,'#789ac4','7 5')+line(cx,Math.max(27,top-18),cx,bottom+14,'#789ac4','7 5')
  if(dual)out+=line(split+12,cy,w-12,cy,'#789ac4','7 5')+line(ex,top-14,ex,bottom+14,'#789ac4','7 5')
  if(samples){
    const next=xeSampler(p),count=Math.min(420,p.count)
    let dots=''
    for(let i=0;i<count;i++){
      const {local:[x,y,z]}=next()
      dots+='M'+(cx+z*scale).toFixed(2)+' '+(cy-y*scale).toFixed(2)+'h.01'
      if(dual)dots+='M'+(ex+x*scale).toFixed(2)+' '+(cy-y*scale).toFixed(2)+'h.01'
    }
    out+='<path d="'+dots+'" fill="none" stroke="#145dc9" stroke-linecap="round" stroke-opacity=".48" stroke-width="'+(h<320?1.8:2.4)+'"/>'
  }
  const y=top-(tiny?12:21),x=left-20
  out+=line(left,top-3,left,y-5)+line(right,top-3,right,y-5)+line(left,y,right,y,ink)
  out+=line(left-3,top,x-5,top)+line(left-3,bottom,x-5,bottom)+line(x,top,x,bottom,ink)
  out+=label(cx,y-8,'L = '+fmt(L)+' mm')
  out+='<g transform="translate('+(x-9)+' '+cy+') rotate(-90)">'+label(0,0,'D = '+fmt(D)+' mm')+'</g>'
  out+=label(cx,h-15,samples?'起点采样 · 前 '+Math.min(420,p.count)+' 条':'均匀体发光区','middle',blue)
  return out
}
export function xePolarSVG(p,w,h){
  // Keep the cathode at the left, just as in the composite side view.
  const sign=p.shape==='composite'?-1:1
  const cx=w/2,cy=h/2,r=Math.max(10,Math.min(w/2-62,h/2-32))
  const rows=xeAnglePoints(p.angle)||[[0,1],[180,1]],peak=Math.max(...rows.map(a=>a[1]))
  let out=''
  for(let i=1;i<=4;i++)out+=ellipse(cx,cy,r*i/4,r*i/4,'fill="none" stroke="#bccfe6"')
  for(let t=0;t<360;t+=30){
    const angle=t*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
    out+=line(cx,cy,cx+r*c,cy+r*s,'#bbcfe7','4 4')
    if(h>270||t%90===0)out+=label(cx+sign*(r+23)*c,cy+(r+19)*s+4,Math.min(t,360-t)+'°')
  }
  const pts=[]
  for(let j=1;j<rows.length;j++){
    const [a,i]=rows[j-1],[b,k]=rows[j],n=Math.ceil((b-a)*2)
    if(n===0){const t=a*Math.PI/180;pts.push([r*(i/peak)*Math.cos(t),r*(i/peak)*Math.sin(t)]);continue}
    const c0=Math.cos(a*Math.PI/180),c1=Math.cos(b*Math.PI/180)
    for(let m=0;m<n;m++){
      const theta=(a+(b-a)*m/n)*Math.PI/180,c=Math.cos(theta)
      const f=(c0-c)/(c0-c1),rad=r*(i/peak*(1-f)+k/peak*f)
      pts.push([rad*c,rad*Math.sin(theta)])
    }
  }
  pts.push([-r*rows.at(-1)[1]/peak,0])
  const path=pts.concat(pts.slice().reverse().map(([x,y])=>[x,-y])).map(([x,y])=>(cx+sign*x).toFixed(3)+' '+(cy-y).toFixed(3)).join('L')
  out+='<path d="M'+path+'Z" stroke="#2563eb" stroke-width="2.4" fill="#428bff" fill-opacity=".17"/>'
  return out+label(15,21,'I / Iₘₐₓ','start',blue)+label(w-15,h-12,'0° = '+(p.shape==='composite'?'阴极 ':'')+xePolarAxis(p),'end')
}
export function xeSpectrumSVG(p,w,h){
  const rows=p.spectrum||[[p.wavelength,1]],peak=Math.max(...rows.map(a=>a[1]))
  const left=47,right=w-24,top=45,base=h-45
  const lo=p.spectrum?rows[0][0]:p.wavelength*.75,hi=p.spectrum?rows.at(-1)[0]:p.wavelength*1.25
  const x=v=>left+(right-left)*(v-lo)/(hi-lo),y=v=>base-(base-top)*(v/peak)
  let out=label(left,21,p.spectrum?'相对光谱功率密度':'单色输入 · 单位权重','start')
  for(let i=0;i<=4;i++){
    const yy=base-(base-top)*i/4
    out+=line(left,yy,right,yy,'#cad9eb','4 4')+label(left-9,yy+4,i/4,'end')
  }
  const n=w<530?2:4
  for(let j=0;j<=n;j++){
    const v=lo+(hi-lo)*j/n
    out+=label(x(v),base+19,fmt(v),j===n?'end':j?'middle':'start')
  }
  out+=line(left,base,right,base,ink)+line(left,top,left,base,ink)+label((left+right)/2,h-6,'波长 λ (nm)')
  if(!p.spectrum)return out+'<path stroke="'+blue+'" stroke-width="3" d="M'+x(p.wavelength)+' '+base+'V'+top+'"/>'+ellipse(x(p.wavelength),top,4,4,'fill="'+blue+'"')+label(x(p.wavelength),top-9,fmt(p.wavelength)+' nm','middle',blue)
  const path='M'+rows.map(([v,i])=>x(v).toFixed(2)+' '+y(i).toFixed(2)).join('L')
  return out+'<path d="'+path+'V'+base+'H'+left+'Z" fill="#428bff" opacity=".14"/><path d="'+path+'" stroke="'+blue+'" stroke-width="2" fill="none"/>'
}
