import {digest,random,isToken,call,redeem,sameGrant} from './sam-auth.mjs';
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const err=(error,status=409)=>json({error},status);
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&[...a].reduce((n,c,i)=>n|(c.charCodeAt(0)^b.charCodeAt(i)),0)===0;
export function payload(p){const e=p?.event;if(!p||!['company','wedding','account','workspace'].every(k=>id(p[k]))||!Number.isSafeInteger(p.revision)||p.revision<1||!e||typeof e.name!=='string'||!e.name.trim()||e.name.trim().length>120||typeof e.location!=='string'||!e.location.trim()||e.location.trim().length>200||typeof e.event_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)||!Number.isFinite(Date.parse(e.event_date))||new Date(e.event_date).toISOString().slice(0,10)!==e.event_date)return null;return {...p,event:{name:e.name.trim(),event_date:e.event_date,location:e.location.trim()}}}
const join=" FROM sam_seating_links l JOIN sam_seating_targets t ON t.company_id=l.company_id AND t.enabled=1 JOIN events e ON e.id=l.event_id AND e.owner_id=t.owner_id JOIN users u ON u.id=e.owner_id AND u.status='active' AND u.role='planner' ";
export async function syncSeating(r,env){
 if(r.method!=='POST')return err('Método no permitido',405);
 const secret=env.SAM_SEATING_SECRET,a=r.headers.get('Authorization')||'';
 if(typeof secret!=='string'||secret.length<32)return err('Integración no configurada',503);
 if(a.length>1024||!eq(await digest(a),await digest('Bearer '+secret)))return err('No autorizado',403);
 const raw=await r.text();if(raw.length>8192)return err('Solicitud demasiado grande',413);
 let p;try{p=payload(JSON.parse(raw))}catch{return err('Datos inválidos',400)}if(!p)return err('Datos inválidos',400);
 const db=env.DB,s=(q,...v)=>db.prepare(q).bind(...v);
 try{
 const t=await s("SELECT t.owner_id FROM sam_seating_targets t JOIN users u ON u.id=t.owner_id AND u.status='active' AND u.role='planner' WHERE t.company_id=? AND t.owner_id=? AND t.workspace_id=? AND t.enabled=1",p.company,p.account,p.workspace).first();
 if(!t)return err('Cuenta no autorizada');
 if(await s('SELECT 1 FROM sam_seating_deleted WHERE company_id=? AND wedding_id=?',p.company,p.wedding).first())return err('Evento eliminado; requiere revisión');
 const l=await s('SELECT l.*,e.name,e.event_date,p.event_id AS planned'+join+'LEFT JOIN event_plans p ON p.event_id=e.id WHERE l.company_id=? AND l.wedding_id=?',p.company,p.wedding).first();
 const snap=JSON.stringify(p.event);
 if(l){
 if(p.revision<=l.revision)return p.revision===l.revision&&l.source_json!==snap?err('Revisión reutilizada'):json({id:l.event_id,revision:l.revision});
 const old=JSON.parse(l.source_json);
 if(l.name!==old.name||l.event_date!==old.event_date||l.planned&&old.location!==p.event.location)return err('Cambios locales o cambio de recinto; requiere revisión');
 await db.batch([s('UPDATE events SET name=?,event_date=? WHERE id=? AND owner_id=? AND name=? AND event_date=?',p.event.name,p.event.event_date,l.event_id,t.owner_id,l.name,l.event_date),s("UPDATE sam_seating_links SET revision=CASE WHEN revision=? AND EXISTS(SELECT 1 FROM events e WHERE e.id=event_id AND e.name=? AND e.event_date=?) THEN ? ELSE NULL END,source_json=? WHERE company_id=? AND wedding_id=?",l.revision,p.event.name,p.event.event_date,p.revision,snap,p.company,p.wedding)]);
 return json({id:l.event_id,revision:p.revision});
 }
 const eid='sam-'+await digest(p.company+'\n'+p.wedding);
 await db.batch([s('INSERT INTO events(id,owner_id,name,event_date,created_at) VALUES(?,?,?,?,?)',eid,t.owner_id,p.event.name,p.event.event_date,Math.floor(Date.now()/1000)),s('INSERT INTO sam_seating_links(company_id,wedding_id,event_id,revision,source_json) VALUES(?,?,?,?,?)',p.company,p.wedding,eid,p.revision,snap)]);
 return json({id:eid,revision:p.revision},201);
 }catch{return err('No fue posible sincronizar; reintenta')}
}
export async function seatingLogin(r,env){
 const d=await redeem(r,env,'seating');if(!d)return err('Acceso integrado inválido o vencido',403);
 const db=env.DB,s=(q,...v)=>db.prepare(q).bind(...v);
 const row=await s('SELECT e.id'+join+'WHERE l.company_id=? AND l.wedding_id=? AND e.id=? AND t.owner_id=? AND t.workspace_id=?',d.company,d.wedding,d.event,d.account,d.workspace).first();if(!row)return err('Vínculo no autorizado',403);
 const token='sam-'+random(),expiry=Math.min(d.expires_at,Math.floor(Date.now()/1000)+900);
 await s('INSERT INTO sam_seating_sessions VALUES(?,?,?,?,?,?,?,?)',await digest(token),d.grant,d.company,d.wedding,d.event,d.account,d.workspace,expiry).run();
 const planned=await s('SELECT event_id FROM event_plans WHERE event_id=?',d.event).first();
 return new Response(null,{status:303,headers:{Location:planned?'/workspace.html?id='+encodeURIComponent(d.event):'/sam-room','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':'__Host-atelier='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=900'}});
}
export async function seatingSession(env,t){
 if(!isToken(t))return null;
 const s=await env.DB.prepare('SELECT s.*,u.id,u.email,u.name,u.company,u.role,u.status,l.source_json'+join+'JOIN sam_seating_sessions s ON s.company_id=l.company_id AND s.wedding_id=l.wedding_id AND s.event_id=e.id AND s.account_id=t.owner_id AND s.workspace_id=t.workspace_id WHERE s.token_hash=? AND s.expires_at>unixepoch()').bind(await digest(t)).first();
 return s&&sameGrant(s,await call(env,'seating','check',{grant:s.grant_hash}))?{...s,samEvent:s.event_id}:null;
}
export function scopedRoute(path,method,id,target){
 if(path==='/api/me'||path==='/api/logout')return true;
 if(path==='/api/events')return method==='GET';
 if(!['/api/event','/api/event/approval','/api/event/approve','/api/event/rooms','/api/event/change-room','/api/event/save'].includes(path))return false;
 return id===target;
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function selectRoom(r,env,actor,D){
 if(!actor?.samEvent)return err('Acceso integrado requerido',403);
 const db=env.DB,s=(q,...v)=>db.prepare(q).bind(...v),id=actor.samEvent,source=JSON.parse(actor.source_json);
 const dest='/workspace.html?id='+encodeURIComponent(id),redirect=()=>new Response(null,{status:303,headers:{Location:dest,'Cache-Control':'no-store'}});
 if(await s('SELECT event_id FROM event_plans WHERE event_id=?',id).first())return redirect();
 const venue=(await s('SELECT id,name FROM venues WHERE active=1 AND name=? COLLATE NOCASE LIMIT 2',source.location).all()).results;
 const rooms=venue.length===1?(await s("SELECT r.id,r.name,r.geometry_json,r.venue_id,'general' AS kind FROM rooms r WHERE r.venue_id=? AND r.active=1",venue[0].id).all()).results:[];
 if(venue.length===1)rooms.push(...(await s("SELECT id,name,geometry_json,venue_id,'private' AS kind FROM private_rooms WHERE owner_id=? AND venue_id=?",actor.id,venue[0].id).all()).results);
 if(!venue.length)rooms.push(...(await s("SELECT id,name,geometry_json,venue_id,'private' AS kind FROM private_rooms WHERE owner_id=? AND venue_id IS NULL AND venue_name=? COLLATE NOCASE",actor.id,source.location).all()).results);
 const choices=rooms.filter(x=>{try{return D.room(JSON.parse(x.geometry_json))}catch{return false}});
 if(r.method==='POST'){
 if(r.headers.get('Origin')!==new URL(r.url).origin)return err('Origen no autorizado',403);
 const f=await r.formData(),room=choices.find(x=>x.kind+':'+x.id===f.get('room'));if(!room)return err('Salón no disponible');
 const cr=room.venue_id?await s('SELECT catalog_json FROM furniture_catalogs WHERE venue_id=?',room.venue_id).first():null;
 const global=cr||await s("SELECT catalog_json FROM global_furniture WHERE id='global'").first();
 const catalog=global?JSON.parse(global.catalog_json):null;if(!D.catalog(catalog))return err('Falta configurar el mobiliario');
 const snap={room:JSON.parse(room.geometry_json),catalog,venueName:venue[0]?.name||source.location,roomName:room.name,venueId:room.venue_id||null,...(room.kind==='private'?{privateRoomId:room.id}:{})};
 await s("INSERT INTO event_plans(event_id,room_id,snapshot_json,state_json,updated_at,updated_by,is_demo) SELECT ?,?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM sam_seating_links l JOIN events e ON e.id=l.event_id WHERE l.event_id=? AND e.owner_id=? AND l.source_json=?) ON CONFLICT(event_id) DO NOTHING",id,room.kind==='general'?room.id:null,JSON.stringify(snap),JSON.stringify({guests:[],tables:[]}),Math.floor(Date.now()/1000),actor.id,id,actor.id,actor.source_json).run();
 return await s('SELECT event_id FROM event_plans WHERE event_id=?',id).first()?redirect():err('El expediente cambió; vuelve al CRM');
 }
 if(r.method!=='GET')return err('Método no permitido',405);
 const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Seleccionar salón</title><link rel="stylesheet" href="/src/style.css"><body><section><h1>'+esc(source.name)+'</h1><p>'+esc(source.location)+'</p><h2>Selecciona el salón del evento</h2>'+(choices.length?'<form method="post"><label>Salón <select name="room" required>'+choices.map(x=>'<option value="'+esc(x.kind+':'+x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label><button class="primary">Abrir acomodo</button></form>':'<p>No hay salones validados asociados de forma inequívoca a este recinto. Contacta al administrador.</p>')+'<p><a href="https://crm-sam.pages.dev/">Regresar a CRM-SAM</a></p></section></body></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer'}});
}
