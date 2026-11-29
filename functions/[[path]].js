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
   if(['/admin','/admin.html','/workspace','/workspace.html'].includes(path)){const u=await auth();if(!u)return redirect('/');if(path.startsWith('/admin')&&u.role!=='admin')return fail('Sin permiso.',403);if(path.startsWith('/workspace')&&!['admin','planner'].includes(u.role))return fail('Acceso todavía no habilitado.',403);}
   const response=await ctx.next();const h=new Headers(response.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(response.body,{status:response.status,headers:h});
 }
 if(!['GET','POST'].includes(req.method))return fail('Método no permitido.',405);
 if(req.method==='POST'&&(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json')))return fail('Solicitud no autorizada.',403);
 let b={};if(req.method==='POST'){const raw=await req.text();if(raw.length>16000)return fail('Solicitud demasiado grande.',413);try{b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();}catch{return fail('Solicitud inválida.');}}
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
