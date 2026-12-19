/* Build the standalone, offline copy with only the Node.js standard library. */
import {readFileSync,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'

const read=(name,encoding='utf8')=>readFileSync(new URL('src/'+name,import.meta.url),encoding)
const logo='data:image/svg+xml;base64,'+read('logo.svg','base64')
const libs=['optics','icons','draw','macro','apod','arc','xenon','xeplots','mirror','mistep','ltmacro','ltpackage','ltui','xeui','miplots','miui','grid','gridplots','gridui']
const functions=libs.map(name=>{
  const src=read(name+'.mjs')
  const names=[...src.matchAll(/^export (?:async )?(?:function\*?|const) (\w+)/gm)].map(m=>m[1]).join(',')
  assert(names)
  return 'const {'+names+'}=(()=>{\n'+strip(src)+'\nreturn {'+names+'}\n})();'
}).join('\n')
function strip(src){
  return src.replace(/^import .*$/gm,'').replace(/^export /gm,'')
}
const app=strip(read('app.mjs'))
  .replace('lensgrid.current.1','lensgrid.offline.1')
  .replace('有效设计自动保存在当前浏览器，跨设备使用请导出并导入 JSON。','离线版在本机计算，无需登录。请导出 JSON 保存设计，在另一台电脑上重新导入。不要依赖浏览器缓存来保存项目。')
  .replace('厚透镜公式参考','厚透镜公式参考（联网）')
  .replace('F 数定义参考','F 数定义参考（联网）')
const script='"use strict";\n(()=>{\n'+functions+'\n'+app+'\n})();'
new Script(script)
assert(!/<\/script/i.test(script))
const html=read('index.html')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`)
  .replaceAll('./logo.svg',logo)
  .replace('</title>',' · 离线版</title>')
  .replace('<span id="edition" hidden>','<span id="edition">')
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>\n'+read('style.css')+'\n</style>')
  .replace('<script type="module" src="./app.mjs"></script>','')
  .replace('</body>',()=>'<script>\n'+script+'\n</script>\n</body>')
assert(!/(?:src|href)="\.\//.test(html))
assert(!/<script[^>]+src=/i.test(html))
assert(html.includes('LightTools 宏 (.ltb)'))
writeFileSync(new URL('LensGrid.html',import.meta.url),html)
