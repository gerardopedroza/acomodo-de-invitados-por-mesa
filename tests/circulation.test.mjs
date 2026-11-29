import {E} from '../src/engine.mjs';
import {D} from '../src/domain.mjs';
import {P} from '../src/premium-plan.mjs';
const r={w:20,h:20,clearance:.45,maxGuests:100,scaleValidated:true,obstacles:[]};
const a={id:1,type:'round',chair:0,ids:[],x:6,y:6,angle:0,lock:false};const local=E.furnitureGeometry(a),extent=Math.max(...local.parts.flat().map(p=>p[0]))-Math.min(...local.parts.flat().map(p=>p[0]));
const b=d=>({...a,id:2,x:a.x+extent+d});
const cases=[],check=(n,v)=>{if(!v)throw Error(n);cases.push(n);};
for(const [d,c] of [[1.4,'green'],[1,'yellow'],[.7,'red'],[.3,'red']]){const q=b(d),s={room:r,guests:[],tables:[a,q]};check('acepta '+d,E.valid(q,[a],r,s));check('semáforo '+d,E.circulation(q,[a],r)[0]?.color===c);check('servidor acepta '+d,D.state(s,{room:r},E,s,'planner')===null);}
check('superposición bloqueada',!E.valid(b(-.2),[a],r));
check('rojo no impide movimiento',!!E.move({room:r,guests:[],tables:[a,b(1.4)]},2,{x:b(.3).x}).state);
check('distancia demasiado pequeña advertida',E.circulation(b(.3),[a],r)[0].belowMinimum);
check('recomendación configurable',E.grade(1,{serviceGaps:{minimum:.5,adequate:.7,good:1}})==='green');
check('pasillo recomendado no bloquea',E.valid(a,[],{...r,obstacles:[{name:'Pasillo',kind:'circulation',x:5,y:5,w:2,h:2}]}));
check('acceso reservado bloquea',!E.valid(a,[],{...r,obstacles:[{name:'Acceso',kind:'access',x:5,y:5,w:2,h:2}]}));
const report=E.circulationReport({room:r,guests:[],tables:[a,b(.7)]});check('sin duplicar pares',report.length===1);check('render de distancia roja',P.circulationOverlay(r,25,report).includes('#c44f43'));check('rojo no bloquea auditoría',!E.audit({room:r,guests:[],tables:[a,b(.7)]}).length);
for(const n of cases)console.log('OK '+n);
