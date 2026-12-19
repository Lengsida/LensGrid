import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,solve,makeJSON,readJSON,makeCSV} from './src/optics.mjs'
import {arraySVG,sectionSVG} from './src/draw.mjs'
const near=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol*Math.max(1,Math.abs(y)),x+' vs '+y)
const opt=over=>solve({...defaults,...over})
test('Default positive plano-convex reference',()=>{
  const {lens:l,geo:g}=opt()
  near(l.f,21.6);near(l.bfl,21.6-2/1.5);near(l.relative,.25)
  near(l.edge,2-10.8+Math.sqrt(10.8**2-5.4**2/3))
  near(g.spanX,27.4);near(g.spanY,4*5.5*Math.sqrt(3)/2+2*5.4/Math.sqrt(3))
  assert.deepEqual(g.cells[0],{id:1,x:0,y:0,z:0})
})
test('Placing plane first preserves EFL and changes BFL',()=>{
  const {lens:l}=opt({flat1:true,flat2:false,r2:-10.8})
  near(l.f,21.6);near(l.bfl,l.f)
})
test('Thick lens against independent reduced ray refraction and translation',()=>{
  for(const [r1,r2] of [[11,-17],[-40,-20],[20,50]]){
    const p={r1,r2,flat2:false,n:1.66,t:2.4}, {n,t}=p
    const {lens:l}=opt(p)
    const theta=(1-n)/(n*r1),y2=1+t*theta,out=n*theta+(n-1)*y2/r2
    near(l.f,-1/out);near(l.bfl,-y2/out)
    near(opt({...p,mode:'focus',focus:l.f,r1:100}).lens.r1,r1)
    near(opt({...p,mode:'aperture',fNumber:l.fNumber,r1:100}).lens.r1,r1)
  }
})
test('Solve rear radius and short-side D',()=>{
  const {lens:l,geo:g}=opt({shape:'rect',height:4,width:6,flat1:true,flat2:false,mode:'aperture',fNumber:4})
  near(l.r2,-8);near(g.D,4);near(l.f,16);near(g.radius,Math.sqrt(13))
})
test('Sixfold and partial honeycombs, distinct axial centers',()=>{
  for(const count of [1,3,7,18,19,37,61,500,2500]){
    const {geo:g}=opt({count})
    assert.equal(new Set(g.cells.map(c=>[c.x,c.y].join(','))).size,count)
    if([1,7,19,37,61].includes(count)){
      near(g.cells.reduce((sum,c)=>sum+c.x,0),0)
      near(g.cells.reduce((sum,c)=>sum+c.y,0),0)
    }
  }
})
test('Rotation includes both centers and corners',()=>{
  const {geo:g}=opt({count:9,shape:'rect',layout:'matrix',columns:3,rotation:90,width:6})
  near(g.spanX,12.2);near(g.spanY,18.2);near(g.cells[0].x,-4.1);near(g.cells[0].y,-6.1)
  const circle=opt({shape:'circle',count:1,rotation:45}).geo
  near(circle.diameter,5.4);near(circle.spanX,5.4)
})
test('Bad counts, radii, negative power, excessive sag, undefined values',()=>{
  for(const bad of [{count:0},{count:3.3},{count:2501},{gap:-1},{n:1},{n:NaN},{r1:0},{r1:-10},{r1:3},{r1:Infinity},{flat1:true},{t:.01},{width:-1},{mode:'focus',focus:1},{mode:'aperture',fNumber:0},{layout:'matrix',columns:0},{shape:'rect',height:0}]){
    const model=opt(bad)
    assert.ok(!model.lens && Object.keys(model.errors).length,JSON.stringify(bad))
  }
})
test('All shapes, layouts, design modes, CSV rows, JSON round trips, SVG output',()=>{
  for(const shape of ['hex','circle','rect'])for(const layout of ['honeycomb','matrix'])for(const mode of ['focus','aperture','radius'])for(const rotation of [0,37,90,-120]){
    const p={...defaults,shape,layout,mode,rotation,count:26,columns:6}
    const result=solve(p)
    const csv=makeCSV(p,result).trim().split('\r\n').map(s=>s.split(','))
    assert.equal(csv.length,27);assert.equal(csv[0][0],'id')
    const json=makeJSON(p,result),obj=JSON.parse(json)
    assert.equal(obj.ray_traced,false);assert.equal(obj.inputs.r2,null);assert.equal(obj.master.back_radius_mm,null)
    const again=solve(readJSON(json));near(again.lens.f,result.lens.f)
    for(const cell of again.geo.cells){
      const row=csv[cell.id]
      assert.equal(row.length,csv[0].length);near(+row[1],cell.x);near(+row[2],cell.y);near(+row[4],rotation)
      assert.equal(row[14],'');assert.equal(row[16],'1');near(+row[19],result.lens.f);assert.equal(row.at(-1),'false')
    }
    const view={selected:1,x:0,y:0,zoom:1,dims:true,numbers:true}
    for(const W of [332,900]){
      const array=arraySVG(p,result.geo,view,W,450)
      assert.equal(array.match(/data-cell=/g).length,p.count)
      assert.doesNotMatch(array+sectionSVG(p,result.geo,result.lens,view,W,450),/NaN|Infinity|undefined/)
    }
  }
})
test('Invalid JSON rejects unknown formats and invalid inputs',()=>{
  for(const str of ['{}','{','null',JSON.stringify({schema:'LensGrid/1',inputs:{...defaults,count:'2'}}),JSON.stringify({schema:'LensGrid/1',inputs:{...defaults,shape:'x'}})])assert.throws(()=>readJSON(str))
})

import {macro} from './src/macro.mjs'
test('LTB exports rotated vertices, solved sag and array positions',()=>{
 for(const shape of ['hex','circle','rect'])for(const layout of ['matrix','honeycomb'])for(const single of [true,false]){
 const p={...defaults,shape,layout,rotation:32,mode:'focus',focus:31}
 const r=solve(p), s=macro(p,r,single)
 assert.equal(s.match(/^PX\(\d+\) =/gm).length,single?1:19)
 assert.equal(s.match(/^VX\(\d+\) =/gm)?.length??0,r.geo.corners.length)
 assert.doesNotMatch(s,/NaN|undefined|LTDBSET|ORIGIN|MEAN|FACE =/)
 assert.match(s,/Sketch4PtLens/)
 assert.match(s,/R1=15.5/)
 assert.match(macro(p,r,single,'N-BK7'),/LTDBSET/)
 assert.throws(()=>macro(p,r,single,'"\nEND'))
 }
})

