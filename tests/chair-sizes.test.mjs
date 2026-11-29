import {D} from '../src/domain.mjs';
const check=(n,v)=>{if(!v)throw Error(n);console.log('OK '+n);};
const c={chairs:[{name:'Silla pequeña',size:'small',w:.45,d:.5},{name:'Silla grande',size:'large',w:.55,d:.6}],tables:[{id:'round',name:'Redonda',w:1.8,h:1.8,units:1,c:[10,8]}]};
check('capacidades 10/8',D.chairSizes(c,true)&&D.catalog(c));
check('rechaza grande mayor que pequeña',!D.chairSizes({...c,tables:[{...c.tables[0],c:[8,10]}]},true));
check('rechaza tamaño faltante',!D.chairSizes({...c,chairs:[{...c.chairs[0],size:undefined},c.chairs[1]]},true));
check('catálogo anterior válido',D.catalog({...c,chairs:c.chairs.map(({size,...x})=>x)}));
check('mismo tamaño misma capacidad',!D.chairSizes({...c,chairs:[...c.chairs,{...c.chairs[0],name:'Tiffany'}],tables:[{...c.tables[0],c:[10,8,9]}]},true));
check('mismo tamaño compatible',D.chairSizes({...c,chairs:[...c.chairs,{...c.chairs[0],name:'Tiffany'}],tables:[{...c.tables[0],c:[10,8,10]}]},true));