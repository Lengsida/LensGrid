// Analytic AP214 B-rep in world coordinates. The mirror is an annulus
// between two translated, trimmed ellipses of revolution (axial thickness).
import {mirrorPoint} from './mirror.mjs'
import {arcOffset} from './arc.mjs'
export function mirrorSTEP(m,lamp,assembly=false){
  const rows=[],solids=[]
  function add(expr){
    const id='#'+(rows.length+1)
    rows.push(id+' = '+expr+';')
    return id
  }
  const real=x=>x===0?'0.':x.toExponential(15).replace('e','E')
  const tf=b=>b?'.T.':'.F.'
  const entity=(type,...args)=>add(type+"('',"+args.join(',')+")")
  const xyz=(name,v)=>entity(name,'('+v.map(real).join(',')+')')
  const point=v=>xyz('CARTESIAN_POINT',v),dir=v=>xyz('DIRECTION',v)
  const pt=(x,z)=>point(mirrorPoint(m,x,0,z))
  const place=(p,n,r)=>entity('AXIS2_PLACEMENT_3D',p,n,r)
  const context=add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')")
  add("APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,"+context+")")
  const product=add("PRODUCT('LensGrid','Ellipsoid reflector','',("+entity('PRODUCT_CONTEXT',context,"'mechanical'")+"))")
  const form=entity('PRODUCT_DEFINITION_FORMATION',"''",product)
  const def=add("PRODUCT_DEFINITION('design','',"+form+","+add("PRODUCT_DEFINITION_CONTEXT('part definition',"+context+",'design')")+")")
  const shape=entity('PRODUCT_DEFINITION_SHAPE',"''",def)
  const origin=place(point([0,0,0]),dir([0,0,1]),dir([1,0,0]))
  const forward=dir(m.w),backward=dir(m.w.map(x=>-x)),radial=dir(m.u),normal=dir(m.v.map(x=>-x))
  const axis=entity('AXIS1_PLACEMENT',pt(0,0),forward)
  function ring(r,z){
    const p=pt(r,z),v=entity('VERTEX_POINT',p)
    const edge=r?entity('EDGE_CURVE',v,v,entity('CIRCLE',place(pt(0,z),forward,radial),real(r)),'.T.'):null
    return {p,v,edge,z,r}
  }
  function loop(...edges){
    const list=edges.filter(([e])=>e).map(([edge,b])=>entity('ORIENTED_EDGE','*','*',edge,tf(b)))
    return entity('EDGE_LOOP','('+list.join(',')+')')
  }
  function face(surface,bound,orientation,sense){
    return entity('ADVANCED_FACE','('+entity('FACE_BOUND',bound,tf(orientation))+')',surface,tf(sense))
  }
  function solid(name,faces){
    const shell=entity('CLOSED_SHELL','('+faces.join(',')+')')
    solids.push(add("MANIFOLD_SOLID_BREP('"+name+"',"+shell+")"))
  }
  function band(lo,hi,curve,surface,orientation,sense){
    const seam=entity('EDGE_CURVE',lo.v,hi.v,curve,'.T.')
    return face(surface,loop([lo.edge,true],[seam,true],[hi.edge,false],[seam,false]),orientation,sense)
  }
  function shell(dz,rear){
    const lo=ring(m.ri,m.start-m.near+dz),hi=ring(m.ro,m.end-m.near+dz)
    const ellipse=entity('ELLIPSE',place(pt(0,m.c+dz),normal,backward),real(m.a),real(m.b))
    return {lo,hi,surface:band(lo,hi,ellipse,entity('SURFACE_OF_REVOLUTION',ellipse,axis),rear,rear)}
  }
  function wall(lo,hi,direction,orientation,sense){
    const line=entity('LINE',lo.p,entity('VECTOR',direction,'1.'))
    const surface=entity('CYLINDRICAL_SURFACE',place(pt(0,lo.z),direction,radial),real(lo.r))
    return band(lo,hi,line,surface,orientation,sense)
  }
  const front=shell(0,false),rear=shell(-m.thickness,true)
  const faces=[front.surface,rear.surface,wall(front.hi,rear.hi,backward,false,true)]
  if(m.ri)faces.push(wall(rear.lo,front.lo,forward,false,false))
  solid('Reflector',faces)
  if(assembly){
    const a=lamp.arc
    for(const key of ['outer','core']){
      const r=a[key+'R'],h=a[key+'H'],lo=ring(r,0),hi=ring(r,h)
      const cap=(q,top)=>face(entity('PLANE',place(pt(0,q.z),forward,radial)),loop([q.edge,top]),true,top)
      solid('Xenon '+key,[wall(lo,hi,forward,true,true),cap(hi,true),cap(lo,false)])
    }
    const d=arcOffset(a),r=a.spotR
    const sphere=entity('SPHERICAL_SURFACE',place(pt(0,d),forward,radial),real(r))
    const pole=entity('VERTEX_LOOP',entity('VERTEX_POINT',pt(0,d-r)))
    solid('Cathode spot',[face(sphere,pole,true,true)])
  }
  const mm=add('( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )')
  const rad=add('( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )')
  const sr=add('( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )')
  const tol=add("UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),"+mm+",'distance_accuracy_value','confusion accuracy')")
  const ctx=add("( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(("+tol+")) GLOBAL_UNIT_ASSIGNED_CONTEXT(("+[mm,rad,sr].join(',')+")) REPRESENTATION_CONTEXT('3D','millimetres') )")
  const rep=entity('ADVANCED_BREP_SHAPE_REPRESENTATION','('+[origin,...solids].join(',')+')',ctx)
  add('SHAPE_DEFINITION_REPRESENTATION('+shape+','+rep+')')
  add("PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,("+product+"))")
  return ['ISO-10303-21;','HEADER;', "FILE_DESCRIPTION(('LensGrid geometry in mm'),'2;1');",
    "FILE_NAME('LensGrid.step','"+new Date().toISOString().slice(0,19)+"',('LensGrid'),('LensGrid'),'LensGrid','LensGrid','');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",'ENDSEC;','DATA;',...rows,'ENDSEC;','END-ISO-10303-21;',''].join('\r\n')
}
