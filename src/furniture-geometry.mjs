import { G } from './geometry.mjs';
export const F=(()=>{
 const rect=(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,eps=1e-7;
 const transform=(p,x,y,a=0)=>{const c=Math.cos(rad(a)),s=Math.sin(rad(a));return p.map(([u,v])=>[x+u*c-v*s,y+u*s+v*c]);};
 function measured(m){return G.shape(m)==='s'&&Array.isArray(m.outline)&&G.polygon(m.outline,m.w,m.h);}
 function outline(m){if(G.shape(m)==='round'){const n=48,r=m.w/2/Math.cos(Math.PI/n);return Array.from({length:n},(_,i)=>[r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)]);}if(measured(m))return m.outline.map(([x,y])=>[x-m.w/2,y-m.h/2]);if(G.shape(m)==='s'){const upper=[],lower=[];for(let i=0;i<=16;i++){const x=m.w*(i/16-.5),y=m.h*.25*Math.sin(2*Math.PI*x/m.w);upper.push([x,y-m.h*.25]);lower.push([x,y+m.h*.25]);}return upper.concat(lower.reverse());}return rect(m.w,m.h);}
 function signed(p){return p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+a[0]*b[1]-b[0]*a[1];},0);}
 function seat(x,y,a,c){return {x,y,angle:a,polygon:transform(rect(c.w,c.d),x,y,a)};}
 function seats(m,c,n,chairIndex){if(!n)return [];const manual=measured(m)?m.seatLayouts?.[chairIndex]:null;if(Array.isArray(manual)&&manual.length===n)return manual.map(([x,y,a])=>seat(x-m.w/2,y-m.h/2,a,c));const offset=c.d/2+.04;
 if(G.shape(m)==='round')return Array.from({length:n},(_,i)=>{const a=i*360/n,r=m.w/2+offset+.005;return seat(r*Math.cos(rad(a)),r*Math.sin(rad(a)),a+90,c);});
 if(G.shape(m)!=='s'){const maxLong=Math.max(1,Math.floor(m.w/c.w)),maxEnd=Math.max(0,Math.floor(m.h/c.w)),counts=[Math.ceil(n/2),Math.floor(n/2),0,0];while(counts[0]>maxLong&&counts[2]<maxEnd){counts[0]--;counts[2]++;}while(counts[1]>maxLong&&counts[3]<maxEnd){counts[1]--;counts[3]++;}const out=[];for(let side=0;side<4;side++)for(let i=0;i<counts[side];i++){const q=(i+.5)/counts[side]-.5;if(side<2)out.push(seat(q*m.w,(side===0?-1:1)*(m.h/2+offset),side===0?180:0,c));else out.push(seat((side===2?-1:1)*(m.w/2+offset),q*m.h,side===2?90:270,c));}return out;}
 const p=outline(m),dir=signed(p)>0?1:-1,edges=p.map((a,i)=>{const b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1];return {a,dx,dy,len:Math.hypot(dx,dy)};}).filter(e=>e.len>eps),total=edges.reduce((s,e)=>s+e.len,0),out=[];for(let i=0;i<n;i++){let d=(i+.5)*total/n,j=0;while(j<edges.length-1&&d>edges[j].len)d-=edges[j++].len;const e=edges[j],ux=e.dx/e.len,uy=e.dy/e.len;out.push(seat(e.a[0]+ux*d+dir*uy*offset,e.a[1]+uy*d-dir*ux*offset,deg(Math.atan2(uy,ux)),c));}return out;}
 const bounds=G.bounds;
 function cross(a,b,c){return(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
 function on(a,b,p){return Math.abs(cross(a,b,p))<eps&&p[0]>=Math.min(a[0],b[0])-eps&&p[0]<=Math.max(a[0],b[0])+eps&&p[1]>=Math.min(a[1],b[1])-eps&&p[1]<=Math.max(a[1],b[1])+eps;}
 function hit(a,b,c,d){const p=cross(a,b,c),q=cross(a,b,d),r=cross(c,d,a),s=cross(c,d,b);return ((p>eps&&q< -eps||p< -eps&&q>eps)&&(r>eps&&s< -eps||r< -eps&&s>eps))||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);}
 function inside(p,poly){let v=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(on(a,b,p))return true;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])v=!v;}return v;}
 function pointDistance(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],z=x*x+y*y,t=z?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/z)):0;return Math.hypot(p[0]-a[0]-x*t,p[1]-a[1]-y*t);}
 function edgeDistance(a,b,c,d){if(hit(a,b,c,d))return 0;return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));}
 function boxNear(a,b,d){return a.x<=b.x+b.w+d&&b.x<=a.x+a.w+d&&a.y<=b.y+b.h+d&&b.y<=a.y+a.h+d;}
 function edgeNear(a,b,d){for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)if(edgeDistance(a[i],a[(i+1)%a.length],b[j],b[(j+1)%b.length])<=d+eps)return true;return false;}
 function near(a,b,d=0){if(!boxNear(bounds(a),bounds(b),d+eps))return false;return inside(a[0],b)||inside(b[0],a)||edgeNear(a,b,d);}
 function within(p,b,d=0){return p.every(v=>inside(v,b))&&!edgeNear(p,b,d);}
 function local(m,c,n,i){const body=outline(m),chairs=seats(m,c,n,i),estimated=G.shape(m)==='s'&&!measured(m);const parts=estimated?[rect(m.w+2*(Math.max(c.w,c.d)+.04),m.h+2*(Math.max(c.w,c.d)+.04)),body,...chairs.map(q=>q.polygon)]:[body,...chairs.map(q=>q.polygon)];return {body,chairs,parts,estimated,valid:estimated||(!chairs.some(q=>near(q.polygon,body,0))&&!chairs.some((q,i)=>chairs.slice(0,i).some(p=>near(q.polygon,p.polygon,0))))};}
 function world(local,t){const parts=local.parts.map(p=>transform(p,t.x,t.y,t.angle||0));return {parts,bounds:bounds(parts.flat()),valid:local.valid,estimated:local.estimated};}
 function conflicts(a,b,d){return boxNear(a.bounds,b.bounds,d+eps)&&a.parts.some(p=>b.parts.some(q=>near(p,q,d)));}
 function closest(p,a,b){const x=b[0]-a[0],y=b[1]-a[1],z=x*x+y*y,t=z?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/z)):0;return [a[0]+x*t,a[1]+y*t];}
 function gap(a,b,limit=Infinity){let best={distance:limit,a:null,b:null};const consider=(p,q,reverse)=>{const d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d<best.distance)best={distance:d,a:reverse?q:p,b:reverse?p:q};};for(const p of a.parts)for(const q of b.parts){if(!boxNear(bounds(p),bounds(q),best.distance))continue;if(near(p,q,0))return {distance:0,a:p[0],b:p[0]};for(let i=0;i<p.length;i++)for(let j=0;j<q.length;j++){consider(p[i],closest(p[i],q[j],q[(j+1)%q.length]),false);consider(q[j],closest(q[j],p[i],p[(i+1)%p.length]),true);}}return best;}
 return {rect,transform,measured,outline,seats,local,world,near,within,conflicts,bounds,gap};})();
