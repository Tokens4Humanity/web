const key=new URLSearchParams(location.hash.slice(1)).get('key')
history.replaceState(null,'',location.pathname)
const el=id=>document.getElementById(id)
if(key && /^[A-Za-z0-9_-]{43}$/.test(key)){
  el('heading').textContent='Unsubscribe from research emails?'
  el('detail').textContent='This also ends your membership and removes your homepage spotlight. Your GitHub contributions stay public.'
  el('back').textContent='Cancel'
  const button=el('remove')
  button.hidden=false
  button.onclick=async()=>{
    button.disabled=true
    el('error').hidden=true
    try {
      const response=await fetch('/api/join/unsubscribe',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key}),credentials:'same-origin'
      })
      if(!response.ok || !(await response.json()).ok) throw Error()
      button.hidden=true
      el('heading').textContent='You’ve unsubscribed.'
      el('detail').textContent='We won’t send any more research emails to this address.'
      el('back').textContent='Back to Tokens4Humanity'
    } catch {
      el('error').hidden=false
      button.disabled=false
    }
  }
}
