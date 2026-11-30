export const M=(()=>{
 const copy=x=>JSON.parse(JSON.stringify(x));
 function relocate(s,room){return {...copy(s),room:copy(room),tables:s.tables.map(t=>({...copy(t),x:null,y:null,lock:false}))};}
 function issues(s,E){return !s.guests.length||!s.tables.length||!s.guests.some(g=>E.count(g))?['Agrega invitados y mesas antes de aprobar.']:E.audit(s);}
 function status(revision,last,dirty=false){return !last?'draft':!dirty&&revision===last.revision?'approved':'modified';}
 function samePlace(a,b){return a?.venueId?!!b&&a.venueId===b.venueId:!!a?.privateName&&!b?.venueId&&a.privateName===b?.privateName;}
 return {relocate,issues,status,samePlace};})();