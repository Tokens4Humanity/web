// Loaded only when the designated reviewer opens the private queue.
function element(tag,text,cls){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  return node
}
function button(text,handler,cls='link'){
  const node=element('button',text,cls)
  node.onclick=handler
  return node
}
function link(text,url){
  const node=element('a',text)
  node.href=url
  node.target='_blank'
  node.rel='noopener noreferrer'
  return node
}

export function openQueue(container,formKey,back,signout){
  const queue=element('div')
  const message=element('p','','review-message')
  message.setAttribute('role','status')
  const bar=element('div','','review-actions')
  let offset=0,busy=false
  bar.append(button('Back to application',back),button('Refresh',()=>run('list')))
  container.replaceChildren(bar,message,queue)
  async function send(payload){
    const res=await fetch('/api/datasets/3dair/review',{method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({formKey,...payload})})
    if(res.status===401||res.status===403){signout();throw Error('Sign in again.')}
    const data=await res.json()
    if(!res.ok)throw Error(data.error||'Unable to review this request.')
    return data
  }
  async function run(action,id){
    if(busy||!queue.isConnected)return
    busy=true
    for(const b of container.querySelectorAll('button'))b.disabled=true
    message.textContent=action==='list'?'Loading requests…':'Updating request…'
    try{
      let feedback=''
      if(action!=='list'){
        try{
          const data=await send({action,id})
          feedback=data.status==='approved'?'Hugging Face confirmed the grant.':'Request declined.'
        }catch(e){feedback=e.message}
      }
      if(!queue.isConnected)return
      let data=await send({action:'list',offset})
      if(!data.requests.length&&offset){
        offset=0
        data=await send({action:'list',offset})
      }
      if(!queue.isConnected)return
      message.textContent=feedback
      queue.replaceChildren()
      const gate=element('p',data.connected?'Hugging Face gate connected.':'Gate unavailable. Approval is disabled.','fine')
      gate.id='connection'
      queue.append(gate)
      if(!data.requests.length)queue.append(element('p','No pending requests.'))
      for(const row of data.requests)queue.append(entry(row,data.connected))
      const pages=element('div','','review-actions')
      if(offset)pages.append(button('Previous',()=>{offset-=10;run('list')}))
      if(data.more)pages.append(button('Next',()=>{offset+=10;run('list')}))
      queue.append(pages)
    }catch{message.textContent='Couldn’t load the review queue. Refresh to try again.'}
    finally{
      busy=false
      for(const b of container.querySelectorAll('button'))b.disabled=b.hasAttribute('data-offline')
    }
  }
  function entry(row,connected){
    const item=element('div','','applicant')
    const title=element('strong')
    title.append(link('@'+row.login,'https://github.com/'+encodeURIComponent(row.login)))
    const hf=element('p','Hugging Face · ')
    hf.append(link(row.hf_username,'https://huggingface.co/'+encodeURIComponent(row.hf_username)))
    const credit=element('p','','fine')
    if(row.latest_repo&&row.latest_pr){
      credit.append('Merged contribution · ',link(row.latest_repo+' #'+row.latest_pr,
        'https://github.com/Tokens4Humanity/'+encodeURIComponent(row.latest_repo)+'/pull/'+row.latest_pr))
    }else credit.textContent=row.contributed?'Matched at submission.':'No merged contribution in the current list.'
    const controls=element('div','','review-actions')
    const confirm=element('div','','review-confirm')
    function ask(grant){
      const label=grant?'Grant access':'Decline request'
      const prompt=grant?'Grant immediate access to '+row.hf_username+' on Hugging Face? Verify this username belongs to the applicant.':'Decline the request from @'+row.login+'?'
      controls.hidden=true
      const cancel=button('Cancel',()=>{confirm.replaceChildren();controls.hidden=false;controls.firstChild.focus()})
      confirm.replaceChildren(element('p',prompt),button(label,()=>run(grant?'grant':'decline',row.request_id),'button'),cancel)
      cancel.focus()
    }
    const granting=row.status==='granting'
    const grant=granting?button('Check grant',()=>run('check',row.request_id)):button('Approve',()=>ask(true))
    if(!connected)grant.setAttribute('data-offline','')
    controls.append(grant)
    if(!granting)controls.append(button('Decline',()=>ask(false)))
    item.append(title,element('p',row.email),hf,element('p',row.purpose,'purpose'),credit,controls,confirm)
    return item
  }
  run('list')
}
