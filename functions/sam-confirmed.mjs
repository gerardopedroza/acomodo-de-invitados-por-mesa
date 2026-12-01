import {D} from '../src/domain.mjs';
import {createEngine} from '../src/engine.mjs';
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
export function mergeConfirmed(old,rows,snap){
 if(!Array.isArray(rows)||rows.length>1000)return {error:'Lista excede el límite de acomodo'};
 const keys=new Set(),phones=new Set(),byId=new Map(old.guests.map(g=>[g.externalId,g]));let nextId=Math.max(0,...old.guests.map(g=>g.id))+1;
 const incoming=[];
 for(const row of rows){
 if(!row||!id(row.id)||keys.has(row.id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>160||typeof row.relationship!=='string'||typeof row.group_key!=='string'||typeof row.phone!=='string'||row.phone&&!/^\+[1-9]\d{7,14}$/.test(row.phone)||row.phone&&phones.has(row.phone)||!Number.isInteger(row.authorized)||row.authorized<0||row.authorized>30||!Number.isInteger(row.companions)||row.companions<0||row.companions>row.authorized||typeof row.dietary!=='string'||row.dietary.length>240)return {error:'Datos de confirmados exceden las reglas de acomodo; revisa el expediente'};
 keys.add(row.id);if(row.phone)phones.add(row.phone);
 const externalId='sam:'+row.id,prior=byId.get(externalId);
 if(old.guests.some(g=>g.externalId!==externalId&&row.phone&&String(g.phone||'').replace(/^\+/,'')===row.phone.slice(1)))return {error:'Conflicto con invitado existente; no se fusionaron registros'};
 incoming.push({row,guest:{...(prior||{id:nextId++,avoid:[],avoidNear:[],mustWith:[],preferNear:[]}),name:row.name,group:(row.relationship||row.group_key||'Sin relación definida').slice(0,120),phone:row.phone,status:'yes',plus:row.companions,authorized:row.authorized,diet:row.dietary,externalId,ref:null}});
 }
 const refs=new Map(incoming.map(x=>[x.row.id,x.guest.id]));
 for(const x of incoming)x.guest.ref=refs.get(x.row.reference_id)||null;
 const guests=old.guests.filter(g=>!String(g.externalId||'').startsWith('sam:')).concat(old.guests.filter(g=>String(g.externalId||'').startsWith('sam:')&&!keys.has(g.externalId.slice(4))).map(g=>({...g,status:'cancelled',plus:0})),incoming.map(x=>x.guest)).sort((a,b)=>a.id-b.id);
 const active=new Set(guests.filter(g=>g.status!=='cancelled'&&g.status!=='no').map(g=>g.id));
 const engine=createEngine(snap.catalog),tables=old.tables.map(t=>({...t,ids:t.ids.filter(i=>active.has(i))})),state={guests,tables,room:snap.room};
 for(const t of tables){
 if(engine.occ(state,t)>engine.cap(t)){
 if(t.lock)return {error:'Mesa bloqueada con nueva ocupación; desbloquéala para sincronizar'};
 const increased=new Set(incoming.filter(x=>{const p=byId.get(x.guest.externalId);return p&&p.plus<x.guest.plus}).map(x=>x.guest.id));
 t.ids=t.ids.filter(i=>!increased.has(i));
 }
 }
 const invalid=D.state(state,snap,engine,old,'planner');if(invalid)return {error:invalid};
 const result={guests,tables};
 return {state:result,changed:JSON.stringify(result)!==JSON.stringify({guests:old.guests,tables:old.tables})};
}
export async function refreshConfirmed(env,event){
 const db=env.DB;
 const link=await db.prepare("SELECT l.company_id,l.wedding_id,t.owner_id,t.workspace_id FROM sam_seating_links l JOIN sam_seating_targets t ON t.company_id=l.company_id AND t.enabled=1 WHERE l.event_id=? AND t.owner_id=?").bind(event.id,event.owner_id).first();
 if(!link)return {status:'standalone'};
 if(typeof env.SAM_SEATING_SECRET!=='string'||env.SAM_SEATING_SECRET.length<32)return {status:'blocked',error:'Integración no configurada'};
 try{
 const u=new URL('https://crm-sam.pages.dev/api/sam-confirmed');u.search=new URLSearchParams({module:'seating',company:link.company_id,wedding:link.wedding_id,event:event.id,account:link.owner_id,workspace:link.workspace_id});
 const response=await fetch(u,{headers:{Authorization:'Bearer '+env.SAM_SEATING_SECRET},redirect:'error',cache:'no-store'});
 const p=await response.json();if(!response.ok||p.company!==link.company_id||p.wedding!==link.wedding_id||p.event!==event.id)return {status:'blocked',error:p.error||'Confirmados no disponibles'};
 const old=JSON.parse(event.state_json),snap=JSON.parse(event.snapshot_json),merge=mergeConfirmed(old,p.guests,snap);
 if(merge.error)return {status:'blocked',error:merge.error};
 if(!merge.changed)return {status:'current'};
 const next=JSON.stringify(merge.state),q=await db.prepare("UPDATE event_plans SET state_json=?,revision=revision+1,updated_at=unixepoch(),updated_by=? WHERE event_id=? AND revision=? AND EXISTS(SELECT 1 FROM sam_seating_links l JOIN sam_seating_targets t ON t.company_id=l.company_id AND t.enabled=1 WHERE l.event_id=event_plans.event_id AND t.owner_id=?)").bind(next,event.owner_id,event.id,event.revision,event.owner_id).run();
 return q.meta.changes===1?{status:'synced'}:{status:'blocked',error:'El montaje cambió; recarga'};
 }catch{return {status:'blocked',error:'No fue posible consultar los confirmados'}}
}
