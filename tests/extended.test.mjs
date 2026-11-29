import { G } from '../src/geometry.mjs';
import { D } from '../src/domain.mjs';
import { E,createEngine } from '../src/engine.mjs';
import { csv,prepare,template } from '../src/spreadsheet.mjs';
const room={w:10,h:10,maxGuests:50,clearance:.4,scaleValidated:true,perimeter:[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10]],obstacles:[{name:'Columna',points:[[1,6],[2,6],[2,7],[1,7]]}]};
const data=prepare(csv('Nombre,Relación,Asistencia,Acompañantes autorizados,Acompañantes confirmados\n"Ana, prueba",Familia,Si,2,2\nB,Amigos,Pendiente,1,0'),[]);
const catalog={chairs:[{name:'Tiffany',w:.45,d:.5}],tables:[{id:'r1',shape:'rect',name:'Rectangular',w:2.8,h:1.1,units:1,c:[12]},{id:'i1',shape:'imperial',componentId:'r1',name:'Imperial',w:5.6,h:1.1,units:2,c:[20]},{id:'r2',shape:'round',name:'Redonda',w:1.8,h:1.8,units:1,c:[10]}]};
const engine=createEngine(catalog);
const cases=[['perímetro irregular válido',D.room(room)],['polígono cruzado rechazado',!G.polygon([[0,0],[5,5],[0,5],[5,0]],10,10)],['zona fuera de perímetro rechazada',!E.valid({id:1,type:'round',chair:0,x:7,y:7,angle:0},[],room)],['obstáculo poligonal',!E.valid({id:1,type:'round',chair:0,x:1.5,y:6.5,angle:0},[],room)],['varios modelos con IDs independientes',D.catalog(catalog)],['imperial contabiliza componentes',engine.inventory({guests:[],tables:[{id:1,type:'i1',chair:0,ids:[]}]}).r1===2],['foto no acepta SVG',!G.photo('data:image/svg+xml;base64,AAAA')],['importación válida',!data.errors.length&&data.added.length===2],['acompañantes',data.added[0].plus===2&&data.added[1].authorized===1],['duplicado bloqueado',prepare([template[0],['A','','Familia'],['A','','Familia']],[]).errors.length===1],['relación obligatoria',prepare([template[0],['A','','']],[]).errors.length===1],['pendiente con acompañante confirmado rechazado',prepare([template[0],['A','','Familia','Pendiente','1','1']],[]).errors.length===1]];
for(const [n,ok] of cases){if(!ok)throw Error(n);console.log('OK '+n);}
