import {digest} from './sam-auth.mjs';
import {refreshConfirmed} from './sam-confirmed.mjs';
import {createEngine} from '../src/engine.mjs';
import {F} from '../src/furniture-geometry.mjs';
import {M} from '../src/montage.mjs';
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const eq=(a,b)=>a.length===b.length&&[...a].reduce((d,x,i)=>d|(x.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const round=n=>Number(n.toFixed(5));
export function projectMontage(snap,state){
 const room=snap.room,E=createEngine(snap.catalog),s={...state,room};
 const issues=M.issues(s,E);if(issues.length)return {error:'Montaje no listo: '+issues[0]};
 const byId=new Map(),tables=s.tables.map(t=>{for(const g of t.ids)byId.set(g,t.id);return {number:t.id,capacity:E.cap(t),x:round(t.x),y:round(t.y),angle:t.angle,parts:F.world(E.furnitureGeometry(t),t).parts.map(poly=>poly.map(p=>p.map(round)))}});
 const guests=[];for(const g of s.guests.filter(x=>E.count(x)>0)){
 if(g.status!=='yes'||!String(g.externalId||'').startsWith('sam:')||!id(g.externalId.slice(4))||!byId.has(g.id))return {error:'Hay invitados sin confirmación o identificador CRM'};
 guests.push({id:g.externalId.slice(4),name:g.name,companions:g.plus,table:byId.get(g.id)});
 }
 const access=room.obstacles.filter(o=>o.kind==='access'&&Number.isFinite(o.direction));
 let entrance=null;if(access.length===1){const o=access[0],center=o.points?o.points.reduce((a,p)=>[a[0]+p[0]/o.points.length,a[1]+p[1]/o.points.length],[0,0]):[o.x+o.w/2,o.y+o.h/2];entrance={x:round(center[0]),y:round(center[1]),angle:o.direction}}
 const obstacles=room.obstacles.map(o=>({name:String(o.name||''),kind:String(o.kind||'generic'),points:(o.points||F.transform(F.rect(o.w,o.h),o.x+o.w/2,o.y+o.h/2,o.angle||0)).map(p=>p.map(round))}));
 return {room:{w:room.w,h:room.h,perimeter:room.perimeter||[[0,0],[room.w,0],[room.w,room.h],[0,room.h]],obstacles},tables,guests,entrance};
}
export async function approvedMontage(r,env){
 const secret=env.SAM_SEATING_SECRET,a=r.headers.get('Authorization')||'',u=new URL(r.url),c=u.searchParams.get('company'),w=u.searchParams.get('wedding'),event=u.searchParams.get('event');
 if(r.method!=='GET'||typeof secret!=='string'||secret.length<32||a.length>1024||!eq(await digest(a),await digest('Bearer '+secret)))return json({error:'No autorizado'},403);
 if(![c,w,event].every(id))return json({error:'Vínculo inválido'},400);
 const q=()=>env.DB.prepare("SELECT e.*,p.snapshot_json,p.state_json,p.revision,a.revision AS approved_revision,a.state_json AS approved_state,a.snapshot_json AS approved_snapshot FROM sam_seating_links l JOIN sam_seating_targets t ON t.company_id=l.company_id AND t.enabled=1 JOIN events e ON e.id=l.event_id AND e.owner_id=t.owner_id JOIN users u ON u.id=e.owner_id AND u.status='active' JOIN event_plans p ON p.event_id=e.id LEFT JOIN montage_approval a ON a.event_id=e.id WHERE l.company_id=? AND l.wedding_id=? AND l.event_id=? AND t.owner_id=? AND t.workspace_id=?").bind(c,w,event,u.searchParams.get('account'),u.searchParams.get('workspace')).first();
 try{
 let e=await q();if(!e)return json({error:'Montaje no vinculado'},404);
 const sync=await refreshConfirmed(env,e);if(sync.status==='blocked')return json({error:sync.error},409);
 if(sync.status==='synced')return json({error:'Confirmados actualizados; aprueba el nuevo montaje'},409);
 if(e.approved_revision!==e.revision||!e.approved_state||!e.approved_snapshot)return json({error:'Se requiere aprobar la última versión del montaje'},409);
 const plan=projectMontage(JSON.parse(e.approved_snapshot),JSON.parse(e.approved_state));if(plan.error)return json(plan,409);
 const fresh=await q();if(!fresh||fresh.revision!==e.revision||fresh.approved_revision!==e.revision)return json({error:'Montaje cambió'},409);
 return json({company:c,wedding:w,event,revision:e.revision,...plan});
 }catch{return json({error:'No fue posible obtener el montaje'},503)}
}
export async function notifyReception(env,event){
 try{
 const link=await env.DB.prepare("SELECT company_id,wedding_id FROM sam_seating_links WHERE event_id=?").bind(event).first();
 if(!link||!env.SAM_SEATING_SECRET)return;
 const u=new URL('https://crm-sam.pages.dev/api/sam-montage');u.search=new URLSearchParams({module:'seating',company:link.company_id,wedding:link.wedding_id,event});
 await fetch(u,{method:'POST',headers:{Authorization:'Bearer '+env.SAM_SEATING_SECRET},redirect:'error'});
 }catch{/* Reception retries on opening; approval remains saved. */}
}
