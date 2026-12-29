const el=id=>document.getElementById(id)
const signinError=location.search.includes('error=')
history.replaceState(null,'','/join')
function show(id){
  document.querySelectorAll('.membership section').forEach(section=>section.hidden=section.id!==id)
  el('membership').classList.toggle('managed',id!=='intro')
  el('policy').hidden=id==='done'
  el('error').hidden=true
}
function error(message){
  el('error').textContent=message
  el('error').hidden=false
}
async function request(path='',data){
  const res=await fetch('/api/join'+path,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})})
  const result=await res.json()
  if(res.status===401){show('intro');throw Error('Sign in again to continue.')}
  if(!res.ok)throw Error(result.error||'Try again in a moment.')
  return result
}
function run(action){
  return async event=>{
    event?.preventDefault()
    const btn=event?.submitter||event?.currentTarget
    if(btn)btn.disabled=true
    try{await action()}catch(e){error(e instanceof SyntaxError||e instanceof TypeError?'Couldn’t reach the membership service. Please try again.':e.message)}
    finally{if(btn)btn.disabled=false}
  }
}
function done(title,detail){
  el('result').textContent=title
  el('detail').textContent=detail
  show('done')
  window.scrollTo(0,0)
}
el('logout').onclick=run(async()=>{await request('/signout',{});location.replace('/join')})
el('signup').onsubmit=run(async()=>{
  const result=await request('',{selected:el('email').selectedIndex,subscribe:el('subscribe').checked,
    spotlight:el('spot').checked})
  done('You’re subscribed.',result.spotlight?'Your latest eligible merged pull request can appear on the homepage. Previous requests to stay off the homepage still apply.':'Your profile will stay out of the homepage spotlight. You can change this here anytime.')
})
run(async()=>{
  if(signinError){error('GitHub sign-in didn’t finish. Please try again.');return}
  const user=await request()
  if(!user.signedIn)return
  el('handle').textContent='@'+user.login
  for(const email of user.emails)el('email').add(new Option(email))
  el('email').selectedIndex=Math.max(0,user.selected)
  el('signup').hidden=!user.emails.length
  el('noemail').hidden=!!user.emails.length
  if(user.member){
    el('heading').textContent='Manage membership'
    el('submit').textContent='Save preferences'
    el('subscribe').checked=true
    el('spot').checked=user.spotlight
  }
  show('account')
})()
