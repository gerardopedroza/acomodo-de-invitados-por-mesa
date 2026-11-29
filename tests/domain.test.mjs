import { E,createEngine } from '../src/engine.mjs';
import { D } from '../src/domain.mjs';
const snap={room:E.room,catalog:{tables:E.tables,chairs:E.chairs}};
const s={room:snap.room,guests:[{id:1,name:'Prueba',group:'Familia',status:'yes',plus:2}],tables:[{id:1,type:'round',chair:0,ids:[1],x:null,y:null,angle:0,lock:false}]};
const cases=[
['borrador válido',D.state(s,snap,E,s,'planner')===null],
['duplicado',D.state({...s,tables:[...s.tables,{...s.tables[0],id:2}]},snap,E,s,'planner')!==null],
['novios no cambian asistentes',D.state({...s,guests:[{...s.guests[0],plus:4}]},snap,E,s,'couple')!==null],
['novios clasifican',D.state({...s,guests:[{...s.guests[0],group:'Amigos'}]},snap,E,s,'couple')===null],
['matriz válida',D.catalog(snap.catalog)],
['catálogo dinámico',createEngine({tables:[{id:'round',name:'Redonda',w:1.5,h:1.5,c:[7],units:1}],chairs:[{name:'Silla',w:.5,d:.5}]}).cap({type:'round',chair:0})===7],
['bloqueo servidor',D.state({...s,tables:[{...s.tables[0],ids:[]}]},snap,E,{...s,tables:[{...s.tables[0],lock:true}]},'planner')!==null],
['otro organizador',!D.canAccess({role:'planner',id:'b'},{owner_id:'a'},false)],
['novios con vínculo',D.canAccess({role:'couple',id:'b'},{owner_id:'a'},true)],
['novios sin vínculo',!D.canAccess({role:'couple',id:'b'},{owner_id:'a'},false)]
];for(const [n,ok] of cases){if(!ok)throw Error(n);console.log('OK '+n);}
