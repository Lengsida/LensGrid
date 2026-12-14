/* All distances in mm. Coordinates use right-handed +Z propagation. */
export const placementDefaults = Object.freeze({posX:0,posY:0,posZ:0})
export const defaults = Object.freeze({
  ...placementDefaults,
  shape:'hex', layout:'honeycomb', count:19, columns:5, width:5.4, height:4,
  gap:0.1, rotation:0, r1:10.8, r2:-20, flat1:false, flat2:true,
  t:2, n:1.5, mode:'radius', focus:21.6, fNumber:4
})
export const shapes = {hex:'六边形', circle:'圆形', rect:'矩形'}
export const layouts = {honeycomb:'蜂窝阵列', matrix:'矩形阵列'}
const sqrt3=Math.sqrt(3)
const clean=x=>Math.abs(x)<1e-13?0:x
export function sag(c,r) {
  return c*r*r/(1+Math.sqrt(Math.max(0,1-(c*r)**2)))
}
function centers(p, dx, dy){
  const a=[]
  if(p.layout==='matrix'){
    const nx=Math.min(p.columns,p.count), ny=Math.ceil(p.count/nx)
    for(let i=0;i<p.count;i++){
      const row=Math.floor(i/nx), n=Math.min(nx,p.count-row*nx)
      a.push([(i%nx-(n-1)/2)*dx,((ny-1)/2-row)*dy])
    }
  }else{
    // Axial coordinates, rings starting at +X, counterclockwise.
    a.push([0,0])
    for(let k=1;a.length<p.count;k++){
      let q=k,r=0
      for(const [dq,dr] of [[-1,1],[-1,0],[0,-1],[1,-1],[1,0],[0,1]]){
        for(let i=0;i<k;i++){
          a.push([(q+r/2)*dx,r*dy])
          if(a.length===p.count) return a
          q+=dq; r+=dr
        }
      }
    }
  }
  return a
}
export function geometry(p){
  const w=p.width, g=p.gap, hex=p.shape==='hex', rect=p.shape==='rect'
  const h=hex?2*w/sqrt3:rect?p.height:w, D=rect?Math.min(w,h):w
  const radius=hex?h/2:rect?Math.hypot(w,h)/2:w/2
  const pitchX=w+g, pitchY=p.layout==='honeycomb'&&!rect?pitchX*sqrt3/2:h+g
  const a=p.rotation*Math.PI/180, c=clean(Math.cos(a)), s=clean(Math.sin(a))
  const turn=([x,y])=>[clean(c*x-s*y),clean(s*x+c*y)]
  const corners=(hex?[[0,h/2],[-w/2,h/4],[-w/2,-h/4],[0,-h/2],[w/2,-h/4],[w/2,h/4]]:
    rect?[[w/2,h/2],[-w/2,h/2],[-w/2,-h/2],[w/2,-h/2]]:[]).map(turn)
  const bx=corners.length?Math.max(...corners.map(pt=>pt[0])):radius
  const by=corners.length?Math.max(...corners.map(pt=>pt[1])):radius
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,maxR=0
  const cells=centers(p,pitchX,pitchY).map((pt,i)=>{
    const [x,y]=turn(pt)
    minX=Math.min(minX,x-bx);minY=Math.min(minY,y-by)
    maxX=Math.max(maxX,x+bx);maxY=Math.max(maxY,y+by)
    if(corners.length) for(const [vx,vy] of corners) maxR=Math.max(maxR,Math.hypot(x+vx,y+vy))
    else maxR=Math.max(maxR,Math.hypot(x,y)+radius)
    return {id:i+1,x,y,z:0}
  })
  const area=hex?w*w*sqrt3/2:rect?w*h:Math.PI*radius**2
  return {w,h,D,radius,area,pitchX,pitchY,corners,cells,minX,maxX,minY,maxY,
    spanX:maxX-minX,spanY:maxY-minY,diameter:2*maxR}
}
// Placement is a rigid translation after the local rotation. No refitting of
// incomplete rings or partial rows. The local axis is parallel to world +Z.
export function positionErrors(p){
  const errors={}
  for(const axis of ['X','Y','Z']){
    const key='pos'+axis
    if(!Number.isFinite(p[key])||Math.abs(p[key])>1e6)
      errors[key]=axis+' 坐标应为 −1000000 至 1000000 mm 的数值'
  }
  return errors
}
export function placement(p){
  return {x:p.posX,y:p.posY,front:p.posZ,rear:p.posZ+p.t}
}
export function worldPoint(base,cell){
  return {id:cell.id,x:cell.x+base.x,y:cell.y+base.y,z:base.front}
}
export function solve(p){
  const errors={}
  function range(key,title,min,max,integer=false){
    const v=p[key]
    if(!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))
      errors[key]=title+'应为 '+min+' 至 '+max+' 的'+(integer?'整数':'数值')
  }
  if(!Object.hasOwn(shapes,p.shape)||!Object.hasOwn(layouts,p.layout)||!['radius','focus','aperture'].includes(p.mode)||
    typeof p.flat1!=='boolean'||typeof p.flat2!=='boolean') return {errors:{model:'未知的形状、布局或求解模式'}}
  range('width',p.shape==='rect'?'宽度':p.shape==='hex'?'对边距':'直径',0.001,10000)
  if(p.shape==='rect')range('height','高度',0.001,10000)
  range('gap','间隙',0,10000)
  range('count','单元数量',1,2500,true)
  if(p.layout==='matrix')range('columns','每行列数',1,2500,true)
  range('rotation','旋转角度',-360,360)
  Object.assign(errors,positionErrors(p))
  if(Object.keys(errors).length)return {errors}
  const geo=geometry(p)
  const result={errors,geo,base:placement(p)}
  range('t','中心厚度',0.001,10000)
  range('n','折射率',1.000001,10)
  if(p.mode==='focus')range('focus','目标焦距',0.001,1000000)
  if(p.mode==='aperture')range('fNumber','相对孔径分母',0.001,1000000)
  if(p.flat1&&p.flat2)errors.r1='两个表面均为平面，无法形成会聚透镜'
  const inverse=p.mode!=='radius',solveFront=!p.flat1
  for(const i of [1,2]){
    const r=p['r'+i]
    if(p['flat'+i]||inverse&&(solveFront?i===1:i===2))continue
    if(!Number.isFinite(r)||r===0||Math.abs(r)>1e9) errors['r'+i]='R'+i+' 需为非零半径，平面请勾选“平面”'
  }
  if(Object.keys(errors).length)return result
  const {n,t}=p, u=n-1, k=u*t/n
  let c1=p.flat1?0:1/p.r1,c2=p.flat2?0:1/p.r2
  if(inverse){
    const f=p.mode==='focus'?p.focus:p.fNumber*geo.D
    if(solveFront)c1=(1/(u*f)+c2)/(1+k*c2)
    else c2=(c1-1/(u*f))/(1-k*c1)
    const solved=solveFront?c1:c2
    if(!Number.isFinite(solved)||Math.abs(solved)<1e-12){
      errors[solveFront?'r1':'r2']='目标无法确定有限曲率半径，请更改固定面或目标值'
      return result
    }
  }
  const power=u*(c1-c2+k*c1*c2)
  const {radius,D}=geo
  for(const [key,c] of [['r1',c1],['r2',c2]]){
    if(Math.abs(c)*radius>1+1e-12)errors[key]=key.toUpperCase()+' 绝对值过小，需覆盖最远顶点（至少 '+(Math.ceil(radius*1e4)/1e4)+' mm）'
  }
  if(!Number.isFinite(power)||power<1e-12)errors.power='光焦度需为正，请调整半径符号或面型'
  if(Object.keys(errors).length)return result
  const s1=sag(c1,radius),s2=sag(c2,radius),edge=t+s2-s1
  if(edge<1e-9){
    errors.t='镜面相交或边缘过薄，中心厚度须大于 '+(s1-s2).toFixed(5)+' mm'
    return result
  }
  const f=1/power,bfl=(1-k*c1)*f,fNumber=f/D
  result.lens={r1:c1?1/c1:null,r2:c2?1/c2:null,c1,c2,f,bfl,fNumber,relative:D/f,power,edge,s1,s2}
  return result
}
// Only retain applicable editable inputs and synchronized solved quantities.
export function canonical(p,{lens:l}){
  const a={...defaults}
  for(const k of Object.keys(a))if(typeof p[k]===typeof a[k]&&(typeof a[k]!=='number'||Number.isFinite(p[k])))a[k]=p[k]
  if(p.shape!=='rect')a.height=defaults.height
  if(p.layout!=='matrix')a.columns=defaults.columns
  a.focus=p.mode==='focus'?p.focus:l.f;a.fNumber=p.mode==='aperture'?p.fNumber:l.fNumber;a.r1=l.r1??defaults.r1;a.r2=l.r2??defaults.r2
  return a
}
export function makeJSON(p,result) {
  const {geo:g,lens:l,base}=result
  return JSON.stringify({
    schema:'LensGrid/1',calculation:'paraxial_thick_lens_in_air',ray_traced:false,
    units:{length:'mm',angle:'deg',power:'mm^-1',index:'dimensionless'},
    convention:'centers_mm are global front vertices in mm. Rotate locally about +Z, then translate to the specified datum. Do not add the offset twice. Light +Z. Positive R means center at larger Z. Null radius means plane. Rotation CCW in XY. Dimensions before rotation. Only inputs are read on import.',
    inputs:{...canonical(p,result),r1:l.r1,r2:l.r2},
    placement:{frame:'LightTools XYZ',reference:'front_vertex_plane',x_mm:p.posX,y_mm:p.posY,z_mm:p.posZ,
      front_vertex_z_mm:base.front,back_vertex_z_mm:base.rear},
    master:{shape:p.shape,width_mm:g.w,height_mm:g.h,aperture_D_mm:g.D,outline_offsets_rotated_mm:g.corners,
      front_radius_mm:l.r1,back_radius_mm:l.r2,center_thickness_mm:p.t,refractive_index:p.n,front_sag_mm:l.s1,back_sag_mm:l.s2,outer_edge_thickness_mm:l.edge},
    paraxial:{efl_mm:l.f,bfl_mm:l.bfl,f_number:l.fNumber,D_over_f:l.relative,power_per_mm:l.power},
    array:{layout:p.layout,columns:p.layout==='matrix'?p.columns:null,count:p.count,rotation_deg:p.rotation,gap_mm:p.gap,
      pitch_x_mm:g.pitchX,row_spacing_mm:g.pitchY,span_x_mm:g.spanX,span_y_mm:g.spanY,origin_envelope_diameter_mm:g.diameter,
      clear_area_mm2:g.area*p.count,centers_mm:g.cells.map(c=>worldPoint(base,c))}
  },null,2)
}
export function readJSON(text){
  const obj=JSON.parse(text)
  if(obj?.schema!=='LensGrid/1'||!obj.inputs)throw Error('请选择由 LensGrid 导出的 JSON 文件')
  const p={}
  // Old LensGrid/1 exports have no placement fields. Partial placement is invalid.
  const legacy=!Object.keys(placementDefaults).some(key=>Object.hasOwn(obj.inputs,key))&&!obj.placement
  for(const key of Object.keys(defaults)){
    const v=legacy&&Object.hasOwn(placementDefaults,key)?placementDefaults[key]:obj.inputs[key]
    if(v===null&&((key==='r1'&&obj.inputs.flat1===true)||(key==='r2'&&obj.inputs.flat2===true))){
      p[key]=defaults[key];continue
    }
    if(typeof v!==typeof defaults[key]||typeof v==='number'&&!Number.isFinite(v))throw Error('缺失或无效的参数 '+key)
    p[key]=v
  }
  const res=solve(p)
  if(!res.lens)throw Error(Object.values(res.errors)[0])
  return canonical(p,res)
}
export function makeCSV(p,{geo:g,lens:l,base}){
  const header='id,x_mm,y_mm,z_front_mm,rotation_deg,shape,layout,width_mm,height_mm,D_mm,gap_mm,pitch_x_mm,row_spacing_mm,R1_mm,R2_mm,front_plane,back_plane,thickness_mm,n,efl_mm,bfl_mm,D_over_f,f_number,edge_mm,calculation,ray_traced'
  const common=[p.rotation,p.shape,p.layout,g.w,g.h,g.D,p.gap,g.pitchX,g.pitchY,l.r1??'',l.r2??'',+p.flat1,+p.flat2,p.t,p.n,l.f,l.bfl,l.relative,l.fNumber,l.edge,'paraxial',false]
  const csvRow=arr=>arr.map(v=>typeof v==='number'?+v.toPrecision(14):v).join(',')
  return '\uFEFF'+[header,...g.cells.map(cell=>{const {id,x,y,z}=worldPoint(base,cell);return csvRow([id,x,y,z,...common])})].join('\r\n')+'\r\n'
}
