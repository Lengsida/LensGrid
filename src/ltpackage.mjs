// STORE-only ZIP. Keep the ray stream in bounded chunks and avoid converting
// the entire file to one JS string. Names and records are generated ASCII.
const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let k=0;k<8;k++)v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function ltZipHeader(size,fields){
  const bytes=new Uint8Array(size),view=new DataView(bytes.buffer)
  for(const [offset,value,wide] of fields)view[wide?'setUint32':'setUint16'](offset,value,true)
  return bytes
}
const encode=new TextEncoder()
export async function ltDownloadBlob(plan,pack,progress=()=>{}){
  let blocks=0
  const entries=[{name:plan.stem+'.ltb',chunks:()=>plan.macro(!pack)},...(pack?plan.files:[])]
  const out=[],central=[]
  let offset=0
  for(const entry of entries){
    const name=encode.encode(entry.name),data=[]
    let size=0,crc=0xffffffff
    for(const chunk of entry.chunks()){
      const bytes=encode.encode(chunk)
      size+=bytes.length
      if(pack)for(let i=0;i<bytes.length;i++)crc=crcTable[(crc^bytes[i])&255]^(crc>>>8)
      data.push(bytes)
      if(bytes.length>30000&&++blocks%4===0){
        progress(Math.min(99,Math.floor(100*2048*blocks/Math.max(1,plan.rayCount))))
        await new Promise(resolve=>setTimeout(resolve,0))
      }
    }
    if(!pack)return new Blob(data,{type:'application/octet-stream'})
    crc=(crc^0xffffffff)>>>0
    const fields=[[4,20],[12,33],[14,crc,true],[18,size,true],[22,size,true],[26,name.length]]
    out.push(ltZipHeader(30,[[0,0x04034b50,true],...fields]),name,...data)
    central.push(ltZipHeader(46,[[0,0x02014b50,true],[4,20],...fields.map(([k,...v])=>[k+2,...v]),[42,offset,true]]),name)
    offset+=30+name.length+size
  }
  const len=central.reduce((sum,part)=>sum+part.length,0),count=entries.length
  const end=ltZipHeader(22,[[0,0x06054b50,true],[8,count],[10,count],[12,len,true],[16,offset,true]])
  return new Blob([...out,...central,end],{type:'application/zip'})
}
