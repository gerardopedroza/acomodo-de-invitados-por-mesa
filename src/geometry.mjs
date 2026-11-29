export const G=(()=>{
 const eps=1e-8,cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const on=(a,b,p)=>Math.abs(cross(a,b,p))<eps&&p[0]>=Math.min(a[0],b[0])-eps&&p[0]<=Math.max(a[0],b[0])+eps&&p[1]>=Math.min(a[1],b[1])-eps&&p[1]<=Math.max(a[1],b[1])+eps;
 function hit(a,b,c,d){const p=cross(a,b,c),q=cross(a,b,d),r=cross(c,d,a),s=cross(c,d,b);return ((p>eps&&q< -eps||p< -eps&&q>eps)&&(r>eps&&s< -eps||r< -eps&&s>eps))||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);}
 const area=p=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0))/2;
 function polygon(p,w,h){if(!Array.isArray(p)||p.length<3||p.length>100||!p.every(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite)&&x[0]>=0&&x[0]<=w&&x[1]>=0&&x[1]<=h))return false;if(new Set(p.map(x=>x.join(','))).size!==p.length||area(p)<.01)return false;for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){if(j===i+1||i===0&&j===p.length-1)continue;if(hit(p[i],p[(i+1)%p.length],p[j],p[(j+1)%p.length]))return false;}return true;}
 const rectangle=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
 function obstacle(o){if(o.points)return o.points;const m=o.margin||0,a=(o.angle||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=o.x+o.w/2,y=o.y+o.h/2;return [[-o.w/2-m,-o.h/2-m],[o.w/2+m,-o.h/2-m],[o.w/2+m,o.h/2+m],[-o.w/2-m,o.h/2+m]].map(([u,v])=>[x+u*c-v*s,y+u*s+v*c]);}
 const bounds=p=>({x:Math.min(...p.map(a=>a[0])),y:Math.min(...p.map(a=>a[1])),w:Math.max(...p.map(a=>a[0]))-Math.min(...p.map(a=>a[0])),h:Math.max(...p.map(a=>a[1]))-Math.min(...p.map(a=>a[1]))});
 const shape=m=>m.shape||m.id;
 const photo=x=>x==null||x===''||typeof x==='string'&&x.length<=35000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
 const reference=x=>x==null||x===''||typeof x==='string'&&x.length<=180000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x);
 return {area,polygon,rectangle,obstacle,bounds,shape,photo,reference};
})();