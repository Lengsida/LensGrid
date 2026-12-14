import {reviewIdeas,reviewReport,reviewPrompt,reviewBridge} from './review.mjs'

export function initReview({current,models}){
  const $=id=>document.getElementById(id)
  const dialog=$('reviewDialog'),scope=$('reviewScope'),question=$('reviewQuestion'),preview=$('reviewPreview')
  const sample=$('reviewSample'),allow=$('reviewAllow'),copy=$('reviewCopy'),save=$('reviewSave')
  const buttons=Array.from(dialog.querySelectorAll('[data-idea]'))
  const drafts=new Map()
  let report='',approved='',revision=0
  function message(text,good=false){
    $('reviewStatus').textContent=text
    $('reviewStatus').classList.toggle('done',good)
  }
  function revoke(){
    ++revision
    allow.checked=false
    approved=''
  }
  function close(){
    revoke()
    if(dialog.open)dialog.close()
  }
  function update(){
    revoke()
    const text=reviewPrompt(question.value,report)
    preview.value=text||report
    preview.scrollTop=0
    preview.scrollLeft=0
    for(const b of buttons)b.setAttribute('aria-pressed',String(question.value===reviewIdeas[scope.value][Number(b.dataset.idea)]))
    copy.disabled=save.disabled=allow.disabled=!text
    message(text?'复制后回到当前 ChatGPT 对话，粘贴并发送。无需 API 密钥。':'请先写下你的问题，或选择上方的问题示例。')
  }
  function rebuild(){
    const canSample=scope.value==='mirror'||scope.value==='all'
    sample.parentElement.hidden=!canSample
    if(!canSample)sample.checked=false
    report=reviewReport(scope.value,models(),sample.checked)
    update()
  }
  function choose(){
    question.value=drafts.get(scope.value)??reviewIdeas[scope.value][0]
    sample.checked=false
    rebuild()
  }
  $('askGPT').onclick=()=>{
    scope.value=current()
    choose()
    dialog.showModal()
    dialog.querySelector('.reviewBody').scrollTop=0
    $('reviewClose').focus({preventScroll:true})
  }
  $('reviewClose').onclick=close
  dialog.onclose=revoke
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
  scope.onchange=choose
  sample.onchange=rebuild
  question.oninput=()=>{
    drafts.set(scope.value,question.value)
    update()
  }
  for(const b of buttons)b.onclick=()=>{
    question.value=reviewIdeas[scope.value][Number(b.dataset.idea)]
    question.oninput()
  }
  function selectText(){
    preview.focus()
    preview.select()
    preview.setSelectionRange(0,preview.value.length)
  }
  $('reviewSelect').onclick=()=>{selectText();message('已选中完整内容。按 Ctrl+C 或长按文本复制。')}
  copy.onclick=async()=>{
    const text=preview.value,request=revision
    let copied=false
    try{await navigator.clipboard.writeText(text);copied=true}catch{}
    if(revision!==request||!dialog.open)return
    if(!copied){
      selectText()
      try{copied=document.execCommand('copy')}catch{}
    }
    message(copied?'已复制。请切回原来的 ChatGPT 对话，粘贴后发送。':'浏览器未允许复制。已选中预览，请手动复制或下载 TXT。',copied)
  }
  save.onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\ufeff',preview.value],{type:'text/plain;charset=utf-8'}))
    a.download='LensGrid-'+scope.value+'-review.txt'
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    message('已生成 TXT。可将它作为附件发送到当前 ChatGPT 对话。',true)
  }
  allow.onchange=()=>{
    approved=allow.checked?preview.value:''
    message(approved?'已允许读取预览。请回到对话提出读取请求，页面不会自动发消息。':'已关闭读取。仍可复制问题和参数。',!!approved)
  }
  // A host can discover the tool at any time, but it can only read an approved
  // preview while the original dialog is open. No URL embeds project data.
  function readApproved(){
    return dialog.open&&allow.checked&&approved===preview.value?approved:''
  }
  let lifecycle
  function register(){
    try{
      const registry=document.modelContext??navigator.modelContext
      if(typeof registry?.registerTool!=='function')return
      const active=lifecycle=new AbortController()
      Promise.resolve(registry.registerTool(reviewBridge(readApproved),{signal:active.signal})).then(()=>{
        if(!active.signal.aborted)$('reviewDirect').hidden=false
      }).catch(()=>{})
    }catch{}
  }
  register()
  window.addEventListener('pagehide',()=>{
    close()
    lifecycle?.abort()
    $('reviewDirect').hidden=true
  })
  window.addEventListener('pageshow',event=>{if(event.persisted)register()})
  return {close}
}
