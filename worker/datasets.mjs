import {json,session,site} from './join.mjs'

import {mayReview,review} from './dataset-review.mjs'

const dataset='3dair'
const terms='3dair-blender-1.0'
const maxBytes=4096
// Use the full existing scan, independent of email subscriptions and the public spotlight.
const contributor=`SELECT 1 FROM homepage h,json_each(h.snapshot,'$.contributors') p
  WHERE h.id=1 AND json_extract(p.value,'$.id')=?`

async function status(env,who,code=200){
  const db=env.DB
  const row=await db.prepare(`SELECT EXISTS(`+contributor+`) AS contributed,
    (SELECT status FROM dataset_requests WHERE dataset=? AND github_id=?) AS status`)
    .bind(who.id,dataset,who.id).first()
  return json({signedIn:true,login:who.login,formKey:who.formKey,reviewer:mayReview(env,who),
    expiresIn:Math.max(0,who.exp-Date.now()),emails:row.status?[]:who.emails,
    contributed:!!row.contributed,status:row.status},code)
}

// Bound even a chunked body, and never write the application to a log or URL.
async function read(request){
  if(!request.body || Number(request.headers.get('content-length'))>maxBytes) return null
  const reader=request.body.getReader()
  const bytes=new Uint8Array(maxBytes)
  let length=0
  for(;;){
    const {value,done}=await reader.read()
    if(done) break
    if(length+value.length>maxBytes){
      await reader.cancel()
      return null
    }
    bytes.set(value,length)
    length+=value.length
  }
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length)))}
  catch{return null}
}

export async function datasets(request,env){
  const url=new URL(request.url)
  const path='/api/datasets/'+dataset
  const reviewing=url.pathname===path+'/review'
  if((url.pathname!==path&&!reviewing)||url.search) return json({},404)
  if(reviewing&&request.method!=='POST')return json({},405,{Allow:'POST'})
  if(!['GET','POST','DELETE'].includes(request.method)) return json({},405,{Allow:'GET, POST, DELETE'})
  if(!env.JOIN_KEY||!env.JOIN_CLIENT_ID||!env.JOIN_CLIENT_SECRET) return json({available:false},503)
  const who=await session(request,env)
  if(request.method==='GET'){
    if(!who?.id||!who.formKey) return json({signedIn:false})
    return status(env,who)
  }
  if(request.headers.get('origin')!==site||request.headers.get('content-type')!=='application/json') return json({},403)
  if(!who?.id||!who.formKey) return json({error:'Sign in again.'},401)
  if(reviewing&&!mayReview(env,who))return json({},403)
  const data=await read(request)
  if(!data) return json({error:'Check the request and try again.'},400)
  // Refuse stale forms if the browser switched GitHub accounts in another tab.
  if(data.formKey!==who.formKey) return json({error:'Your sign-in changed. Reload this page.'},403)
  if(reviewing)return review(env,who,dataset,data)
  if(request.method==='DELETE'){
    await env.DB.prepare("DELETE FROM dataset_requests WHERE dataset=? AND github_id=? AND status='pending'")
      .bind(dataset,who.id).run()
    return status(env,who)
  }
  const handle=typeof data.username==='string'?data.username.trim():''
  const purpose=typeof data.purpose==='string'?data.purpose.trim():''
  if(data.terms!==true||!Number.isInteger(data.selected)||!who.emails[data.selected]||
     !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,40}[a-zA-Z0-9]$/.test(handle)||/--|\.\./.test(handle)||
     !purpose||purpose.length>400||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(purpose))
    return json({error:'Choose a verified email, enter your Hugging Face username and planned use, and accept the terms.'},400)
  // A repeated submission must never change a review decision or another account's request.
  const result=await env.DB.prepare(`INSERT INTO dataset_requests
    (dataset,github_id,request_id,login,email,hf_username,purpose,terms_version,contributed)
    VALUES (?,?,?,?,?,?,?,?,EXISTS(`+contributor+`))
    ON CONFLICT(dataset,github_id) DO NOTHING`)
    .bind(dataset,who.id,crypto.randomUUID(),who.login,who.emails[data.selected],handle,purpose,terms,who.id).run()
  return status(env,who,result.meta.changes?201:200)
}