import {placementDefaults} from './src/optics.mjs'
import {readFileSync} from 'node:fs'
test('Front reference translation remains consistent across shapes, pitches, rotations, JSON, CSV and LTB',()=>{
  for(const shape of ['hex','circle','rect'])for(const layout of ['honeycomb','matrix'])
  for(const rotation of [0,31,90,-120])for(const posZ of [-55.75,600]){
    const base={...defaults,count:18,columns:4,shape,layout,rotation,t:2.25}
    const q={...base,posX:10.25,posY:-5.75,posZ}
    const r=solve(q),local=solve(base)
    assert.deepEqual(r.geo,local.geo)
    assert.deepEqual(r.lens,local.lens)
    assert.deepEqual(r.base,{x:q.posX,y:q.posY,front:posZ,rear:posZ+q.t})
    const file=makeJSON(q,r),obj=JSON.parse(file)
    const reload=solve(readJSON(file))
    assert.deepEqual(reload.base,r.base)
    assert.equal(obj.placement.reference,'front_vertex_plane')
    assert.equal(obj.placement.back_vertex_z_mm,posZ+q.t)
    const rows=makeCSV(q,r).trim().split('\r\n').slice(1).map(row=>row.split(','))
    const text=macro(q,r,false)
    const front=+text.match(/^BASEZ = (.*)$/m)[1]
    near(front,posZ)
    assert.match(text,/CZ = BASEZ/)
    assert.match(text,/CZ \+ THICKNESS/)
    assert.match(text,/CZ \+ 1\)/)
    assert.match(text,/ZLOW = CZ - PAD/)
    assert.match(text,/ZHIGH = CZ \+ THICKNESS \+ PAD/)
    const old=macro(base,local,false)
    const faceExpr=/^Z(?:FRONT|REAR)EDGE = BASEZ \+ \((.+)\)$/gm
    assert.equal([...text.matchAll(faceExpr)].length,2)
    assert.deepEqual(text.match(faceExpr),old.match(faceExpr))
    const list=(s,axis)=>[...s.matchAll(/^P([XY])\((\d+)\) = (.*)$/gm)].filter(m=>m[1]===axis).map(m=>+m[3])
    const X=list(text,'X'),Y=list(text,'Y')
    for(const [i,c] of local.geo.cells.entries()){
      const center=obj.array.centers_mm[i]
      near(center.x,c.x+q.posX);near(center.y,c.y+q.posY);near(center.z,posZ)
      near(X[i],center.x);near(Y[i],center.y)
      near(+rows[i][1],X[i]);near(+rows[i][2],Y[i]);near(+rows[i][3],front)
    }
    const single=macro(q,r,true)
    assert.deepEqual(list(single,'X'),[q.posX]);assert.deepEqual(list(single,'Y'),[q.posY])
    assert.match(single,new RegExp('BASEZ = '+posZ))
  }
})
test('Older designs start at zero and malformed placement is rejected',()=>{
  const old={...defaults}
  for(const key of Object.keys(placementDefaults))delete old[key]
  const unpack=inputs=>readJSON(JSON.stringify({schema:'LensGrid/1',inputs}))
  const p=unpack(old)
  assert.deepEqual(solve(p).base,{x:0,y:0,front:0,rear:2})
  for(const v of [null,'2',false,1e7])assert.throws(()=>unpack({...defaults,posZ:v}))
  assert.throws(()=>unpack({...old,posY:1}))
  assert.ok(!solve({...defaults,posY:NaN}).lens)
  assert.ok(!solve({...defaults,posX:Infinity}).lens)
  const current=readJSON(readFileSync('examples/hex19.json','utf8'))
  assert.equal(current.posZ,0)
})
test('19-unit array, center at (10,-5,600), +90 degrees, singleton and rear datum',()=>{
 const p={...defaults,rotation:90,posX:10,posY:-5,posZ:600}
 const r=solve(p)
 const obj=JSON.parse(makeJSON(p,r))
 assert.deepEqual(obj.array.centers_mm[0],{id:1,x:10,y:-5,z:600})
 assert.deepEqual(obj.array.centers_mm[1],{id:2,x:10,y:0.5,z:600})
 assert.equal(obj.placement.back_vertex_z_mm,602)
 near(r.lens.f,21.6)
 near(r.lens.bfl,20.266666666666666)
 const moved=solve({...p,t:4})
 assert.equal(moved.base.front,600)
 assert.equal(moved.base.rear,604)
})

import {xeDefaults,xeLength,xeVolume,xeErrors,readXeCurve,readXeJSON,xeJSON,xeSampler,xeFile} from './src/xenon.mjs'
import {xeVolumeSVG,xePolarSVG,xeSpectrumSVG} from './src/xeplots.mjs'
const xe=o=>({...xeDefaults,...o})
test('Xenon: geometry, axial length and volume',()=>{
  near(xeVolume(xe({})),Math.PI/2)
  near(xeVolume(xe({shape:'sphere'})),Math.PI/6)
  near(xeLength(xe({shape:'sphere'})),1)
  near(xeVolume(xe({shape:'cylinder'})),3*Math.PI/4)
})
test('Xenon: sampling stays inside the volume with normalized directions on every axis',()=>{
  for(const shape of ['sphere','cylinder','ellipsoid'])for(const axis of ['+X','-X','+Y','-Y','+Z','-Z']){
    const p=xe({shape,axis,x:10,y:-5,z:600,diameter:1.5,length:4}),next=xeSampler(p)
    for(let i=0;i<350;i++){
      const r=next(),v=r.pos.map((n,i)=>n-[10,-5,600][i])
      near(Math.hypot(...r.direction),1)
      const d=v.splice('XYZ'.indexOf(axis[1]),1)[0]/(xeLength(p)/2),rho=Math.hypot(...v)/.75
      assert.ok(shape==='cylinder'?Math.max(Math.abs(d),rho)<=1:d*d+rho*rho<=1)
    }
  }
})
test('Xenon: isotropic and uniform volume moments',()=>{
  for(const shape of ['ellipsoid','sphere','cylinder']){
    const next=xeSampler(xe({shape,angle:null})),n=24000
    let mu=0,ms=0,radial=0
    for(let i=0;i<n;i++){
      const r=next(),d=r.direction[2]
      mu+=d;ms+=d*d;radial+=(r.local[0]**2+r.local[1]**2)*4
    }
    near(mu/n,0,.015);near(ms/n,1/3,.015);near(radial/n,shape==='cylinder'?.5:.4,.015)
  }
})
test('Xenon: custom intensity per solid angle, spectral density, reversed axis and repeatability',()=>{
  const p=xe({angle:[[0,1],[90,0],[180,0]],spectrum:[[400,0],[700,1]],axis:'-Y'})
  const next=xeSampler(p),n=20000
  assert.deepEqual(next(),xeSampler(p)())
  let mu=0,nm=0
  for(let i=0;i<n;i++){
    const r=next()
    assert.ok(r.direction[1]<=0&&r.nm>=400&&r.nm<=700)
    mu-=r.direction[1];nm+=r.nm
  }
  near(mu/n,2/3,.01);near(nm/n,600,.006)
})
test('Xenon: validate two-column curves, bounds, user power and JSON schemas',()=>{
  const angle=readXeCurve('Angle,I\n0,0\n90,1\n180,0','angle')
  const spectrum=readXeCurve('400\t1\n500\t2','spectrum')
  const p=xe({angle,spectrum,flux:400})
  assert.deepEqual(readXeJSON(xeJSON(p)),p)
  assert.throws(()=>readXeJSON('{"schema":"LensGrid/1"}'))
  assert.throws(()=>readJSON(xeJSON(p)))
  for(const input of ['0,1\n90,2','0,1\n0,2\n180,1','0,0\n180,0','0,-1\n180,1','0,,1\n180,1','0,1\n180,Infinity'])assert.throws(()=>readXeCurve(input,'angle'))
  for(const bad of [{flux:6000},{diameter:0},{count:500001},{count:1.2},{flux:0},{angle:[]},{x:NaN},{shape:'<svg>'},{axis:'__proto__'}])assert.ok(Object.keys(xeErrors(xe(bad))).length)
})
test('Xenon: RDF and CSV agree on positions, unit conversions and total optical power',()=>{
  for(const flux of [null,10]){
    const p=xe({count:2050,x:10,y:-5,z:600,flux})
    const txt=[...xeFile(p)].join('').trim().split('\r\n')
    const csv=[...xeFile(p,true)].join('').trim().split('\r\n').slice(1)
    assert.equal(txt.at(-1),'LT_ENDOFDATA')
    assert.ok(txt.includes('LT_LENGTH_UNITS: micrometers'))
    near(+txt.find(s=>s.startsWith('LT_RADIANT_FLUX:')).split(' ')[1],flux??1)
    const rows=txt.slice(txt.indexOf('LT_STARTOFDATA')+1,-1)
    assert.equal(rows.length,p.count);assert.equal(csv.length,p.count)
    let total=0,watts=0
    rows.forEach((s,i)=>{
      const d=s.split(' ').map(Number),c=csv[i].split(',').map(Number)
      assert.equal(d.length,8);assert.ok(d.every(Number.isFinite))
      for(let j=0;j<8;j++)near(d[j],j<3?c[j]*1000:c[j])
      near(d[7],550);near(Math.hypot(...d.slice(3,6)),1);near(c[9],flux===null?1:0)
      total+=d[6];watts+=c[8]
    })
    near(total,1);near(watts,flux??1)
  }
})
test('Xenon: previews with monochrome and tabulated data contain finite coordinates',()=>{
  for(const p of [xe({}),xe({angle:[[0,0],[45,1],[180,0]],spectrum:[[450,1],[500,0]],shape:'cylinder'})]){
    for(const f of [xeVolumeSVG,xePolarSVG,xeSpectrumSVG])assert.doesNotMatch(f(p,640,300,true),/Infinity|NaN|undefined/)
  }
})
test('Xenon: sphere ignores an incomplete previous length and exports the actual diameter',()=>{
  const p=xe({shape:'sphere',length:NaN,diameter:2})
  assert.deepEqual(xeErrors(p),{})
  const data=xeJSON(p)
  near(JSON.parse(data).inputs.length,2)
  near(readXeJSON(data).length,2)
  assert.ok(xeErrors({...p,shape:'ellipsoid'}).length)
})

