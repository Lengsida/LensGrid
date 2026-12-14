// Supplied example, kept separate from a user-selected file.
export const xeSampleText="spheremesh: 1 72 0 0 360 180\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0.6889\r\n0.6895\r\n0.6943\r\n0.6986\r\n0.7014\r\n0.7031\r\n0.7147\r\n0.7237\r\n0.7259\r\n0.7367\r\n0.7379\r\n0.7596\r\n0.7766\r\n0.7964\r\n0.8159\r\n0.8241\r\n0.8602\r\n0.8710\r\n0.8851\r\n0.8917\r\n0.9190\r\n0.9379\r\n0.9560\r\n0.9333\r\n0.9072\r\n0.8840\r\n0.8562\r\n0.8342\r\n0.8354\r\n0.8348\r\n0.8357\r\n0.8685\r\n0.9157\r\n0.9289\r\n0.9633\r\n0.9896\r\n1.0000\r\n0.9732\r\n0.9765\r\n0.7862\r\n0.6591\r\n0.5031\r\n0.4050\r\n0.4014\r\n0.4020\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0\r\n0"
const dec=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eEdD][+-]?\d+)?$/
const value=s=>dec.test(s)?Number(s.replace(/[dD]/,'e')):NaN
const clean=s=>s.replace(/^\uFEFF/,'').replace(/−/g,'-').replace(/(?:#|!|\/\/).*$/gm,'').trim()
const split=line=>line.trim().split(/[\s,，;；]+/)
export function isXeMesh(input){
  return !!input&&input.format==='spheremesh'
}
// V \ L tables carry one azimuth heading and one polar bin center per row.
// Use the same representation as a rotationally symmetric one-column mesh.
// Keep the original row direction and the numeric heading for JSON and editing.
const vlHeader=/^v[ \t]*[\\\/＼／][ \t]*l(?=[\s,，;；]|$)/i
export function isXeVL(m){
  return isXeMesh(m)&&Object.hasOwn(m,'vlAzimuth')
}
export function isXeVLText(raw){
  return vlHeader.test(clean(raw).split(/\r\n?|\n/).map(s=>s.trim()).find(s=>s&&!s.startsWith(';'))||'')
}
const centerAt=(i,n,order)=>(order==='descending'?n-i-.5:i+.5)*180/n
function readVL(lines,name){
  const fields=split(lines[0].replace(vlHeader,'').replace(/^[\s,，;；]+/,''))
  if(fields.length!==1)throw Error('V-L 表仅支持一个方位角和一列强度，请勿将多个方位角的强度合并')
  const vlAzimuth=value(fields[0])
  if(!Number.isFinite(vlAzimuth)||Math.abs(vlAzimuth)>360)throw Error('请核对 V-L 表头中的方位角')
  const n=lines.length-1
  if(n<2||n>10000)throw Error('V-L 表需提供 2 至 10000 行角度中心与相对强度')
  const rows=lines.slice(1).map((s,i)=>{
    const row=split(s).map(value)
    if(row.length!==2||!row.every(Number.isFinite))throw Error('V-L 数据第 '+(i+1)+' 行应为一个角度和一个强度')
    return row
  })
  const order=rows[0][0]>rows.at(-1)[0]?'descending':'ascending'
  for(const [i,[angle]] of rows.entries()){
    const expected=centerAt(i,n,order)
    if(Math.abs(angle-expected)>1e-6){
      throw Error('V-L 表应按同一方向列出 0° 至 180° 各等宽区间的中心。数据第 '+(i+1)+' 行应为 '+deg(expected)+'，请检查缺行、重复或角度顺序')
    }
  }
  const mesh={format:'spheremesh',vlAzimuth,name,order,mode:'bins',lo:0,hi:180,values:rows.map(row=>row[1])}
  checkXeMesh(mesh)
  return mesh
}
export function checkXeMesh(m){
  if(!isXeMesh(m)||!Array.isArray(m.values))throw Error('角度切趾数据格式无效')
  if(!['descending','ascending'].includes(m.order)||!['bins','nodes'].includes(m.mode))throw Error('请核对行序和角度划分')
  const {values,lo,hi}=m
  if(isXeVL(m)&&(!Number.isFinite(m.vlAzimuth)||Math.abs(m.vlAzimuth)>360||lo!==0||hi!==180||values.length<2||m.mode!=='bins'))throw Error('V-L 数据需为覆盖 0° 至 180° 的单列角度中心表')
  if(typeof m.name!=='string'||m.name.length>255)throw Error('切趾文件名称无效')
  if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>180||lo>=hi)throw Error('极角范围必须递增且位于 0° 至 180° 之间')
  if(!values.length||values.length>10000||values.length===1&&m.mode==='nodes')throw Error('网格需要 1 至 10000 行，端点模式至少需要 2 行')
  if((hi-lo)/values.length<1e-5)throw Error('角度间隔过小，请核对范围')
  for(const [i,w] of values.entries()){
    if(!Number.isFinite(w)||w<0||w>1e100)throw Error('第 '+(i+1)+' 个强度值无效，请输入非负有限数')
  }
  if(!values.some(v=>v>0))throw Error('切趾强度不能全部为零')
}
export function readXeMesh(raw,{name='',order='descending',mode='bins'}={}){
  const lines=clean(raw).split(/\r\n?|\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith(';'))
  if(vlHeader.test(lines[0]||''))return readVL(lines,name)
  if(!/^spheremesh\s*:/i.test(lines[0]||''))return null
  const header=split(lines.shift().replace(/^spheremesh\s*:\s*/i,'')).map(value)
  if(header.length!==6||!header.every(Number.isFinite))throw Error('spheremesh 文件头应包含列数、行数和四个角度边界')
  const [n,m,az0,lo,az1,hi]=header
  if(n!==1||Math.abs(az1-az0-360)>1e-7)throw Error('仅支持单列、方位角覆盖 360° 的轴对称切趾文件。请勿将多列数据拼接成一列')
  if(!Number.isInteger(m)||m<1||m>10000)throw Error('切趾行数应为 1 至 10000 的整数')
  const values=lines.flatMap(split).map(value)
  if(values.length!==m)throw Error('文件头声明 '+m+' 个强度值，实际读到 '+values.length+' 个')
  const mesh={format:'spheremesh',name,order,mode,lo,hi,values}
  checkXeMesh(mesh)
  return mesh
}
export const xeSampleMesh=readXeMesh(xeSampleText,{name:'xenon(1).txt'})
Object.freeze(xeSampleMesh.values)
Object.freeze(xeSampleMesh)
export function isXeSample(m){
  return isXeMesh(m)&&!isXeVL(m)&&m.name===xeSampleMesh.name&&m.lo===0&&m.hi===180&&m.values.length===xeSampleMesh.values.length&&m.values.every((v,i)=>v===xeSampleMesh.values[i])
}
export function xeMeshText(m){
  if(isXeVL(m))return 'V \\ L\t'+m.vlAzimuth+'\n'+m.values.map((v,i)=>centerAt(i,m.values.length,m.order)+'\t'+v).join('\n')
  return 'spheremesh: 1 '+m.values.length+' 0 '+m.lo+' 360 '+m.hi+'\n'+m.values.join('\n')
}
const deg=v=>String(+v.toFixed(5))+'°'
export function xeMeshInfo(m){
  const n=m.values.length,bins=m.mode==='bins',step=(m.hi-m.lo)/(bins?n:n-1)
  const high=Math.max(...m.values),k=m.values.indexOf(high)
  const j=m.order==='descending'?n-1-k:k
  const count=n+(bins?' 格':' 点')
  const peak=m.values.lastIndexOf(high)!==k?'多处并列':deg(m.lo+j*step)+(bins?'–'+deg(m.lo+(j+1)*step):'')
  const order=m.order==='descending'?'大角到小角':'小角到大角'
  const center=isXeVL(m)&&m.values.lastIndexOf(high)===k?deg(centerAt(k,n,m.order)):null
  return {peak,center,high,step:deg(step),count,order,range:deg(m.lo)+'–'+deg(m.hi)}
}
// Repeated boundaries encode jumps. They have zero solid angle, so no samples
// leak across a dark bin. Both the polar plot and the inverse CDF use this path.
export function xeAnglePoints(angle){
  if(!isXeMesh(angle))return angle
  const {lo,hi,values,order,mode}=angle,n=values.length
  const points=[]
  if(lo>0)points.push([0,0],[lo,0])
  for(let j=0;j<n;j++){
    const v=values[order==='descending'?n-1-j:j]
    if(mode==='bins')points.push([lo+(hi-lo)*j/n,v],[lo+(hi-lo)*(j+1)/n,v])
    else points.push([lo+(hi-lo)*j/(n-1),v])
  }
  if(hi<180)points.push([hi,0],[180,0])
  return points
}
