const site = 'https://tokens4humanity.com'
const callback = site + '/api/join/callback'
const utf = new TextEncoder()
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const decode = s => Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0))
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)))
const responseHeaders = {'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}
function json(data,status=200,extra={}) {
  return Response.json(data,{status,headers:{...responseHeaders,...extra}})
}
function redirect(location,cookie) {
  return new Response(null,{status:303,headers:{...responseHeaders,location,'set-cookie':cookie}})
}
const cookie = (value='') => '__Host-community='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(value?600:0)
async function key(env) {
  return crypto.subtle.importKey('raw',decode(env.JOIN_KEY),'AES-GCM',false,['encrypt','decrypt'])
}
// The short-lived browser cookie contains either OAuth state or the verified
// identity. GitHub access and refresh tokens are never persisted.
async function seal(env,data) {
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const payload=utf.encode(JSON.stringify({...data,exp:Date.now()+600000}))
  const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),payload)
  return cookie(b64(iv)+'.'+b64(sealed))
}
async function session(request,env) {
  try {
    const raw=request.headers.get('cookie')?.match(/(?:^|; *)__Host-community=([^;]+)/)?.[1]
    if(!raw) return null
    const [iv,body]=raw.split('.')
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await key(env),decode(body))
    const result=JSON.parse(new TextDecoder().decode(data))
    return result.exp>Date.now()?result:null
  } catch { return null }
}
async function github(url,options) {
  // Workers supports manual redirects here. Reject 3xx below before sending credentials elsewhere.
  const r=await fetch(url,{...options,redirect:'manual',signal:AbortSignal.timeout(10000)})
  if(!r.ok) throw Error('GitHub unavailable')
  return r.json()
}
async function identify(env,code,verifier) {
  const token=await github('https://github.com/login/oauth/access_token',{
    method:'POST', headers:{Accept:'application/json','User-Agent':'Tokens4Humanity'},
    body:new URLSearchParams({client_id:env.JOIN_CLIENT_ID,client_secret:env.JOIN_CLIENT_SECRET,
      code,redirect_uri:callback,code_verifier:verifier})
  })
  if(!token.access_token) throw Error('No token')
  const headers={Accept:'application/vnd.github+json','User-Agent':'Tokens4Humanity',Authorization:'Bearer '+token.access_token}
  const [user,list]=await Promise.all(['user','user/emails?per_page=100'].map(path=>github('https://api.github.com/'+path,{headers})))
  if(!Number.isSafeInteger(user.id)||user.id<=0||user.type!=='User'||!/^[-a-z0-9]{1,39}$/i.test(user.login)) throw Error('Account unavailable')
  const emails=list.filter(e=>e.verified===true && /^[^\s@]+@[^\s@]+$/.test(e.email) && !/@(?:users\.)?noreply\.github\.com$/i.test(e.email) && e.email.length<=254)
    .sort((a,b)=>Number(b.primary)-Number(a.primary)).slice(0,5).map(e=>e.email)
  return {id:user.id,login:user.login,emails}
}
// The first page of the homepage spotlight should always have four people.
const spotlightMinimum = 4
const week = 7 * 24 * 60 * 60 * 1000
export async function visible(db,people,now=Date.now()) {
  const contributors=[], avatars=[]
  if(people.length) {
    const rows=await db.prepare('SELECT github_id,spotlight FROM community_members WHERE github_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(people.map(p=>p.id))).all()
    const members=new Map(rows.results.map(r=>[r.github_id,r.spotlight]))
    // The collector already deduplicates authors and excludes homepage opt-outs.
    for(const {id,login,name,repo,pr,date,summary,history} of people) {
      if(!members.has(id)) avatars.push({id,login})
      else if(members.get(id)===1) {
        const merged = history?.count || 1
        const dates = Object.values(history?.merges || {})
        const fifth = merged >= 5 && dates.length === merged ? dates.sort((a,b)=>a-b)[4] : null
        const pinned = fifth != null && fifth <= now && now < fifth + week
        contributors.push({id,login,name,repo,pr,date,summary,merged,pinned})
      }
    }
    // Both groups keep the collector’s latest-merge order.
    contributors.sort((a,b)=>Number(b.pinned)-Number(a.pinned))
  }
  return {contributors:contributors.length >= spotlightMinimum ? contributors : [],avatars}
}
export async function join(request,env) {
  const url=new URL(request.url)
  const path=url.pathname.slice('/api/join'.length)
  const get=request.method==='GET'
  const post=request.method==='POST'
  const same=request.headers.get('origin')===site
  if(path==='/unsubscribe' && post) {
    // Mail clients can POST a one-click request. GET never changes membership.
    if(Number(request.headers.get('content-length'))>1024) return json({},413)
    let token
    if(same && request.headers.get('content-type')==='application/json') {
      token=(await request.json().catch(()=>null))?.key
    } else {
      const form=await request.formData().catch(()=>null)
      if(form?.get('List-Unsubscribe')!=='One-Click') return json({},403)
      token=url.searchParams.get('key')
    }
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)) return json({error:'Invalid link'},400)
    await env.DB.prepare('DELETE FROM community_members WHERE unsubscribe_key=?').bind(token).run()
    return json({ok:true})
  }
  if(!env.JOIN_CLIENT_ID||!env.JOIN_CLIENT_SECRET||!env.JOIN_KEY) return json({available:false},503)
  if(path==='/start' && get) {
    const state=random(), verifier=random()
    const params=new URLSearchParams({client_id:env.JOIN_CLIENT_ID,redirect_uri:callback,state,
      code_challenge:b64(await crypto.subtle.digest('SHA-256',utf.encode(verifier))),code_challenge_method:'S256'})
    return redirect('https://github.com/login/oauth/authorize?'+params,await seal(env,{state,verifier}))
  }
  const who=await session(request,env)
  if(path==='/callback' && get) {
    const code=url.searchParams.get('code')
    if(!code||!who?.state||url.searchParams.get('state')!==who.state) return redirect('/join?error=signin',cookie())
    try {
      const account=await identify(env,code,who.verifier)
      return redirect('/join',await seal(env,account))
    } catch {return redirect('/join?error=signin',cookie())}
  }
  if(path==='' && get) {
    if(!who?.id) return json({signedIn:false})
    const row=await env.DB.prepare('SELECT email,spotlight FROM community_members WHERE github_id=?').bind(who.id).first()
    return json({signedIn:true,login:who.login,emails:who.emails,member:!!row,
      selected:who.emails.indexOf(row?.email),spotlight:!!row?.spotlight})
  }
  if(!post||!same||request.headers.get('content-type')!=='application/json') return json({},403)
  const clear={'set-cookie':cookie()}
  if(path==='/signout') return json({ok:true},200,clear)
  if(!who?.id) return json({error:'Sign in again.'},401)
  if(path!==''||Number(request.headers.get('content-length'))>2048) return json({},400)
  const data=await request.json().catch(()=>null)
  if(data?.subscribe!==true||typeof data.spotlight!=='boolean'||!Number.isInteger(data.selected)||
     !who.emails[data.selected]) return json({error:'Choose a verified address and confirm your subscription.'},400)
  try {
    await env.DB.prepare(`INSERT INTO community_members
      (github_id,login,email,spotlight,consent_version,unsubscribe_key)
      VALUES (?,?,?,?,'research-v2',?)
      ON CONFLICT(github_id) DO UPDATE SET login=excluded.login,email=excluded.email,
      spotlight=excluded.spotlight,updated_at=CURRENT_TIMESTAMP,
      consent_version=excluded.consent_version,unsubscribe_key=CASE WHEN email=excluded.email THEN unsubscribe_key ELSE excluded.unsubscribe_key END`)
      .bind(who.id,who.login,who.emails[data.selected],Number(data.spotlight),random()).run()
  } catch(e) {
    if(String(e).includes('UNIQUE constraint failed')) return json({error:'Choose another verified address or contact the maintainers.'},409)
    throw e
  }
  return json({ok:true,spotlight:data.spotlight},200,clear)
}