import {xeSampleText,xeSampleMesh,readXeMesh,xeMeshInfo,xeMeshText,xeAnglePoints} from './src/apod.mjs'
import {createHash} from 'node:crypto'
test('SPHEREMESH: the exact supplied sample is preserved, with 72 polar bins',()=>{
  assert.equal(createHash('sha256').update(xeSampleText).digest('hex'),'8e466e075b989f8d641ed3094268b79fff2585150d6cdad9fba73ede8b563a07')
  const m=readXeCurve(xeSampleText,'angle',{name:'xenon(1).txt'})
  assert.deepEqual(m,xeDefaults.angle)
  assert.equal(m.values.length,72)
  assert.equal(m.values.filter(v=>v>0).length,45)
  assert.equal(m.values.indexOf(1),53)
  assert.equal(xeMeshInfo(m).peak,'45°–47.5°')
  assert.equal(xeMeshInfo(m).step,'2.5°')
  const p=readXeJSON(xeJSON(xe({angle:m})))
  assert.deepEqual(p.angle,m)
  assert.deepEqual(xeSampler(p)(),xeSampler(xeDefaults)())
  assert.match(xePolarSVG(p,620,310),/path/)
  assert.doesNotMatch(xePolarSVG(p,620,310),/NaN|undefined|Infinity/)
})
test('SPHEREMESH: every power bin in the exported file follows the file intensity times solid angle',()=>{
  const N=100000,counts=Array(72).fill(0)
  const expected=xeSampleMesh.values.slice().reverse().map((v,i)=>v*(Math.cos(i*Math.PI/72)-Math.cos((i+1)*Math.PI/72)))
  const sum=expected.reduce((a,b)=>a+b,0)
  let total=0
  for(const block of xeFile(xe({count:N,axis:'-X'}))){
    if(!/^[-\d]/.test(block))continue
    for(const row of block.trim().split('\r\n')){
      const d=row.split(' ').map(Number),i=Math.floor(Math.acos(-d[3])*72/Math.PI)
      counts[i]++
      total+=d[6]
    }
  }
  near(total,1)
  assert.equal(counts.reduce((a,b)=>a+b),N)
  for(let i=0;i<72;i++){
    const f=expected[i]/sum
    if(!f)assert.equal(counts[i],0)
    else assert.ok(Math.abs(counts[i]-N*f)<5*Math.sqrt(N*f*(1-f)),'bin '+i)
  }
})
test('SPHEREMESH: header, whitespace, angle range, ordering and interval versus endpoint conventions',()=>{
  const mesh=readXeMesh('\uFEFF # fixture\n  SPHEREMESH : 1 3 0 0 360 90\r\n1.0D+0\t0 0\n')
  assert.deepEqual(readXeMesh(xeMeshText(mesh)),mesh)
  assert.equal(xeMeshInfo(mesh).peak,'60°–90°')
  for(const order of ['descending','ascending']){
    const p=xe({angle:{...mesh,order}})
    const next=xeSampler(p)
    for(let i=0;i<1000;i++){
      const theta=Math.acos(next().direction[2])*180/Math.PI
      assert.ok(order==='ascending'?theta<=30:theta>=60&&theta<=90)
    }
  }
  const nodes={...mesh,mode:'nodes'}
  assert.deepEqual(xeAnglePoints(nodes),[[0,0],[45,0],[90,1],[90,0],[180,0]])
  assert.equal(xeMeshInfo({...xeSampleMesh,order:'ascending'}).peak,'132.5°–135°')
  assert.ok(xeMeshInfo({...xeSampleMesh,mode:'nodes'}).peak.startsWith('45.63'))
  assert.deepEqual(readXeJSON(xeJSON(xe({angle:null}))).angle,null)
})
test('SPHEREMESH: malformed and unsupported files fail without an isotropic fallback',()=>{
  for(const data of ['1 3 0 0 360 180\n1\n0','1 1 0 0 360 180\n1 2','1 2 0 0 180 180\n1 1','2 2 0 0 360 180\n1 1\n1 1','1 2 0 0 360 180\n0 0','1 2 0 0 360 180\n1 -1','1 2 0 0 360 180\n1 NaN','1 2 0 90 360 20\n1 1','1 2 0 0 360\n1 1']){
    assert.throws(()=>readXeCurve('spheremesh: '+data,'angle'))
  }
  assert.throws(()=>readXeCurve(xeSampleText,'spectrum'))
  assert.throws(()=>xeSampler(xe({angle:{...xeSampleMesh,order:'unknown'}})))
  assert.throws(()=>readXeJSON(JSON.stringify({schema:'LensGrid/Xenon/1',inputs:xe({angle:{...xeSampleMesh,values:[null,1]}})})))
})

