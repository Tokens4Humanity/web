import {Select} from './select.js'

const el=id=>document.getElementById(id)
const email=new Select(el('email'))
const endpoint='/api/datasets/3dair'
const decisions={
  granting:['Review in progress','A reviewer is confirming your access with Hugging Face. Check back here in a moment.'],
  pending:['Request received','Your application is waiting for review. Sign in here again to check the decision.'],
  approved:['Access approved','Use the Hugging Face account you applied with. Accept any invitation and complete the access prompt to open the files.'],
  declined:['Request declined','We can’t offer access for the proposed use. The full web fleet is still available on GitHub.'],
  revoked:['Access closed','Your permission to use the private working files has ended. You can still use the public web fleet.']
}
let formKey=''
let busy=false,expiry
function render(user){
  clearTimeout(expiry)
  if(user.signedIn)expiry=setTimeout(()=>render({}),user.expiresIn)
  formKey=user.formKey||''
  el('request').reset()
  email.set(user.emails||[])
  el('intro').hidden=!!user.signedIn
  el('account').hidden=!user.signedIn
  el('membership').classList.toggle('managed',!!user.signedIn)
  el('confirm').hidden=true
  el('handle').textContent=user.signedIn?'@'+user.login:''
  el('review').hidden=!user.reviewer
  el('requests').replaceChildren()
  el('requests').hidden=true
  el('review').onclick=null
  if(!user.signedIn)return
  if(user.reviewer)el('review').onclick=async()=>{
    if(busy)return
    const {openQueue}=await import('./dataset-review.js')
    if(!formKey||el('review').hidden)return
    for(const id of ['request','result','review','noemail','error'])el(id).hidden=true
    el('heading').textContent='Review requests'
    el('requests').hidden=false
    openQueue(el('requests'),formKey,()=>action(),()=>render({}))
  }
  const decision=decisions[user.status]
  el('credit').textContent=user.contributed
    ?'We found a merged contribution from this GitHub account.'
    : 'No match in the current list of merged contributions. You can still apply.'
  el('request').hidden=!!decision||!user.emails.length
  el('noemail').hidden=!!decision||!!user.emails.length
  el('heading').textContent=decision?.[0]||'Request access'
  el('message').textContent=decision?.[1]||''
  el('result').hidden=!decision
  el('withdraw').hidden=user.status!=='pending'
  el('library').hidden=user.status!=='approved'
}

async function action(method='GET',fields={},url=endpoint){
  if(busy)return
  busy=true
  el('error').hidden=true
  for(const button of document.querySelectorAll('#account button'))button.disabled=true
  try{
    const reply=await fetch(url,{method,cache:'no-store',credentials:'same-origin',...(method==='GET'?{}:{
      headers:{'Content-Type':'application/json'},body:JSON.stringify({formKey,...fields})
    })})
    const data=await reply.json()
    if(!reply.ok){
      if(reply.status===401||reply.status===403)render({})
      throw Error(data.error||'Access requests are temporarily unavailable. Please try again.')
    }
    render(data)
    if(method!=='GET'&&data.signedIn)el('heading').focus()
    if(!data.signedIn&&method!=='GET')el('intro').querySelector('a').focus()
  }catch(error){
    el('error').textContent=error instanceof SyntaxError||error instanceof TypeError
      ? 'Couldn’t reach the request service. Check your connection and try again.' : error.message
    el('error').hidden=false
  }finally{
    busy=false
    for(const button of document.querySelectorAll('#account button'))button.disabled=false
  }
}

el('logout').onclick=()=>action('POST',{},'/api/join/signout')
el('request').onsubmit=event=>{
  event.preventDefault()
  action('POST',{selected:email.index,username:el('username').value,purpose:el('purpose').value,terms:el('terms').checked})
}
function confirmWithdrawal(open){
  el('withdraw').hidden=open
  el('confirm').hidden=!open
  el(open?'keep':'withdraw').focus()
}
el('withdraw').onclick=()=>confirmWithdrawal(true)
el('keep').onclick=()=>confirmWithdrawal(false)
el('remove').onclick=()=>action('DELETE')
if(new URLSearchParams(location.search).get('error')==='signin'){
  history.replaceState(null,'','/datasets')
  el('error').textContent='GitHub sign-in didn’t finish. Please try again.'
  el('error').hidden=false
}else action()
window.addEventListener('pagehide',()=>render({}))
window.addEventListener('pageshow',event=>{if(event.persisted)action()})
