import {sag,placement,worldPoint} from './optics.mjs'
const fmt=x=>Math.abs(x)<.1?+x.toPrecision(4):x.toFixed(2)
const label=(x,y,t,attrs='')=>`<text x="${x}" y="${y}" font-size="13" fill="#516786" text-anchor="middle" dominant-baseline="central" ${attrs}>${t}</text>`
function measure(x1,y1,x2,y2,offset,t,vertical=false){
  const d=vertical?y2-y1:x2-x1
  const pad=String(t).length*3.8+8, middle=d/2,mark=Math.sign(offset)
  const room=d>pad*2+16
  const below=!room&&!vertical
  const pos=room||below?middle:d+pad+3
  return `<g transform="translate(${x1} ${y1}) ${vertical?'rotate(90)':''}">
    <path fill="none" stroke="#8195b1" stroke-width="1" d="M0 ${mark*5}V${offset+mark*7}M${d} ${mark*5}V${offset+mark*7}M0 ${offset}H${room?middle-pad:d}${room?'M'+(middle+pad)+' '+offset+'H'+d:''}"/>
    <path fill="#7289a7" transform="translate(0 ${offset})" d="M0 0l7 -2.6v5.2ZM${d} 0l-7 -2.6v5.2Z"/>
    ${label(pos,below?offset+mark*14:offset,t,`font-weight="500" style="paint-order:stroke;stroke:#f8fafe;stroke-width:4" ${vertical?'transform="rotate(180 '+pos+' '+offset+')"':''}`)}
    </g>`
}
function axes(H,mobile,section=false){
  const l=mobile?23:30
  return `<g transform="translate(${mobile?24:35} ${H-(mobile?22:31)})">
    <path d="M0 0H${l}M0 0V-${l}" fill="none" stroke="#6681a5" stroke-width="1.45"/>
    <path fill="#6681a5" d="M${l} 0l-6 -2.8v5.6ZM0 -${l}l-2.8 6h5.6Z"/>
    <circle r="3" fill="#6681a5"/>
    ${label(0,-l-10,'Y')}${label(l+11,0,section?'Z':'X')}
  </g>`
}
function defs(shape,w,h,selected,detail,stroke){
  const half=w/2,top=h/2,id=selected?'selected':'normal'
  const outline=shape==='circle'?`<circle r="${half}"`:shape==='rect'?`<rect x="-${half}" y="-${top}" width="${w}" height="${h}"`:
    `<path d="M0 -${top}L${half} -${top/2}V${top/2}L0 ${top}L-${half} ${top/2}V-${top/2}Z"`
  const border=selected?'#1558f3':'#4b8ee8'
  const color=selected?'#4893ff':'#c9e4ff'
  const grad=(name,tag,attrs,colors)=>`<${tag} id="${name+id}" ${attrs}>${colors.map(([offset,fill,alpha=1])=>`<stop offset="${offset}%" stop-color="${fill}" stop-opacity="${alpha}"/>`).join('')}</${tag}>`
  const glass=grad('glass','linearGradient','x1="0%" x2="68%" y1="0%" y2="100%"',selected?
    [[0,'#7db5ff'],[22,'#aad2ff'],[48,'#5599fe'],[82,'#327dfe'],[100,'#6eb6ff']]:
    [[0,'#c2dfff'],[24,'#eaf7ff'],[50,'#d5ecff'],[80,'#aed5ff'],[100,'#d8f3ff']])
  const rim=grad('rim','linearGradient','x1="17%" x2="76%" y1="8%" y2="100%"',[[0,'#ffffff'],[32,'#ffffff',.63],[65,'#529cff',.15],[90,'#e2f7ff'],[100,'#fff']])
  const ring=grad('ring','radialGradient','cx="48%" cy="47%" r="54%"',[[0,'#fff',0],[59,'#fff',.015],[82,selected?'#0054ff':'#3c8aff',.13],[96,selected?'#0044eb':'#1670ef',.35],[100,'#0051e3',.12]])
  const gleam=grad('gleam','linearGradient','x1="30%" x2="69%" y1="0%" y2="80%"',[[0,'#fff',.88],[46,'#fff',.48],[100,'#fff',0]])
  return `${glass}${rim}${ring}${gleam}
  <clipPath id="clip${id}">${outline}/></clipPath>
  <g id="${id}">
  ${outline} fill="${detail?'url(#glass'+id+')':color}"/>
  ${detail?`<g clip-path="url(#clip${id})">
    ${outline} fill="url(#ring${id})"/>
    <g transform="scale(${w/100} ${h/100})">
      <path fill="url(#gleam${id})" d="M-45 -20Q-7 -61 33 -29C19 -12 -26 -10 -44 9Z"/>
      <path fill="#fff" opacity=".42" d="M-39 -20Q-17 -39 9 -37Q-18 -35 -39 -15Z"/>
      <path fill="#e4f8ff" opacity=".5" d="M-18 34Q19 40 42 4Q35 38 -18 34Z"/>
    </g>
    ${outline} fill="none" stroke="url(#rim${id})" stroke-width="${stroke*1.7}" transform="scale(.94)"/>
    </g>`:''}
    ${outline} fill="none" class="rim" stroke="${border}" stroke-linejoin="round" stroke-width="${selected?Math.max(1.75,stroke*1.7):stroke}"/>
  </g>`
}
function centerLines(x,y,W,H){
  return `<path fill="none" stroke="#87a4cc" stroke-width="1" opacity=".69" stroke-dasharray="6 5" d="M0 ${y}H${W}M${x} 0V${H}"/>`
}
export function arraySVG(p,g,v,W,H){
  const mobile=W<550
  const side=v.dims?(mobile?44:62):18
  const head=v.dims?(mobile?43:53):20,foot=mobile?62:50
  const scale=Math.min((W-side*2)/g.spanX,(H-head-foot)/g.spanY)*v.zoom
  const cx=W/2+v.x,cy=(H+head-foot)/2+v.y
  const ox=cx-(g.maxX+g.minX)*scale/2,oy=cy+(g.maxY+g.minY)*scale/2
  const left=cx-g.spanX*scale/2,top=cy-g.spanY*scale/2
  const sw=g.w*scale,sh=g.h*scale,min=Math.min(sw,sh),detail=min>14
  const stroke=Math.max(.48,Math.min(1.3,min*.022))
  const size=Math.max(8,Math.min(15,min/(String(g.cells.length).length*.82+1.4)))
  const base=placement(p)
  const cell=({id,x,y})=>{
    const globalPoint=worldPoint(base,{x,y})
    const px=ox+x*scale,py=oy-y*scale
    if(px<-Math.max(sw,sh)||px>W+Math.max(sw,sh)||py<-Math.max(sw,sh)||py>H+Math.max(sw,sh))return ''
    const on=id===v.selected
    const text=v.numbers&&min>=size*1.2?label(0,.5,id,`style="font-size:${size}px;fill:${on?'white':'#184d92'};font-weight:600"`):
      on&&min>18?' <circle r="3.4" fill="#fff" stroke="#2069f1" stroke-width="1.15"/>':''
    return `<g transform="translate(${px} ${py})" data-cell="${id}">
      <title>单元 ${id}　X ${globalPoint.x.toFixed(4)}　Y ${globalPoint.y.toFixed(4)}　Z ${Number.isFinite(base.front)?base.front.toFixed(4):"—"} mm</title>
      <use href="#${on?'selected':'normal'}" transform="rotate(${-p.rotation})"/>${text}</g>`
  }
  const dims=v.dims?
    measure(left,top,W/2+v.x+g.spanX*scale/2,top,mobile?-22:-28,fmt(g.spanX)+' mm')+
    measure(left,top,left,top+g.spanY*scale/2*2,mobile?24:33,fmt(g.spanY)+' mm',true):''
  return `<defs>${defs(p.shape,sw,sh,false,detail,stroke)}${defs(p.shape,sw,sh,true,detail,stroke)}</defs>
    ${centerLines(ox,oy,W,H)}
    <g ${detail&&v.zoom<2&&g.cells.length<180?'style="filter:drop-shadow(0 3px 4px #367de524)"':''}>
      ${g.cells.filter(c=>c.id!==v.selected).map(cell).join('')}${cell(g.cells[v.selected-1])}
    </g>
    ${dims}${axes(H,mobile)}`
}
export function sectionSVG(p,g,l,v,W,H){
  const mobile=W<550,r=g.radius
  const left0=Math.min(l.s1,0),right0=p.t+Math.max(l.s2,0)
  const k=Math.min((W-(mobile?142:175))/(right0-left0),Math.max(20,H-166)/(2*r))*v.zoom
  const cx=W/2+v.x,cy=H/2-17+v.y,front=cx-(right0+left0)*k/2,back=front+p.t*k
  const left=front+left0*k,right=front+right0*k
  const h=r*k
  // A true-scale meridional slice through the most distant aperture vertices.
  const arc=(c,z,flip)=>{
    let d=''
    for(let j=0;j<=160;j++){
      const y=r*Math.sin(Math.PI*(j/160-.5))*(flip?-1:1)
      d+=(j===0&&!flip?'M':'L')+(z+sag(c,y)*k)+' '+(cy+y*k)
    }
    return d
  }
  const dims=v.dims?
    measure(left,cy-h,left,cy+h,32,fmt(2*r)+' mm',true)+
    measure(front,cy+h,back,cy+h,26,'t = '+fmt(p.t)+' mm'):''
  return `<defs>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2=".4">
      <stop stop-color="#70b6ff"/><stop offset=".26" stop-color="#dbefff"/><stop offset=".5" stop-color="#badaff"/><stop offset=".92" stop-color="#90c6ff"/><stop offset="1" stop-color="#69a9f9"/>
    </linearGradient></defs>
    <path d="${arc(l.c1,front,false)}${arc(l.c2,back,true)}Z" fill="url(#glass)" fill-opacity=".82" stroke="#2870dc" stroke-width="1.75"/>
    <path d="M0 ${cy}H${W}" stroke="#859ec0" stroke-dasharray="8 5"/>
    ${dims}
    ${label(cx,cy-h-30,'母透镜 · 最大径向剖面')}
    ${label(Math.max(left-(v.dims?62:30),18),cy-16,p.flat1?'平面':'R₁')}
    ${label(Math.min(right+34,W-18),cy-16,p.flat2?'平面':'R₂')}
    ${axes(H,mobile,true)}`
}

