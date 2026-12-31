import {json} from './join.mjs'

const repo='https://huggingface.co/api/datasets/tokens4humanity/3DAir'
const access=repo+'/user-access-request/'
export const mayReview=(env,who)=>Number.isSafeInteger(who?.id)&&who.id>0&&String(who.id)===env.DATASET_REVIEWER_ID

function hub(env,url,username){
  const headers={Authorization:'Bearer '+env.HF_3DAIR_GATE_TOKEN,Accept:'application/json'}
  if(username)headers['Content-Type']='application/json'
  return fetch(url,{headers,redirect:'manual',signal:AbortSignal.timeout(10000),
    ...(username?{method:'POST',body:JSON.stringify({user:username})}:{})})
}

// No names, email addresses, tokens or upstream error bodies are relayed by these checks.
async function connected(env){
  if(!env.HF_3DAIR_GATE_TOKEN)return false
  try{
    const info=await hub(env,repo)
    if(!info.ok)return false
    const data=await info.json()
    if(data.id!=='tokens4humanity/3DAir'||data.private!==true||data.gated!=='manual')return false
    const gate=await hub(env,access+'pending')
    await gate.body?.cancel()
    return gate.ok
  }catch{return false}
}

async function accepted(env,username){
  let url=access+'accepted'
  for(let page=0;page<20;page++){
    const response=await hub(env,url)
    if(!response.ok)break
    const rows=await response.json()
    if(!Array.isArray(rows))break
    if(rows.some(row=>row.status==='accepted'&&row.user?.user?.toLowerCase()===username.toLowerCase()))return true
    if(rows.some(row=>!row.user?.user))break
    const next=response.headers.get('Link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1]
    if(!next)return false
    // Never send the credential to an alternate origin or API route.
    if(!next.startsWith(access+'accepted?'))break
    url=next
  }
  throw Error('Could not verify access')
}

const changed=()=>json({error:'This request has changed. Refresh the list.'},409)
const offline=()=>json({error:'Couldn’t confirm the private Hugging Face gate. No new grant was sent.'},503)
export async function review(env,who,dataset,data){
  if(!mayReview(env,who)||dataset!=='3dair')return json({},403)
  const db=env.DB
  if(data.action==='list'){
    const offset=data.offset??0
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return json({},400)
    const {results}=await db.prepare(`SELECT request_id,login,email,hf_username,purpose,requested_at,status,
      contributed,merged_prs,latest_repo,latest_pr FROM dataset_review
      WHERE dataset=? AND github_id<>? AND status IN ('pending','granting')
      ORDER BY requested_at,request_id LIMIT 11 OFFSET ?`).bind(dataset,who.id,offset).all()
    return json({requests:results.slice(0,10),more:results.length>10,connected:await connected(env)})
  }
  const id=data.id
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!['grant','decline','check'].includes(data.action))return json({},400)
  const target=`WHERE dataset=? AND request_id=? AND github_id<>?`
  if(data.action==='decline'){
    const {meta}=await db.prepare(`UPDATE dataset_requests SET status='declined',reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP `+
      target+" AND status='pending'").bind(who.id,dataset,id,who.id).run()
    return meta.changes?json({status:'declined'}):changed()
  }
  if(!await connected(env))return offline()
  // The account comes exclusively from the database, never from the review payload.
  // Reserve the row before contacting the Hub to prevent duplicate or withdrawn grants.
  const checking=data.action==='check'
  const row=checking
    ?await db.prepare('SELECT hf_username FROM dataset_requests '+target+
      " AND status='granting' AND reviewed_at<=datetime('now','-30 seconds')").bind(dataset,id,who.id).first()
    :await db.prepare(`UPDATE dataset_requests SET status='granting',reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP `+
      target+" AND status='pending' RETURNING hf_username").bind(who.id,dataset,id,who.id).first()
  if(!row)return changed()
  let granted=false
  try{
    if(!checking){
      const response=await hub(env,access+'grant',row.hf_username)
      await response.body?.cancel()
      granted=response.ok
    }
    // A previous attempt may already be on the accepted list.
    if(!granted)granted=await accepted(env,row.hf_username)
  }catch{
    return json({error:'Hugging Face didn’t confirm the result. Check the grant in 30 seconds before trying again.'},502)
  }
  const state=granted?'approved':'pending'
  const {meta}=await db.prepare('UPDATE dataset_requests SET status=?,reviewed_at=CURRENT_TIMESTAMP '+
    target+" AND status='granting'").bind(state,dataset,id,who.id).run()
  if(!meta.changes)return changed()
  if(!granted)return json({error:'This account is not on the accepted list. Check the Hugging Face username and permissions.'},422)
  return json({status:state})
}