import {xeComposite,xePolarAxis,xeArcModel} from './src/xenon.mjs'
import {arcDefaults,arcPlan} from './src/arc.mjs'
const arcXe=(over={},arc={})=>({...xeComposite,...over,arc:{...arcDefaults,...arc}})
test('Arc: paper geometry, closed surfaces, areas, powers and world-space reference',()=>{
  const p=arcXe({x:-12,y:3,z:9,axis:'-X',flux:175,count:350})
  const model=JSON.parse(xeJSON(p)).model
  assert.equal(model.spatial,'nested_emitting_surfaces')
  assert.equal(model.volume_mm3,undefined)
  assert.deepEqual(model.cathode_mm,[-12,3,9])
  assert.deepEqual(model.anode_mm,[-22,3,9])
  assert.equal(model.polarZero,'+X')
  assert.deepEqual(model.sources.map(q=>q.center_mm),[[-12.7,3,9],[-13.75,3,9],[-15,3,9]])
  assert.deepEqual(model.sources.map(q=>[q.radius_mm,q.height_mm,q.count]),[[.25,null,20],[1,3.5,230],[1.25,6,100]])
  model.sources.forEach((q,i)=>{
    near(q.power_W,[10,115,50][i])
    near(q.area_mm2,Math.PI*[.25,9,18.125][i])
  })
  near(model.sources[0].fraction+model.sources[1].fraction,5/7)
  assert.deepEqual(readXeJSON(xeJSON(p)),p)
  const q=arcXe({axis:'-Y',z:4},{gap:12,spotR:.35,coreR:1.1,coreH:4,outerH:8,outerP:0})
  assert.deepEqual(readXeJSON(xeJSON(q)),q)
  near(xeArcModel(q).sources[0].center_mm[1],-.84)
  assert.equal(xeArcModel(q).sources[2].count,0)
  assert.equal(readXeJSON(readFileSync('examples/xenon-normalized-100.json','utf8')).shape,'ellipsoid')
})
test('Arc: positions on sphere, wall and end caps, outward rays on six axes',()=>{
  for(const axis of ['+X','-X','+Y','-Y','+Z','-Z']){
    const p=arcXe({axis,count:5000,x:-30,y:6,z:99}),next=xeSampler(p)
    const ax='XYZ'.indexOf(axis[1]),sgn=axis[0]==='+'?1:-1
    const pos=[p.x,p.y,p.z],seen=new Set()
    for(let i=0;i<p.count;i++){
      const q=next(),v=q.pos.map((s,k)=>s-pos[k]),d=q.direction.slice()
      const z=sgn*v.splice(ax,1)[0],mu=sgn*d.splice(ax,1)[0]
      near(z,q.local[2]);near(Math.hypot(...q.direction),1)
      const rho=Math.hypot(...v),dot=v[0]*d[0]+v[1]*d[1]
      if(q.source==='spot'){
        near(Math.hypot(rho,z-.7),.25)
        assert.ok(dot+(z-.7)*mu>=-1e-9)
        seen.add(q.source)
      }else{
        const r=p.arc[q.source+'R'],h=p.arc[q.source+'H']
        assert.ok(z>=-1e-9&&z<=h+1e-9&&rho<=r+1e-9)
        if(z===0||z===h){
          assert.ok(z===0?mu<=0:mu>=0)
          seen.add(q.source+z)
        }else{near(rho,r);assert.ok(dot>=-1e-9);seen.add(q.source+'wall')}
      }
    }
    assert.equal(seen.size,7)
  }
})
test('Arc: per-source 72-bin distribution retains the supplied SPHEREMESH including angles beyond the paper range',()=>{
  const p=arcXe({count:175000}),next=xeSampler(p)
  const bins=Object.fromEntries(arcPlan(p).map(q=>[q.id,new Array(72).fill(0)]))
  const expected=p.angle.values.slice().reverse().map((v,i)=>v*(Math.cos(i*Math.PI/72)-Math.cos((i+1)*Math.PI/72)))
  const sum=expected.reduce((a,b)=>a+b)
  for(let i=0;i<p.count;i++){
    const r=next(),j=Math.floor(Math.acos(-r.direction[2])*72/Math.PI)
    bins[r.source][j]++
  }
  for(const q of arcPlan(p)){
    let chi=0
    for(const [j,n] of bins[q.id].entries()){
      const m=q.count*expected[j]/sum
      if(m===0)assert.equal(n,0)
      else chi+=(n-m)**2/m
    }
    assert.ok(chi<100)
    assert.ok(bins[q.id][10]>0&&bins[q.id][53]>0)
  }
})
test('Arc: custom angular cutoffs and wavelength distribution reach all components',()=>{
  for(const axis of ['+X','-X','+Y','-Y','+Z','-Z']){
    const p=arcXe({axis,angle:readXeCurve('spheremesh: 1 2 0 0 360 40\n0 1','angle'),spectrum:[[420,0],[480,1]],count:700})
    const next=xeSampler(p),sgn=axis[0]==='+'?-1:1
    assert.equal(xePolarAxis(p),(sgn<0?'-':'+')+axis[1])
    for(let i=0;i<p.count;i++){
      const q=next()
      assert.ok(q.direction['XYZ'.indexOf(axis[1])]*sgn>=Math.cos(20*Math.PI/180))
      assert.ok(q.nm>=420&&q.nm<=480)
    }
  }
})
test('Arc: emitted power conservation and source IDs for arbitrary, small and unequal quotas',()=>{
  for(const [count,weights] of [[3,[1,11.5,5]],[2,[0,2,5]],[1,[1,0,0]],[35,[1,11.5,5]],[101,[.0005,4,5]],[2211,[7,2,1]]]){
    const [spotP,coreP,outerP]=weights,p=arcXe({count,flux:count%2?null:500},{spotP,coreP,outerP})
    const csv=[...xeFile(p,true)].join('').trim().split('\r\n')
    const rdf=[...xeFile(p)].join('').trim().split('\r\n')
    assert.ok(csv.shift().endsWith('normalized,source'))
    assert.equal(csv.length,count)
    assert.ok(rdf.find(s=>s.includes('polar zero -Z')))
    const start=rdf.indexOf('LT_STARTOFDATA')+1
    const totals={spot:0,core:0,outer:0}
    for(const [i,s] of csv.entries()){
      const v=s.split(','),line=rdf[start+i].split(' ').map(Number)
      assert.equal(line.length,8)
      for(let k=0;k<8;k++)near(line[k],Number(v[k])*(k<3?1000:1))
      totals[v[10]]+=Number(v[8])
      near(line[6]*(p.flux??1),Number(v[8]))
    }
    for(const [i,v] of Object.values(totals).entries())near(v,(p.flux??1)*weights[i]/weights.reduce((a,b)=>a+b))
  }
})
test('Arc: invalid nesting, malformed inputs, impossible allocation and zero total power are rejected',()=>{
  for(const bad of [{gap:3},{gap:90},{coreH:6},{coreR:1.26},{spotR:.9},{spotP:-1},{outerP:Infinity},{spotP:0,coreP:0,outerP:0},{outerH:null},{coreR:NaN},{spotR:undefined}]){
    const p=arcXe({},bad)
    assert.throws(()=>xeSampler(p))
    assert.throws(()=>readXeJSON(JSON.stringify({schema:'LensGrid/Xenon/1',inputs:p})))
  }
  assert.throws(()=>xeJSON(arcXe({count:2})))
  assert.throws(()=>xeSampler({...xeComposite,arc:null}))
})
test('Arc: annotated views, narrow screens, zero power regions and angle labels',()=>{
  for(const [w,h] of [[324,198],[540,230],[920,400],[1536,870]]){
    const p=arcXe({axis:'-Y'},{coreP:0})
    const svg=xeVolumeSVG(p,w,h,true)
    assert.match(svg,/阴极斑/)
    assert.match(svg,/小圆柱 3.5 mm/)
    assert.match(svg,/核心区 0%/)
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
    assert.match(xePolarSVG(p,w,h),/0° = 阴极 \+Y/)
  }
})
test('Arc: bundled 350-ray example is reproducible from the downloadable settings',()=>{
  const p=readXeJSON(readFileSync('examples/xenon-composite-350.json','utf8'))
  assert.deepEqual(p,arcXe({count:350}))
  assert.equal(readFileSync('examples/xenon-composite-350.txt','utf8').replaceAll('\r\n','\n'),[...xeFile(p)].join('').replaceAll('\r\n','\n'))
})

