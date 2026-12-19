// LightTools BASIC import macros. Build the same global coordinates and data
// as the native TXT/STEP exports. No user-supplied command strings.
import {xeErrors,xeFile,xeArcModel,xePolarAxis,xeLength} from './xenon.mjs'
import {solveMirror,mirrorPoint} from './mirror.mjs'
import {mirrorSTEP} from './mistep.mjs'

export const ltDefaultFolder='D:\\LensGrid'
export function ltFolder(raw){
  const path=String(raw).replaceAll('/','\\').replace(/\\+$/,'')
  const parts=path.slice(3).split('\\')
  if(!/^[A-Za-z]:\\/.test(path)||path.length>150||parts.some(s=>!/^[-.A-Za-z0-9_ ()]+$/.test(s)||
     s.startsWith(' ')||/[. ]$/.test(s)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)))
    throw Error('请填写 Windows 本地文件夹，例如 D:\\LensGrid。用英文、数字、空格、点、括号、短横线或下划线，最多 150 个字符。')
  return path
}
const xyz=point=>point.map(n=>String(+n.toFixed(12))).join(',')
const crlf=lines=>lines.join('\r\n')+'\r\n'
function ltLampNotes(p){
  const lines=['REM Source '+p.shape+' at '+xyz([p.x,p.y,p.z])+' mm, axis '+p.axis+', polar zero '+xePolarAxis(p),
    'REM Rays '+p.count+', radiant flux '+(p.flux??1)+' W'+(p.flux===null?' (normalized)':'')+', '+(p.spectrum?'sampled spectrum':p.wavelength+' nm'),
    'REM RDF has global positions in um. Do not offset, rotate or apodize again.']
  if(p.shape==='composite'){
    for(const q of xeArcModel(p).sources)lines.push('REM '+q.id+' R='+q.radius_mm+(q.height_mm?' H='+q.height_mm:'')+
      ' center='+xyz(q.center_mm)+' mm, W='+q.power_W+', rays='+q.count)
  }else lines.push('REM Diameter='+p.diameter+' length='+xeLength(p)+' mm')
  return lines
}
function ltMirrorNotes(m){
  return [
    'REM Near branch. Axis '+m.axis+', F1 = both cylinder bases. World mm.',
    'REM F1='+xyz(m.f1)+' F2='+xyz(m.f2)+' vertex='+xyz(m.vertex),
    'REM f1='+m.near+' f2='+m.far+' R='+m.R+' K='+m.K,
    'REM Diameter='+m.diameter+' hole='+m.hole+' thickness='+m.thickness,
    'REM Apply specular reflectance '+m.rho+' percent manually to the concave face.'
  ]
}
// Standalone macros materialize generated ASCII records. Never splice paths,
// filenames from imports, or free text from project files into these records.
function ltPrintRecords(chunk){
  if(!chunk.endsWith('\r\n'))throw Error('宏数据缺少行结束符')
  const rows=chunk.slice(0,-2).split('\r\n')
  return crlf(rows.map(line=>{
    if(/["\x00-\x1f\x7f-\uffff]/.test(line))throw Error('宏数据包含异常字符')
    const parts=[]
    while(line.length>175){
      parts.push('PRINT #1, "'+line.slice(0,175)+'";')
      line=line.slice(175)
    }
    parts.push('PRINT #1, "'+line+'"')
    return parts.join('\r\n')
  }))
}
function ltPoint(label,point){
  return ['REM '+label+' (mm)','STATUS = LTCMD("Point XYZ '+xyz(point)+'")',
    'IF STATUS <> 0 THEN','    PRINT "Check point '+label+' manually: '+xyz(point)+'"','END IF']
}
function ltCommands(m,withRays,points,autoStep){
  const rows=[]
  if(m&&points){
    rows.push(...ltPoint('V',m.vertex),...ltPoint('F1',m.f1),...ltPoint('F2',m.f2),
      ...ltPoint('Outer rim',mirrorPoint(m,m.ro,0,m.end-m.near)))
    if(m.ri)rows.push(...ltPoint('Hole rim',mirrorPoint(m,m.ri,0,m.start-m.near)))
  }
  if(m){
    if(autoStep)rows.push(
      'REM Experimental STEP command. Use File > Import > STEP if unavailable.',
      'CMD$ = "ImportSTEP " + LTSTR$(MirrorFile$)',
      'STATUS = LTCMD(CMD$)',
      'IF STATUS <> 0 THEN','    PRINT "STEP command failed. Status="; STATUS','    PRINT CMD$','END IF',
      'SolidList$ = LTDBLIST$("COMPONENTS[1]", "SOLID")',
      'SolidKey$ = LTLISTNEXT$(SolidList$)',
      'IF SolidKey$ = "" THEN','    PRINT "No mirror solid detected. Import STEP manually in mm:"',
      '    PRINT MirrorFile$','ELSE','    PRINT "Inspect the imported mirror, aperture and orientation."','END IF')
    else rows.push('PRINT "Use File > Import > STEP (mm), preserving the global origin:"','PRINT MirrorFile$')
    rows.push('PRINT "Set specular reflection on the concave face manually: '+m.rho+' percent."',
      'PRINT "F1 (mm): '+xyz(m.f1)+'"','PRINT "F2 (mm): '+xyz(m.f2)+'"')
  }
  if(withRays)rows.push(
    'REM Global ray data: origin, +Z, +Y. No emitter solids or duplicate offsets.',
    'CMD$ = "RayDataSource " + LTSTR$(RayFile$)',
    'CMD$ = CMD$ + " XYZ 0,0,0 XYZ 0,0,1 XYZ 0,1,0"',
    'STATUS = LTCMD(CMD$)',
    'IF STATUS <> 0 THEN','    PRINT "RayDataSource failed. Status="; STATUS',
    '    PRINT CMD$','    PRINT "Use Insert > Source > Ray Data File and check the origin and axes."','    END','END IF',
    'PRINT "Check source position, power, spectrum and directions before tracing."')
  rows.push('STATUS = LTCMD("Fit")','PRINT "No simulation was run."','END')
  return crlf(rows)
}

export function ltPlan({lamp,mirror=null,includeLamp=false,points=true,autoStep=true,folder=ltDefaultFolder,tag}){
  const path=ltFolder(folder)
  if(!/^[A-Za-z0-9]{6,20}$/.test(tag)||typeof tag!=='string')throw Error('文件编号无效')
  const error=Object.values(xeErrors(lamp))[0]
  if(error)throw Error(error)
  let m=null
  if(mirror){
    const result=solveMirror(mirror,lamp)
    if(!result.m)throw Error(Object.values(result.errs)[0])
    m=result.m
  }
  const withRays=!m||includeLamp
  if(m&&!autoStep&&!points&&!withRays)throw Error('请至少选择一个宏操作')
  const stem='LensGrid_'+(m?(withRays?'Mirror_Xenon':'Mirror'):'Xenon')+'_'+tag
  const files=[]
  if(m)files.push({name:stem+'.step',key:'MirrorFile$',chunks:()=>[mirrorSTEP(m,lamp,false)]})
  if(withRays)files.push({name:stem+'.txt',key:'RayFile$',chunks:()=>xeFile(lamp)})
  const head=['REM LensGrid / LightTools 9.0 BASIC. Runtime unverified.',
    'REM Start in a new, empty 3D model, millimeters. No deletion, no ray trace.',
    ...(m?ltMirrorNotes(m):[]),...(withRays?ltLampNotes(lamp):[]),
    'Folder$ = "'+path+'"',...files.map(f=>f.key+' = Folder$ + "\\'+f.name+'"'),
    'STATUS = LTCMD("\\V3D")','IF STATUS <> 0 THEN','    PRINT "Cannot activate the 3D view."','    END','END IF']
  if(m)head.push('SolidList$ = LTDBLIST$("COMPONENTS[1]", "SOLID")',
    'SolidKey$ = LTLISTNEXT$(SolidList$)','IF SolidKey$ <> "" THEN',
    '    PRINT "Existing solid detected. Open a new empty model."','    END','END IF')
  const tail=ltCommands(m,withRays,points,autoStep)
  function* macro(embedded){
    yield crlf(head)
    if(embedded){
      yield 'REM Output folder must already exist. Refuse to overwrite nonempty data files.\r\n'
      for(const f of files){
        yield crlf(['OPEN '+f.key+' FOR APPEND AS #1','IF LOF(1) <> 0 THEN','    CLOSE #1',
          '    PRINT "File exists. Export a fresh macro or select a new folder:"','    PRINT '+f.key,'    END','END IF'])
        for(const chunk of f.chunks())yield ltPrintRecords(chunk)
        yield 'CLOSE #1\r\n'
      }
    }
    yield tail
  }
  return {stem,files,macro,rayCount:withRays?lamp.count:0}
}
