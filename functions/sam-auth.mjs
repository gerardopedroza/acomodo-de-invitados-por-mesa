const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const hex=x=>Array.from(new Uint8Array(x),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async x=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)));
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const isToken=x=>typeof x==='string'&&/^sam-[a-f0-9]{64}$/.test(x);
export const cookie=(r,name)=>r.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
export const sameGrant=(s,d)=>!!d&&s.grant_hash===d.grant&&s.company_id===d.company&&s.wedding_id===d.wedding&&s.event_id===d.event&&s.account_id===d.account&&s.workspace_id===d.workspace;
export async function call(env,module,action,body){
 const secret=env.SAM_SEATING_SECRET;
 if(typeof secret!=='string'||secret.length<32)return null;
 try{const u=new URL('https://crm-sam.pages.dev/api/sam-external');u.searchParams.set('action',action);u.searchParams.set('module',module);
 const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},body:JSON.stringify(body),cache:'no-store',redirect:'error'});
 if(!r.ok)return null;const d=await r.json();
 return d&&d.module===module&&/^[a-f0-9]{64}$/.test(d.grant)&&['company','wedding','event','account','workspace'].every(k=>id(d[k]))&&Number.isInteger(d.expires_at)&&d.expires_at>Math.floor(Date.now()/1000)?d:null;}catch{return null}
}
export async function redeem(r,env,module){
 if(r.method!=='POST'||r.headers.get('Origin')!=='https://crm-sam.pages.dev'||!r.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return null;
 const raw=await r.text();if(raw.length>512)return null;const code=new URLSearchParams(raw).get('code');
 return code&&/^[a-f0-9]{64}$/.test(code)?call(env,module,'redeem',{code}):null;
}
