// Only enumerates existing eligible accounts/places and binds an existing target.
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const digest=async x=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x)));
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function authorized(r,secret){const a=r.headers.get('Authorization')||'';if(typeof secret!=='string'||secret.length<32||a.length>1024)return false;const x=await digest(a),y=await digest('Bearer '+secret);let n=0;for(let i=0;i<x.length;i++)n|=x[i]^y[i];return n===0}
export async function samTargets(r,env){
 if(!['GET','POST'].includes(r.method))return json({error:'Método no permitido'},405);
 if(!await authorized(r,env.SAM_SEATING_SECRET))return json({error:'No autorizado'},403);
 const db=env.DB,s=(q,...v)=>db.prepare(q).bind(...v),company=new URL(r.url).searchParams.get('company');
 if(!validId(company))return json({error:'Empresa inválida'},400);
 try{
 const links=(await s('SELECT company_id,owner_id AS account,workspace_id AS workspace,enabled FROM sam_seating_targets').all()).results;
 const existing=links.find(l=>l.company_id===company);
 let candidates=(await s("SELECT u.id AS account,u.id AS workspace,COALESCE(NULLIF(u.name,''),u.email) AS label FROM users u WHERE u.status='active' AND u.role='planner'").all()).results;
 // Legacy timeline/seating workspace identifiers are preserved when already assigned.
 if(existing){candidates=candidates.filter(x=>x.account===existing.account).map(x=>({...x,workspace:existing.workspace}));}
 candidates=candidates.filter(x=>validId(x.account)&&validId(x.workspace)&&typeof x.label==='string'&&x.label.length<=300&&!links.some(l=>l.company_id!==company&&(l.workspace===x.workspace||l.account===x.account)));
 if(existing)candidates=candidates.filter(x=>x.account===existing.account&&x.workspace===existing.workspace);
 if(r.method==='GET')return json({options:candidates.map(x=>({account:x.account,workspace:x.workspace,label:x.label})),existing:existing?{account:existing.account,workspace:existing.workspace,enabled:existing.enabled===1}:null});
 if(!r.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Formato inválido'},415);
 const raw=await r.text();if(raw.length>2048)return json({error:'Solicitud demasiado grande'},413);
 let p;try{p=JSON.parse(raw)}catch{return json({error:'Datos inválidos'},400)}
 if(!p||!validId(p.account)||!validId(p.workspace)||!candidates.some(x=>x.account===p.account&&x.workspace===p.workspace))return json({error:'Registro inexistente, desactivado o asociado a otra empresa'},409);
 if(existing&&existing.enabled!==1)return json({error:'La asociación está deshabilitada en la plataforma; revisa con el administrador'},409);
 if(!existing){
 const result=await s('INSERT INTO sam_seating_targets(company_id,owner_id,workspace_id,enabled) VALUES(?,?,?,1) ON CONFLICT(company_id) DO NOTHING',company,p.account,p.workspace).run();
 }
 const check=await s('SELECT owner_id AS account,workspace_id AS workspace,enabled FROM sam_seating_targets WHERE company_id=?',company).first();
 if(check?.account!==p.account||check.workspace!==p.workspace||check.enabled!==1)return json({error:'Asociación existente distinta o deshabilitada'},409);
 return json({saved:true,account:check.account,workspace:check.workspace});
 }catch{return json({error:'No se pudo validar la asociación; revisa los registros existentes'},409)}
}