import {isXeVL,isXeVLText} from './src/apod.mjs'
const vlFixture=(reverse=false)=>{
  const rows=Array.from({length:72},(_,i)=>[(178.75-2.5*i).toFixed(13),i===53?'1.0992':i===40?'6.25D-01':'0'].join('\t'))
  return '\uFEFFV \\ L\t180.0000000000000\r\n'+(reverse?rows.reverse():rows).join('\r\n')+'\r\n\t\r\n'
}
test('V-L: tabular polar centers override stale mesh controls and retain intensities above one',()=>{
  const text=vlFixture()
  assert.ok(isXeVLText(text))
  const m=readXeCurve(text,'angle',{name:'example.txt',mode:'nodes',order:'ascending'})
  assert.ok(isXeVL(m))
  assert.deepEqual([m.vlAzimuth,m.mode,m.order,m.lo,m.hi,m.values.length],[180,'bins','descending',0,180,72])
  assert.deepEqual([m.values[53],m.values[40]],[1.0992,.625])
  const info=xeMeshInfo(m)
  assert.deepEqual([info.center,info.peak,info.step],['46.25°','45°–47.5°','2.5°'])
  assert.deepEqual(readXeCurve(xeMeshText(m),'angle',{name:m.name}),m)
  assert.deepEqual(readXeJSON(xeJSON(arcXe({angle:m}))).angle,m)
  assert.doesNotMatch(xePolarSVG(arcXe({angle:m}),620,340),/NaN|undefined|Infinity/)
})
test('V-L: both orders give identical bin edges and emitted rays from all three surfaces',()=>{
  const a=readXeMesh(vlFixture()),b=readXeMesh(vlFixture(true))
  assert.equal(b.order,'ascending')
  assert.deepEqual(xeAnglePoints(a),xeAnglePoints(b))
  const left=xeSampler(arcXe({angle:a})),right=xeSampler(arcXe({angle:b}))
  const sources=new Set()
  for(let i=0;i<2100;i++){
    const ray=left()
    assert.deepEqual(ray,right())
    const theta=Math.acos(-ray.direction[2])*180/Math.PI
    assert.ok(theta>=45&&theta<47.5||theta>=77.5&&theta<80)
    sources.add(ray.source)
  }
  assert.equal(sources.size,3)
  assert.match([...xeFile(arcXe({angle:a,count:35}))].join(''),/V-L polar bin centers/)
})
test('V-L: invalid and multi-azimuth tables fail clearly, without altering other formats',()=>{
  const h='V \\ L\t180\n',data='135\t1\n45\t0'
  for(const t of [h,h+'135 1',h+'135 -1\n45 1',h+'135 0\n45 0',h+'135 1\n135 2',h+'135 0\n44 1',h+'135 1 2\n45 1 2',h+'135 x\n45 1','V \\ L\t0\t180\n'+data,'V \\ L\tNaN\n'+data,vlFixture().split('\r\n').slice(0,-3).join('\r\n')]){
    assert.throws(()=>readXeCurve(t,'angle'))
  }
  assert.throws(()=>readXeCurve(h+data,'spectrum'))
  const m=readXeMesh(h+data)
  for(const bad of [{vlAzimuth:'180'},{mode:'nodes'},{lo:1}]){
    assert.throws(()=>readXeJSON(JSON.stringify({schema:'LensGrid/Xenon/1',inputs:arcXe({angle:{...m,...bad}})})))
  }
  assert.deepEqual(readXeCurve('0,1\n90,0.1\n180,0','angle'),[[0,1],[90,.1],[180,0]])
  assert.deepEqual(readXeMesh(xeSampleText,{name:xeSampleMesh.name}),xeSampleMesh)
})

