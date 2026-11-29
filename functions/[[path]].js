import { E,createEngine } from '../src/engine.mjs';
import { D } from '../src/domain.mjs';
export async function onRequest(ctx){
 const {request:req,env}=ctx,url=new URL(req.url),path=url.pathname.replace(/\/+$/,'')||'/',db=env.DB,now=Math.floor(Date.now()/1000);
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
 const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8',...extra}});
 const fail=(message,status=400)=>json({error:message},status);
 const redirect=to=>new Response(null,{status:303,headers:{...headers,Location:to}});
 const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
 const token=()=>hex(bytes(32));
 const hash=async t=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
 const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
 const derive=async(p,s)=>{const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(s.match(/../g).map(v=>parseInt(v,16))),iterations:100000},k,256));};
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args),first=(sql,...args)=>stmt(sql,...args).first(),run=(sql,...args)=>stmt(sql,...args).run();
 const cleanEmail=e=>typeof e==='string'?e.trim().toLowerCase():'';
 const emailOK=e=>e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
 const passwordOK=p=>typeof p==='string'&&p.length>=10&&p.length<=128;
 const sessionCookie=t=>`__Host-atelier=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`;
 const clearCookie='__Host-atelier=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
 const cookie=()=>req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-atelier='))?.slice(15)||'';
 const publicUser=u=>({id:u.id,email:u.email,name:u.name,company:u.company,role:u.role,status:u.status});
 const mailReady=()=>Boolean(env.RESEND_API_KEY&&env.OTP_FROM);
 async function auth(){const t=cookie();if(!/^[a-f0-9]{64}$/.test(t))return null;return first("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'",await hash(t),now);}
 async function startSession(u){const t=token();await db.batch([stmt('DELETE FROM sessions WHERE expires_at<=?',now),stmt('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)',await hash(t),u.id,now+28800,now)]);return json({user:publicUser({...u,status:'active'})},200,{'Set-Cookie':sessionCookie(t)});}
 async function limited(key,max,seconds){const w=Math.floor(now/seconds);const row=await first('INSERT INTO rate_limits(key,window,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,window=excluded.window RETURNING attempts',key,w);return row.attempts>max;}
 async function throttle(email,action){const ip=req.headers.get('CF-Connecting-IP')||'unknown';return await limited(action+':ip:'+await hash(ip),25,900)||await limited(action+':email:'+await hash(email),6,900);}
 async function sendInvite(email,t){const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.OTP_FROM,to:[email],subject:'Activa tu cuenta de Atelier Eventos',text:'Abre https://acomodo-de-invitados-por-mesa.pages.dev/?activar=1 y escribe tu correo, este código de un solo uso y tu nueva contraseña (mínimo 10 caracteres). Código: '+t+' . Vigencia: 30 minutos. Si no solicitaste acceso, ignora este mensaje.'})});return res.ok;}
 async function delivery(email,t,method){if(method==='manual')return {delivery:'manual',code:t};try{if(await sendInvite(email,t))return {delivery:'email'};}catch{}return {delivery:'failed',warning:'Cuenta pendiente. No se pudo enviar el correo; genera un nuevo código.'};}
 try{
 if(!db)return fail('Servicio de acceso no disponible.',503);
 if(!path.startsWith('/api/')){
   if(['/admin','/admin.html','/workspace','/workspace.html','/events','/events.html','/library','/library.html'].includes(path)){const u=await auth();if(!u)return redirect('/');if(path.startsWith('/admin')&&u.role!=='admin')return fail('Sin permiso.',403);if(path.startsWith('/library')&&u.role==='couple')return fail('Sin permiso.',403);}
   const response=await ctx.next();const h=new Headers(response.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(response.body,{status:response.status,headers:h});
 }
 if(!['GET','POST'].includes(req.method))return fail('Método no permitido.',405);
 if(req.method==='POST'&&(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json')))return fail('Solicitud no autorizada.',403);
 let b={};if(req.method==='POST'){const raw=await req.text();if(raw.length>(path==='/api/event/save'||path==='/api/library'?800000:64000))return fail('Solicitud demasiado grande.',413);try{b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();}catch{return fail('Solicitud inválida.');}}
 if(path==='/api/health'&&req.method==='GET'){await first('SELECT 1 AS ok');return json({ok:true,database:'connected',emailConfigured:mailReady()});}
 if(path==='/api/login'&&req.method==='POST'){
   const e=cleanEmail(b.email);if(!emailOK(e)||!passwordOK(b.password))return fail('Credenciales inválidas.',401);
   if(await throttle(e,'login'))return fail('Demasiados intentos. Intenta más tarde.',429);
   const u=await first('SELECT * FROM users WHERE email=?',e);
   const calculated=await derive(b.password,u?.salt||'00000000000000000000000000000000');
   if(!u||u.status!=='active'||!equal(calculated,u.password_hash))return fail('Credenciales inválidas.',401);
   return startSession(u);
 }
 if(path==='/api/activate'&&req.method==='POST'){
   const e=cleanEmail(b.email),t=typeof b.code==='string'?b.code.trim():'';
   if(!emailOK(e)||!passwordOK(b.password)||t.length<32||t.length>128)return fail('Correo, código o contraseña inválidos. Mínimo 10 caracteres.');
   if(await throttle(e,'activate'))return fail('Demasiados intentos. Intenta más tarde.',429);
   const h=await hash(t),u=await first("SELECT u.* FROM users u JOIN invitations i ON i.user_id=u.id WHERE u.email=? AND u.status='pending' AND i.token_hash=? AND i.used_at IS NULL AND i.expires_at>?",e,h,now);
   if(!u)return fail('Código inválido, vencido o utilizado.',401);
   const salt=hex(bytes(16)),p=await derive(b.password,salt);
   const result=await db.batch([stmt("UPDATE users SET password_hash=?,salt=?,status='active' WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM invitations WHERE user_id=? AND token_hash=? AND used_at IS NULL AND expires_at>?)",p,salt,u.id,u.id,h,now),stmt("UPDATE invitations SET used_at=? WHERE user_id=? AND token_hash=? AND used_at IS NULL AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='active')",now,u.id,h,u.id)]);
   if(result[0].meta.changes!==1)return fail('Código inválido o utilizado.',401);
   return startSession(u);
 }
 const actor=await auth();if(!actor)return fail('Inicia sesión.',401);
 if(path==='/api/me'&&req.method==='GET')return json({user:publicUser(actor)});
 if(path==='/api/logout'&&req.method==='POST'){await run('DELETE FROM sessions WHERE token_hash=?',await hash(cookie()));return json({ok:true},200,{'Set-Cookie':clearCookie});}

 const all=async(sql,...args)=>(await stmt(sql,...args).all()).results;
 const parse=x=>JSON.parse(x);
 const clean=x=>typeof x==='string'?x.trim():'';
 async function eventAccess(id){if(typeof id!=='string'||id.length>80)return null;return first("SELECT e.*,p.snapshot_json,p.state_json,p.revision,p.is_demo,p.room_id FROM events e JOIN event_plans p ON p.event_id=e.id JOIN users o ON o.id=e.owner_id WHERE e.id=? AND o.status='active' AND (?='admin' OR (?='planner' AND e.owner_id=?) OR (?='couple' AND EXISTS(SELECT 1 FROM event_members m WHERE m.event_id=e.id AND m.user_id=?)))",id,actor.role,actor.role,actor.id,actor.role,actor.id);}
 const manage=e=>actor.role==='admin'||actor.role==='planner'&&actor.id===e.owner_id;
 if(path==='/api/events'&&req.method==='GET'){const rows=await all("SELECT e.id,e.name,e.event_date,p.is_demo,p.room_id,r.name AS room_name,v.name AS venue_name FROM events e JOIN event_plans p ON p.event_id=e.id JOIN users o ON o.id=e.owner_id LEFT JOIN rooms r ON r.id=p.room_id LEFT JOIN venues v ON v.id=r.venue_id WHERE o.status='active' AND (?='admin' OR (?='planner' AND e.owner_id=?) OR (?='couple' AND EXISTS(SELECT 1 FROM event_members m WHERE m.event_id=e.id AND m.user_id=?))) ORDER BY e.event_date,e.created_at DESC LIMIT 500",actor.role,actor.role,actor.id,actor.role,actor.id);return json({events:rows,user:publicUser(actor),emailConfigured:mailReady()});}
 if(path==='/api/events'&&req.method==='POST'){
 if(actor.role==='couple')return fail('Sin permiso.',403);const name=clean(b.name),date=clean(b.date);if(!D.str(name,120)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return fail('Nombre y fecha válidos requeridos.');
 let snap,roomId=null;const demo=b.demo===true;if(demo){snap={room:E.room,catalog:{tables:E.tables,chairs:E.chairs},venueName:'Recinto ficticio',roomName:'Salón de prueba'};}else{const r=await first("SELECT r.*,v.name AS venue_name,c.catalog_json FROM rooms r JOIN venues v ON v.id=r.venue_id JOIN furniture_catalogs c ON c.venue_id=v.id WHERE r.id=? AND r.active=1 AND v.active=1",clean(b.roomId));if(!r)return fail('Selecciona un salón con mobiliario configurado.');snap={room:parse(r.geometry_json),catalog:parse(r.catalog_json),venueName:r.venue_name,roomName:r.name};if(!D.room(snap.room)||!D.catalog(snap.catalog))return fail('El catálogo o plano no está validado.');roomId=r.id;}
 const id=crypto.randomUUID(),state={guests:[],tables:[]};await db.batch([stmt('INSERT INTO events(id,owner_id,name,event_date,created_at) VALUES(?,?,?,?,?)',id,actor.id,name,date,now),stmt('INSERT INTO event_plans(event_id,room_id,snapshot_json,state_json,updated_at,updated_by,is_demo) VALUES(?,?,?,?,?,?,?)',id,roomId,JSON.stringify(snap),JSON.stringify(state),now,actor.id,demo?1:0)]);return json({id},201);}
 if(path==='/api/event'&&req.method==='GET'){const e=await eventAccess(url.searchParams.get('id'));if(!e)return fail('Evento no encontrado.',404);return json({event:{id:e.id,name:e.name,date:e.event_date,demo:!!e.is_demo},snapshot:parse(e.snapshot_json),state:parse(e.state_json),revision:e.revision,canManage:manage(e)});}
 if(path==='/api/event/save'&&req.method==='POST'){const e=await eventAccess(b.id);if(!e)return fail('Evento no encontrado.',404);if(!D.integer(b.revision,0,2147483646)||b.revision!==e.revision)return fail('Otra persona modificó el evento. Recarga antes de continuar.',409);const snap=parse(e.snapshot_json),old=parse(e.state_json);const state={guests:b.state?.guests,tables:b.state?.tables,room:snap.room};const engine=createEngine(snap.catalog);const err=D.state(state,snap,engine,old,actor.role);if(err)return fail(err);const stored={guests:state.guests.map(g=>({id:g.id,name:g.name,group:g.group,status:g.status,plus:g.plus,authorized:g.authorized??g.plus,phone:g.phone||'',diet:g.diet||'',externalId:g.externalId||'',ref:g.ref??null,avoid:g.avoid||[],avoidNear:g.avoidNear||[]})),tables:state.tables.map(t=>({id:t.id,type:t.type,chair:t.chair,ids:t.ids,x:t.x,y:t.y,angle:t.angle,lock:t.lock}))};const result=await run("UPDATE event_plans SET state_json=?,revision=revision+1,updated_at=?,updated_by=? WHERE event_id=? AND revision=? AND EXISTS(SELECT 1 FROM users u WHERE u.id=? AND u.status='active') AND EXISTS(SELECT 1 FROM events e JOIN users o ON o.id=e.owner_id WHERE e.id=? AND o.status='active' AND (?='admin' OR (?='planner' AND e.owner_id=?) OR (?='couple' AND EXISTS(SELECT 1 FROM event_members m WHERE m.event_id=e.id AND m.user_id=?))))",JSON.stringify(stored),now,actor.id,e.id,b.revision,actor.id,e.id,actor.role,actor.role,actor.id,actor.role,actor.id);if(result.meta.changes!==1)return fail('Conflicto de edición o permiso revocado. Recarga.',409);return json({revision:b.revision+1});}
 if(path==='/api/event/members'){const e=await eventAccess(req.method==='GET'?url.searchParams.get('id'):b.id);if(!e||!manage(e))return fail('Evento no encontrado.',404);if(req.method==='GET')return json({members:await all("SELECT u.id,u.name,u.email,u.status FROM event_members m JOIN users u ON u.id=m.user_id WHERE m.event_id=? AND u.role='couple'",e.id),emailConfigured:mailReady()});
 const email=cleanEmail(b.email),name=clean(b.name),method=b.delivery;if(!emailOK(email)||!D.str(name,120)||!['manual','email'].includes(method))return fail('Revisa nombre y correo.');if(method==='email'&&!mailReady())return fail('Correo no configurado.',503);const exists=await first('SELECT id FROM users WHERE email=?',email);if(exists)return fail('Correo ya registrado. Usa un correo distinto o solicita revisión al administrador.',409);const uid=crypto.randomUUID(),t=token();await db.batch([stmt("INSERT INTO users(id,email,name,role,status,created_at,created_by) VALUES(?,?,?,'couple','pending',?,?)",uid,email,name,now,actor.id),stmt('INSERT INTO event_members(event_id,user_id) VALUES(?,?)',e.id,uid),stmt('INSERT INTO invitations(user_id,token_hash,expires_at) VALUES(?,?,?)',uid,await hash(t),now+1800)]);return json({id:uid,...await delivery(email,t,method)},201);}
 if(path==='/api/event/member-status'&&req.method==='POST'){const e=await eventAccess(b.id);if(!e||!manage(e))return fail('Evento no encontrado.',404);const u=await first("SELECT u.* FROM users u JOIN event_members m ON m.user_id=u.id WHERE m.event_id=? AND u.id=? AND u.role='couple'",e.id,clean(b.userId));if(!u)return fail('Cuenta no encontrada.',404);if(b.action==='disable'){await db.batch([stmt("UPDATE users SET status='disabled' WHERE id=?",u.id),stmt('DELETE FROM sessions WHERE user_id=?',u.id),stmt('UPDATE invitations SET used_at=? WHERE user_id=? AND used_at IS NULL',now,u.id)]);return json({ok:true});}if(b.action==='renew'&&u.status==='pending'){const method=b.delivery;if(!['manual','email'].includes(method)||method==='email'&&!mailReady())return fail('Método no disponible.');const t=token();await run('UPDATE invitations SET token_hash=?,expires_at=?,used_at=NULL WHERE user_id=?',await hash(t),now+1800,u.id);return json(await delivery(u.email,t,method));}return fail('Acción no disponible.');}
 if(path==='/api/library'&&req.method==='GET'){if(actor.role==='couple')return fail('Sin permiso.',403);const admin=actor.role==='admin';const venues=await all("SELECT * FROM venues WHERE active=1 OR ?=1 ORDER BY name",admin?1:0),rooms=await all("SELECT r.* FROM rooms r JOIN venues v ON v.id=r.venue_id WHERE (r.active=1 AND v.active=1) OR ?=1 ORDER BY r.name",admin?1:0),providers=await all("SELECT * FROM providers WHERE active=1 OR ?=1 ORDER BY name",admin?1:0),links=await all("SELECT vp.* FROM venue_providers vp JOIN venues v ON v.id=vp.venue_id JOIN providers p ON p.id=vp.provider_id WHERE (v.active=1 AND p.active=1) OR ?=1",admin?1:0),catalogs=await all("SELECT c.* FROM furniture_catalogs c JOIN venues v ON v.id=c.venue_id WHERE v.active=1 OR ?=1",admin?1:0);return json({venues,rooms:rooms.map(({geometry_json,...r})=>({...r,geometry:parse(geometry_json)})),providers,links,catalogs:catalogs.map(({catalog_json,...c})=>({...c,catalog:parse(catalog_json)})),canEdit:admin});}
 if(path==='/api/library'&&req.method==='POST'){if(actor.role!=='admin')return fail('Sin permiso.',403);const id=clean(b.id)||crypto.randomUUID(),name=clean(b.name),active=b.active===false?0:1;if(b.kind==='venue'){if(!D.str(name,120)||clean(b.address).length>300||clean(b.mapUrl).length>1000||clean(b.mapUrl)&&!/^https:\/\//.test(clean(b.mapUrl)))return fail('Datos del lugar inválidos.');await run("INSERT INTO venues(id,name,address,map_url,active,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,address=excluded.address,map_url=excluded.map_url,active=excluded.active",id,name,clean(b.address),clean(b.mapUrl),active,now);}
 else if(b.kind==='room'){const venueId=clean(b.venueId);if(!D.str(name,120)||!D.room(b.geometry)||!await first('SELECT id FROM venues WHERE id=?',venueId))return fail('Valida las dimensiones, capacidad y obstáculos del salón.');const prior=await first('SELECT venue_id FROM rooms WHERE id=?',id);if(prior&&prior.venue_id!==venueId)return fail('No puedes trasladar un salón a otro lugar.');await run("INSERT INTO rooms(id,venue_id,name,geometry_json,active,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,geometry_json=excluded.geometry_json,active=excluded.active",id,venueId,name,JSON.stringify(b.geometry),active,now);}
 else if(b.kind==='provider'){if(!D.str(name,120)||clean(b.contact).length>200||clean(b.category).length>120)return fail('Datos del proveedor inválidos.');await run("INSERT INTO providers(id,name,contact,category,active,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,contact=excluded.contact,category=excluded.category,active=excluded.active",id,name,clean(b.contact),clean(b.category),active,now);}
 else if(b.kind==='link'){if(!await first('SELECT id FROM venues WHERE id=?',clean(b.venueId))||!await first('SELECT id FROM providers WHERE id=?',clean(b.providerId)))return fail('Lugar o proveedor inválido.');await run('INSERT OR IGNORE INTO venue_providers(venue_id,provider_id) VALUES(?,?)',b.venueId,b.providerId);}
 else if(b.kind==='catalog'){const venueId=clean(b.venueId);if(!D.catalog(b.catalog)||!await first('SELECT id FROM venues WHERE id=?',venueId))return fail('Revisa medidas, capacidades por silla y composición imperial.');const providers=new Set((await all('SELECT provider_id FROM venue_providers WHERE venue_id=?',venueId)).map(p=>p.provider_id));if([...b.catalog.tables,...b.catalog.chairs].some(m=>m.providerId&&!providers.has(m.providerId)))return fail('Asocia primero el proveedor al recinto.');await run("INSERT INTO furniture_catalogs(id,venue_id,catalog_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(venue_id) DO UPDATE SET catalog_json=excluded.catalog_json,updated_at=excluded.updated_at",id,venueId,JSON.stringify(b.catalog),now);}
 else return fail('Tipo no válido.');return json({ok:true,id});}

 if(actor.role!=='admin')return fail('Sin permiso.',403);
 if(path==='/api/users'&&req.method==='GET'){const search=(url.searchParams.get('q')||'').trim().slice(0,120),page=Math.max(1,Math.min(1000,Number.parseInt(url.searchParams.get('page')||'1',10)||1)),q='%'+search+'%';const rows=await stmt("SELECT id,email,name,company,role,status,created_at FROM users WHERE name LIKE ? OR email LIKE ? OR company LIKE ? ORDER BY created_at DESC,id LIMIT 21 OFFSET ?",q,q,q,(page-1)*20).all();return json({users:rows.results.slice(0,20),hasNext:rows.results.length>20,page,emailConfigured:mailReady()});}
 if(path==='/api/users'&&req.method==='POST'){
   const e=cleanEmail(b.email),name=typeof b.name==='string'?b.name.trim():'',company=typeof b.company==='string'?b.company.trim():'',method=b.delivery;
   if(!emailOK(e)||!name||name.length>120||company.length>160||!['manual','email'].includes(method))return fail('Revisa nombre, correo y método de activación.');
   if(method==='email'&&!mailReady())return fail('Envío de correo aún no configurado.',503);
   if(await first('SELECT id FROM users WHERE email=?',e))return fail('Este correo ya está registrado.',409);
   const id=crypto.randomUUID(),t=token(),h=await hash(t);
   await db.batch([stmt("INSERT INTO users(id,email,name,company,role,status,created_at,created_by) VALUES(?,?,?,?,'planner','pending',?,?)",id,e,name,company,now,actor.id),stmt('INSERT INTO invitations(user_id,token_hash,expires_at) VALUES(?,?,?)',id,h,now+1800),stmt("INSERT INTO audit_log(actor_id,action,target_id,created_at) VALUES(?,'create_user',?,?)",actor.id,id,now)]);
   return json({id,status:'pending',expiresIn:1800,...await delivery(e,t,method)},201);
 }
 if(path==='/api/users/status'&&req.method==='POST'){
   if(typeof b.id!=='string'||!['active','disabled'].includes(b.status))return fail('Acción inválida.');
   const target=await first("SELECT * FROM users WHERE id=? AND role='planner'",b.id);if(!target)return fail('Usuario no encontrado.',404);
   if(b.status==='active'&&target.status!=='disabled')return fail('El usuario no está desactivado.');
   const nextStatus=b.status==='active'&&!target.password_hash?'pending':b.status;
   await db.batch([stmt("UPDATE users SET status=? WHERE id=? AND role='planner'",nextStatus,target.id),stmt('DELETE FROM sessions WHERE user_id=?',target.id),stmt('UPDATE invitations SET used_at=? WHERE user_id=? AND used_at IS NULL',now,target.id),stmt("INSERT INTO audit_log(actor_id,action,target_id,created_at) VALUES(?,?,?,?)",actor.id,b.status==='active'?'enable_user':'disable_user',target.id,now)]);
   return json({ok:true});
 }
 if(path==='/api/users/invite'&&req.method==='POST'){
   const method=b.delivery;if(typeof b.id!=='string'||!['manual','email'].includes(method))return fail('Solicitud inválida.');
   if(method==='email'&&!mailReady())return fail('Envío de correo aún no configurado.',503);
   const u=await first("SELECT * FROM users WHERE id=? AND role='planner' AND status='pending'",b.id);if(!u)return fail('Solo usuarios pendientes pueden recibir otro código.',409);
   const t=token(),h=await hash(t);await db.batch([stmt('INSERT INTO invitations(user_id,token_hash,expires_at,used_at) VALUES(?,?,?,NULL) ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,used_at=NULL',u.id,h,now+1800),stmt("INSERT INTO audit_log(actor_id,action,target_id,created_at) VALUES(?,'renew_invite',?,?)",actor.id,u.id,now)]);
   return json({status:'pending',expiresIn:1800,...await delivery(u.email,t,method)});
 }
 return fail('Ruta no encontrada.',404);
 }catch(e){return fail('No se pudo completar la operación. Intenta de nuevo.',500);}
}