import {mirrorDefaults,solveMirror,mirrorInputs,mirrorSag,mirrorPoint,mirrorProfile,mirrorJSON,readMirrorJSON,mirrorBounce,mirrorTrace} from './src/mirror.mjs'
import {mirrorSTEP} from './src/mistep.mjs'
const mirrorCase=(over={},lamp=xeComposite)=>solveMirror({...mirrorDefaults,...over},lamp)
test('Mirror: both left caps are at F1 on all six signed axes after translation and refocusing',()=>{
  for(const axis of ['+X','-X','+Y','-Y','+Z','-Z']){
    const lamp=arcXe({x:12.5,y:-8,z:35,axis},{gap:12})
    const dir=[...'XYZ'].map(k=>k===axis[1]?(axis[0]==='+'?1:-1):0)
    const at=t=>[lamp.x,lamp.y,lamp.z].map((v,i)=>v+dir[i]*t)
    for(const near of [20,31.5]){
      const {m}=mirrorCase({near},lamp)
      assert.deepEqual(m.vertex,at(-near))
      assert.deepEqual(m.left,m.f1)
      assert.deepEqual(m.left,at(0))
      assert.deepEqual(m.f2,at(680-near))
      assert.deepEqual(m.spot,at(.84))
      for(const part of xeArcModel(lamp).sources){
        if(part.id==='spot')assert.deepEqual(part.center_mm,m.spot)
        else assert.deepEqual(part.center_mm.map((v,i)=>v-dir[i]*part.height_mm/2),m.f1)
      }
      const sample=xeSampler(lamp)
      for(let j=0;j<100;j++){
        const r=sample()
        assert.deepEqual(mirrorPoint(m,...r.local),r.pos)
      }
    }
  }
})
test('Mirror: focal distances, conic parameters and truncated near-branch sag agree',()=>{
  const {m}=mirrorCase()
  near(m.a,350);near(m.c,330);near(m.b*m.b,13600);near(m.R,13600/350)
  near(m.K,-((330/350)**2))
  near(m.mag,34);near(m.spacing,660)
  const other=mirrorCase(mirrorInputs({...m,mode:'conic'})).m
  for(const k of ['near','far','a','b','c','depth','spacing','omega'])near(other[k],m[k])
  for(let j=0;j<=80;j++){
    const r=m.ro*j/80,z=mirrorSag(m,r)
    near((z-m.a)**2/m.a**2+r*r/m.b**2,1)
    near(Math.hypot(z-m.near,r)+Math.hypot(z-m.far,r),2*m.a)
  }
  const conic=mirrorCase({mode:'conic',R:40.4482453553,K:-.7614376564}).m
  near(conic.e,Math.sqrt(.7614376564))
  near(conic.near*conic.far/conic.a,conic.R)
})
test('Mirror: 3D specular reflection takes F1 to F2 at the rim and throughout the aperture',()=>{
  const {m}=mirrorCase()
  for(const r of [m.ri,30,50,65,m.ro]){
    for(const phi of [0,.65,2.7,4.2]){
      const v=[Math.cos(phi)*r,Math.sin(phi)*r,mirrorSag(m,r)-m.near]
      const ray=mirrorBounce(m,[0,0,0],v.map(x=>x/Math.hypot(...v)))
      for(let k=0;k<3;k++)near(ray.hit[k],v[k])
      near(Math.hypot(...ray.out),1);near(Math.hypot(...ray.xy),0)
    }
  }
  for(const v of [[0,0,1],[0,0,-1],[.1,0,-1],[.01,0,1]])assert.equal(mirrorBounce(m,[0,0,0],v),null)
  const closed=mirrorCase({hole:0}).m
  near(mirrorBounce(closed,[0,0,0],[0,0,-1]).hit[2],-20)
})
test('Mirror: reject invalid apertures, hyperbolas, contact, degenerate foci and single lamps',()=>{
  for(const bad of [{near:0},{near:680},{far:0},{hole:-1},{diameter:240},{hole:150},{rho:101},
    {thickness:NaN},{mode:'conic',K:0,R:40},{mode:'conic',K:-1,R:40},{mode:'conic',K:-2,R:40},
    {near:2,far:7,hole:0,diameter:6},{diameter:1,hole:0},{mode:'unrecognized'}]){
    assert.equal(mirrorCase(bad).m,undefined,JSON.stringify(bad))
  }
  assert.ok(mirrorCase({},xeDefaults).errs.lamp)
  assert.ok(mirrorCase({hole:0}).m)
})
test('Mirror: profile CSV expresses world coordinates and unit normals from the theoretical vertex',()=>{
  const {m}=mirrorCase({},arcXe({axis:'-Y',y:17.25}))
  const rows=mirrorProfile(m).trim().split('\r\n')
  assert.equal(rows.length,258)
  const nums=i=>rows[i].split(',').map(Number)
  near(nums(1)[0],22.5);near(nums(257)[0],75)
  for(const i of [1,120,257]){
    const [r,z,back,x,y,Z,nx,ny,nz]=nums(i)
    near(z-back,3);near(x,r);near(y,17.25+20-z);near(Z,0)
    near(Math.hypot(nx,ny,nz),1)
    near(nx-ny*r/(m.R-m.g*z),0)
  }
})
test('Mirror: recover combined settings and V-L distribution, ignore stale coordinates on import',()=>{
  const lamp=arcXe({angle:readXeMesh(vlFixture()),axis:'-Z',x:3,z:77})
  const parsed=JSON.parse(mirrorJSON(mirrorDefaults,lamp))
  assert.deepEqual(parsed.geometry.F1,parsed.geometry.cylinderLeftCenter)
  assert.deepEqual(parsed.geometry.F1,parsed.xenon.model.cathode_mm)
  parsed.geometry.F1=[65,8,22]
  const {p,lamp:loaded}=readMirrorJSON(JSON.stringify(parsed))
  assert.deepEqual(p,mirrorDefaults);assert.deepEqual(loaded,lamp)
  assert.deepEqual(solveMirror(p,loaded).m.f1,[3,0,77])
  parsed.inputs.rho=-1
  assert.throws(()=>readMirrorJSON(JSON.stringify(parsed)))
  assert.throws(()=>readMirrorJSON(xeJSON(lamp)))
})
test('Mirror: actual weighted rays, directional apodization, no direct light and reflectivity limits',()=>{
  const lamp=arcXe({count:2000,angle:readXeMesh(vlFixture())})
  const {m}=mirrorCase({},lamp)
  const a=mirrorTrace(m,lamp)
  assert.ok(a.hitCount>0&&a.hitCount<a.count&&a.r80>0)
  near(a.intercepted*.86,a.planeFraction)
  const b=arcXe({...lamp,axis:'-X',x:100,y:80})
  assert.deepEqual(mirrorTrace(mirrorCase({},b).m,b),a)
  const black=mirrorTrace({...m,rho:0},lamp)
  near(black.intercepted,a.intercepted);near(black.planeFraction,0);assert.equal(black.r80,null)
  const forward=arcXe({angle:[[0,0],[179,0],[180,1]],count:300})
  assert.equal(mirrorTrace(m,forward).hitCount,0)
  const large=arcXe({count:500000})
  assert.equal(mirrorTrace(m,large).count,20000)
})
test('Mirror: analytic STEP bodies, through hole, and self-contained references',()=>{
  for(const hole of [0,45]){
    const {m}=mirrorCase({hole})
    for(const assembly of [true,false]){
      const file=mirrorSTEP(m,xeComposite,assembly)
      assert.equal(file.match(/MANIFOLD_SOLID_BREP/g).length,assembly?4:1)
      assert.equal(file.match(/SURFACE_OF_REVOLUTION/g).length,2)
      assert.equal(file.match(/CYLINDRICAL_SURFACE/g).length,(assembly?2:0)+(hole?2:1))
      assert.equal(file.includes('SPHERICAL_SURFACE'),assembly)
      const defs=new Set([...file.matchAll(/^(#\d+) = /gm)].map(q=>q[1]))
      for(const id of file.match(/#\d+/g))assert.ok(defs.has(id))
      assert.doesNotMatch(file,/NaN|undefined|Infinity/)
    }
  }
})
test('Mirror: reproducible example model and two STEP exports',()=>{
  const {p,lamp}=readMirrorJSON(readFileSync('examples/ellipsoid.json','utf8'))
  assert.deepEqual(p,mirrorDefaults)
  const {m}=solveMirror(p,lamp)
  const canonical=s=>s.replace(/^FILE_NAME.*$/m,'').replaceAll('\r\n','\n')
  for(const [name,assembly] of [['assembly',true],['reflector',false]]){
    assert.equal(canonical(readFileSync('examples/ellipsoid-'+name+'.step','utf8')),canonical(mirrorSTEP(m,lamp,assembly)))
  }
})

import {mirrorSurface,editMirrorValue,adjustMirrorFocus} from './src/mirror.mjs'
test('Independent f1 and f2 edits preserve the left cap and move the correct features',()=>{
  const lamp=arcXe({axis:'-X',x:12.5,y:15,z:16})
  const one=editMirrorValue(mirrorDefaults,'near',25)
  assert.equal(one.far,680)
  const a=solveMirror(one,lamp).m
  assert.deepEqual(a.left,[12.5,15,16])
  assert.deepEqual(a.vertex,[37.5,15,16])
  assert.deepEqual(a.f2,[-642.5,15,16])
  const two=editMirrorValue(one,'far',725.5)
  const b=solveMirror(two,lamp).m
  assert.equal(two.near,25)
  assert.deepEqual(b.f1,a.left)
  assert.deepEqual(b.vertex,a.vertex)
  assert.deepEqual(b.f2,[-688,15,16])
  near(b.R,2*25*725.5/750.5)
  near(b.K,-(((725.5-25)/750.5)**2))
  assert.deepEqual(readMirrorJSON(mirrorJSON(two,lamp)).p,two)
})
test('Mirror foci and conic fields convert both ways even while the aperture is invalid',()=>{
  const a=editMirrorValue({...mirrorDefaults,diameter:500},'R',40)
  assert.equal(a.mode,'conic')
  assert.equal('near' in a,false)
  near(a.K,mirrorSurface(mirrorDefaults).K)
  const b=editMirrorValue(a,'K',-.64)
  near(mirrorSurface(b).near,40/1.8)
  near(mirrorSurface(b).far,200)
  assert.ok(solveMirror(b,xeComposite).errs.diameter)
  const c=editMirrorValue(b,'near',24)
  assert.equal(c.mode,'foci')
  assert.equal('K' in c,false)
  near(c.far,200)
  const d=editMirrorValue(c,'diameter',100)
  const {m}=solveMirror(d,xeComposite)
  near(m.near,24);near(m.far,200)
  near(m.spacing,176)
  assert.deepEqual(m.left,m.f1)
})
test('Focus steppers use the selected increments, do not drift, and recover from invalid input',()=>{
  let p=mirrorDefaults
  for(let i=0;i<10;i++)p=adjustMirrorFocus(p,'near',.1)
  assert.equal(p.near,21);assert.equal(p.far,680)
  for(const inc of [1,5,10])p=adjustMirrorFocus(p,'far',-inc)
  assert.equal(p.far,664)
  const empty=editMirrorValue(p,'near',NaN)
  assert.equal(adjustMirrorFocus(empty,'near',1),empty)
  assert.deepEqual(mirrorSurface(empty),{})
  assert.ok(solveMirror(empty,xeComposite).errs.near)
  const equal=editMirrorValue(empty,'near',664)
  assert.ok(solveMirror(equal,xeComposite).errs.far)
  assert.ok(solveMirror(adjustMirrorFocus(equal,'near',-10),xeComposite).m)
  const conic=mirrorInputs({...mirrorSurface(p),...p,mode:'conic'})
  const q=adjustMirrorFocus(conic,'far',.1)
  near(q.near,21);near(q.far,664.1)
  assert.equal(q.mode,'foci')
})

import {ltFolder,ltPlan} from './src/ltmacro.mjs'
import {ltDownloadBlob} from './src/ltpackage.mjs'
import {crc32} from 'node:zlib'
const ltFixture=(opts={})=>ltPlan({lamp:arcXe({count:350}),tag:'test01',...opts})
const ltScript=(plan,inline=true)=>[...plan.macro(inline)].join('')
const ltEmbedded=(script,key)=>{
  const lines=script.split('OPEN '+key+'$ FOR APPEND AS #1\r\n')[1].split('END IF\r\n')[1].split('CLOSE #1')[0]
  return [...lines.matchAll(/PRINT #1, "([^"]*)"(;?)\r\n/g)].map(([,s,end])=>s+(end?'':'\r\n')).join('')
}
const ltCanonical=s=>s.replace(/^FILE_NAME.*$/m,'').replaceAll('\r\n','\n')
test('LT macro: emitted source data matches the selected shape, power, angle and spectrum byte-for-byte',()=>{
  const mesh=readXeMesh(vlFixture(),{name:'untrusted file name.txt'})
  for(const shape of ['composite','cylinder','ellipsoid','sphere']){
    const lamp=arcXe({shape,angle:mesh,spectrum:[[405,.2],[450,2],[690,0]],axis:'-Y',z:45,x:-6,flux:37,count:91})
    const plan=ltFixture({lamp}),s=ltScript(plan)
    assert.equal(ltEmbedded(s,'RayFile'),[...xeFile(lamp)].join(''))
    assert.match(s,/RayDataSource .*LTSTR\$\(RayFile\$\)/)
    assert.match(s,/XYZ 0,0,0 XYZ 0,0,1 XYZ 0,1,0/)
    assert.doesNotMatch(s,/untrusted file|ImportSTEP|MirrorFile|BeginAllSimulations/)
    assert.equal(plan.files.length,1)
  }
})
test('LT macro: embedded ASCII has short records, no bare line breaks or shell operations',()=>{
  const s=ltScript(ltFixture({mirror:mirrorDefaults,includeLamp:true}))
  assert.doesNotMatch(s,/[^\x20-\x7e\r\n]|(?<!\r)\n|\r(?!\n)|\b(SYSTEM|KILL|SHELL)\b/i)
  assert.ok(s.split('\r\n').every(line=>line.length<230))
  assert.equal(s.match(/^IF LOF\(1\) <> 0 THEN/gm).length,2)
  assert.equal(s.match(/^OPEN .* FOR APPEND AS #1/gm).length,2)
  assert.match(s,/normalized/)
  assert.equal(ltEmbedded(s,'RayFile').replaceAll('\r\n','\n'),readFileSync('examples/xenon-composite-350.txt','utf8').replaceAll('\r\n','\n'))
})
test('LT macro: six axes, revised f1 and f2, vertex, aperture and co-located lamp',()=>{
  for(const axis of ['+X','-X','+Y','-Y','+Z','-Z']){
    const lamp=arcXe({axis,x:18,y:-2,z:9,count:52})
    const mirror={...mirrorDefaults,near:29,far:713,thickness:4,hole:axis[0]==='+'?43:0,rho:79.5}
    const {m}=solveMirror(mirror,lamp)
    const text=ltScript(ltFixture({lamp,mirror,includeLamp:true}))
    for(const point of [m.f1,m.f2,m.vertex])assert.ok(text.includes('Point XYZ '+point.join(',')))
    assert.equal(text.includes('Hole rim'),mirror.hole!==0)
    assert.match(text,/79\.5 percent/)
    const step=ltEmbedded(text,'MirrorFile')
    assert.equal(ltCanonical(step),ltCanonical(mirrorSTEP(m,lamp,false)))
    assert.equal(step.match(/MANIFOLD_SOLID_BREP/g).length,1)
    assert.equal(ltEmbedded(text,'RayFile'),[...xeFile(lamp)].join(''))
  }
})
test('LT macro: mirror-only, R/K and manual STEP options stay independent of ray export',()=>{
  const mirror=mirrorInputs({...mirrorDefaults,...mirrorSurface(mirrorDefaults),mode:'conic'})
  const s=ltScript(ltFixture({mirror,autoStep:false}))
  assert.match(s,/File > Import > STEP/)
  assert.match(s,/Point XYZ 0,0,660/)
  assert.doesNotMatch(s,/ImportSTEP|RayFile|RayDataSource|LT_RDF_VERSION/)
  const other=ltScript(ltFixture({mirror,points:false}),false)
  assert.match(other,/ImportSTEP .*LTSTR\$\(MirrorFile\$\)/)
  assert.doesNotMatch(other,/Point XYZ|PRINT #1|FOR APPEND|RayFile/)
  assert.throws(()=>ltFixture({mirror,autoStep:false,points:false}))
})
test('LT macro: reject invalid geometry, unsafe filenames and command injection',()=>{
  assert.equal(ltFolder('E:/My projects/LT9/'),'E:\\My projects\\LT9')
  for(const folder of ['', 'relative','D:\\x\\..','D:\\file\\CON','C:\\x"','D:\\p\nEND','D:\\top&bottom','D:\\a\\','D:\\x\\A.','D:\\数据','\\\\host\\a']){
    if(folder==='D:\\a\\')assert.equal(ltFolder(folder),'D:\\a')
    else assert.throws(()=>ltFixture({folder}))
  }
  assert.throws(()=>ltFixture({tag:'bad"\nEND'}))
  assert.throws(()=>ltFixture({lamp:arcXe({flux:-1})}))
  assert.throws(()=>ltFixture({lamp:arcXe({axis:'-Z"\nEND'})}))
  assert.throws(()=>ltFixture({mirror:{...mirrorDefaults,hole:151}}))
  assert.throws(()=>ltFixture({mirror:{...mirrorDefaults,near:700}}))
})
test('LT ZIP: central directory, offsets, CRC and paired files match the same design',async()=>{
  for(const options of [{},{mirror:mirrorDefaults},{mirror:mirrorDefaults,includeLamp:true}]){
    const plan=ltFixture(options)
    const single=await ltDownloadBlob(plan,false)
    assert.match(await single.text(),/FOR APPEND/)
    const bytes=Buffer.from(await (await ltDownloadBlob(plan,true)).arrayBuffer())
    const u32=i=>bytes.readUInt32LE(i),u16=i=>bytes.readUInt16LE(i)
    const end=bytes.length-22
    assert.equal(u32(end),0x06054b50)
    assert.equal(u16(end+10),plan.files.length+1)
    let central=u32(end+16),pos=0
    const entries=[[plan.stem+'.ltb',ltScript(plan,false)],...plan.files.map(f=>[f.name,[...f.chunks()].join('')])]
    for(const [name,contents] of entries){
      assert.equal(u32(central),0x02014b50)
      assert.equal(u32(central+42),pos)
      assert.equal(u32(pos),0x04034b50)
      assert.equal(u16(pos+8),0)
      const start=pos+30+u16(pos+26),stop=start+u32(pos+18)
      assert.equal(bytes.toString('ascii',pos+30,start),name)
      assert.equal(bytes.toString('ascii',central+46,central+46+u16(central+28)),name)
      assert.equal(crc32(bytes.subarray(start,stop)),u32(pos+14))
      assert.equal(u32(central+16),u32(pos+14))
      assert.equal(ltCanonical(bytes.toString('ascii',start,stop)),ltCanonical(contents))
      if(name.endsWith('.ltb'))assert.doesNotMatch(contents,/PRINT #1|FOR APPEND/)
      else assert.ok(entries[0][1].includes(name))
      pos=stop;central+=46+u16(central+28)
    }
    assert.equal(pos,u32(end+16))
    assert.equal(central,end)
  }
})
test('LT published macros match standalone exports with the demo data',()=>{
  for(const mirror of [null,mirrorDefaults]){
    const plan=ltFixture({mirror,tag:'demo350'})
    const sample=readFileSync('examples/'+plan.stem+'.ltb','utf8')
    const comparable=s=>s.replace(/^PRINT #1, "FILE_NAME.*$/gm,'').replaceAll('\r\n','\n')
    assert.equal(comparable(sample),comparable(ltScript(plan)))
  }
})
import {parseGrid,inspectGrid,decodeGrid,gridDemo,gridStats,gridProfile,gridCSV} from './src/grid.mjs'
const regionAll={shape:'full'}
const calibrated={kind:'matrix',width:20,height:40,unit:'W/m²'}
const handGrid=parseGrid('0,1\n2,3',calibrated)
test('Receiver: cell centres, zero, centroid, power and D80 by hand',()=>{
  const s=gridStats(handGrid,regionAll)
  assert.deepEqual(Array.from(handGrid.v),[2,3,0,1])
  assert.equal(s.n,4);assert.equal(s.zeros,1);assert.equal(s.missing,0)
  near(s.nu,100);near(s.avg,1.5);near(s.power,.0012);near(s.cx,5/3);near(s.cy,-20/3)
  near(s.offset,Math.hypot(5/3,20/3));near(s.d80,2*Math.hypot(20/3,10/3))
  const q=gridStats(handGrid,{...regionAll,omit:true})
  assert.equal(q.n,3);near(q.avg,2);near(q.nu,50);near(q.power,s.power);near(q.offset,s.offset)
  assert.deepEqual(Array.from(parseGrid('0 1\n2 3',{...calibrated,bottom:true}).v),[0,1,2,3])
})
test('Receiver: arbitrary column order, mm centres, D exponents, header units and missing coordinates',()=>{
  const text='\uFEFF# Receiver 1\r\nY [cm],Irradiance (mW/cm^2),X [cm]\r\n1,2D+0,0\r\n0,0,0\r\n0,4,1'
  const info=inspectGrid(text)
  assert.equal(info.guess,'xyz');assert.equal(info.coord,'cm');assert.equal(info.unit,'mW/cm²')
  const g=parseGrid(text)
  assert.deepEqual(Array.from(g.v),[0,40,20,NaN]);near(g.dx,10);near(g.dy,10)
  const s=gridStats(g,regionAll)
  near(s.power,.006);assert.equal(s.missing,1);assert.match(s.note,/缺失/)
  assert.throws(()=>parseGrid(text,{unit:'W/m²'}),/单位/)
  assert.throws(()=>parseGrid(text,{coord:'mm'}),/坐标单位/)
})
test('Receiver: matrix both axes reversed, rectangular cells, mixed missing values',()=>{
  const g=parseGrid('Y/X\t3\t1\t-1\n2\t5\t\t0\n-1\tNA\t10\t11',{coord:'mm',unit:'W/cm²'})
  assert.equal(g.nx,3);near(g.dx,2);near(g.dy,3);near(g.x0,-1);near(g.y0,-1)
  assert.deepEqual(Array.from(g.v),[110000,100000,NaN,0,NaN,50000])
  const a=parseGrid(',-5,5\n10,0,1\n-10,2,3',{coord:'mm',unit:'W/m²'})
  assert.deepEqual(a.v,handGrid.v)
})
test('Receiver: mm, m and flux conversions, non-radiometric values never imply watts',()=>{
  for(const [unit,k] of [['W/m²',1],['mW/cm²',10],['W/cm²',1e4],['W/mm²',1e6],['mW/mm²',1e3],['mW/m²',.001],['µW/cm²',.01]]){
    const g=parseGrid('X(m);Y(m);E('+unit+')\n0;0;1\n.001;0;1\n0;.001;1\n.001;.001;1')
    near(g.dx,1);near(gridStats(g,regionAll).power,k*4e-6)
  }
  for(const unit of ['lx','相对值']){
    const s=gridStats(parseGrid('1,2\n2,1',{...calibrated,unit}),regionAll)
    assert.equal(s.power,null);near(s.nu,100/3)
  }
})
test('Receiver: circular/rectangular centres on boundaries, clipping, no intersection',()=>{
  const g=parseGrid('1 2 3\n4 5 6\n7 8 9',{...calibrated,width:3,height:3})
  const r={shape:'circle',d:2,x:0,y:0}
  const s=gridStats(g,r)
  assert.equal(s.n,5);near(s.avg,5);near(s.min,2);near(s.max,8)
  assert.equal(gridStats(g,{...r,d:3}).p.outside,false)
  const t=gridStats(g,{shape:'rect',w:1,h:2,x:1,y:0})
  assert.equal(t.n,3);near(t.avg,6)
  const clipped=gridStats(g,{...r,x:1})
  assert.equal(clipped.n,4);assert.equal(clipped.p.outside,true)
  const empty=gridStats(g,{...r,x:10})
  assert.equal(empty.n,0);assert.equal(empty.power,null);assert.equal(empty.nu,null);assert.equal(empty.offset,null)
  assert.throws(()=>gridStats(g,{...r,d:-1}))
})
test('Receiver: zero-only vs missing-only selection, no fabricated ratios',()=>{
  const g=parseGrid('0 0\nNA NaN',calibrated)
  for(const omit of [true,false]){
    const s=gridStats(g,{shape:'full',omit})
    assert.equal(s.nu,null);assert.equal(s.d80,null);assert.equal(s.avg,omit?null:0)
    assert.equal(s.power,0);assert.equal(s.zeros,2);assert.equal(s.missing,2)
  }
  const s=gridStats(g,{shape:'rect',x:0,y:-10,w:20,h:10})
  assert.equal(s.power,null);assert.equal(s.n,0);assert.equal(s.total,2)
})
test('Receiver: profiles follow increasing coordinates, omit holes and average rings',()=>{
  const g=parseGrid('1 2 3\n0 5 6\n7 NA 9',{...calibrated,width:3,height:3})
  const {p}=gridStats(g,{shape:'full',omit:true})
  const list=mode=>gridProfile(g,p,mode).out.map(q=>q.e)
  assert.deepEqual(list('horizontal'),[null,5,6]);assert.deepEqual(list('vertical'),[null,5,2])
  assert.deepEqual(list('radial'),[5,28/6])
  const q=gridStats(g,{shape:'circle',d:6e9,x:2e9,y:0})
  assert.ok(gridProfile(g,q.p,'radial').out.length<10)
})
test('Receiver: reject ambiguous or invalid measurements and unrelated files',()=>{
  assert.throws(()=>parseGrid('0,0,1\n1,1,1',{coord:'mm',unit:'W/m²'}),/歧义/)
  assert.throws(()=>parseGrid('1,2\n3,4',{unit:'W/m²'}),/全宽/)
  assert.throws(()=>parseGrid('1,2\n3,4',{width:10,height:20}),/单位/)
  assert.throws(()=>parseGrid('LT_RDF_VERSION:2.0\n1 1 0\n0 0 1',calibrated),/光线/)
  for(const txt of ['1 2\n3 -1','1 2\nNA','1 2\n3 xxx','1 2\n3 Infinity','NA NA\nNA NA','1 2\n3 1e400']){
    assert.throws(()=>parseGrid(txt,calibrated))
  }
  const xyz={kind:'xyz',unit:'lx',coord:'mm'}
  assert.throws(()=>parseGrid('1 2 NA\n1 2 1\n2 3 1',xyz),/重复/)
  assert.throws(()=>parseGrid('1 1 0\n2 1 0\n4 2 0',xyz),/等间距/)
})
test('Receiver: UTF-16 input, CSV formula escaping, demo provenance, profile export',()=>{
  const t='X(mm)\tY(mm)\tE(W/m²)\r\n0\t0\t1\r\n1\t1\t2'
  const g=parseGrid(decodeGrid(Buffer.from('\uFEFF'+t,'utf16le')))
  g.name='=cmd,"x"'
  const groups=[g,gridDemo()].map(g=>({g,s:gridStats(g,regionAll)}))
  const csv=gridCSV(groups)
  assert.match(csv,/"'=cmd,""x"""/);assert.match(csv,/数学算例 · 非追迹/)
  assert.equal(csv.trim().split('\n').length,3)
  const profiles=gridCSV(groups,'profiles')
  for(const key of ['"X"','"Y"','"R"'])assert.ok(profiles.includes(key))
  assert.match(profiles,/数学算例/)
})
test('Receiver: sample file, blank first cell, protected axes and ray table rejection',async()=>{
  const {readFileSync}=await import('node:fs')
  const g=parseGrid(readFileSync(new URL('./examples/receiver-math.csv',import.meta.url),'utf8'))
  assert.deepEqual(g.v,handGrid.v)
  assert.equal(gridStats(g,regionAll).nu,100)
  assert.equal(inspectGrid(',2\n3,4').guess,'matrix')
  assert.throws(()=>parseGrid('Y/X,-1,1\n0,1,2,3\n1,1,1,1',{unit:'lx',coord:'mm'}),/不一致/)
  assert.throws(()=>parseGrid('x_mm,y_mm,z_mm,l,m,n,power_fraction,wavelength_nm\n0,0,0,0,1,0,1,400\n1,1,0,0,1,0,1,400',calibrated),/光线/)
})
