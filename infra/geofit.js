/* 24.12 יישור ציר למפת ישראל לפי כל המיקומים שיש.
   A=[{p:[x,y] במטרים בתוכנית, lat, lon, g, pin}] ; pin = יישור ידני, מקבל משקל גבוה.
   התוכנית כמעט תמיד בקנה מידה נכון ועם הצפון למעלה, ולכן שני גובים קרובים לא יכולים לסובב את כל הציר,
   ומיקום שגוי אחד (למשל דיווח שנשלח ממקום אחר) לא מושך אותו. */
const GeoFit=(()=>{const Y=110870,med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]};
function fit(A,span){A=A.filter(a=>a.p&&isFinite(a.lat)&&isFinite(a.lon));const n=A.length;if(!n)return null;const la=med(A.map(a=>a.lat)),lo=med(A.map(a=>a.lon)),K=Math.cos(la*Math.PI/180)*111320;
  const P=A.map(a=>a.p),Q=A.map(a=>[(a.lon-lo)*K,(a.lat-la)*Y]),S=A.map(a=>a.pin?15:50),ap=(m,p)=>[m.z[0]*p[0]-m.z[1]*p[1]+m.t[0],m.z[1]*p[0]+m.z[0]*p[1]+m.t[1]],res=m=>P.map((p,i)=>{const q=ap(m,p);return Math.hypot(q[0]-Q[i][0],q[1]-Q[i][1])});
  const solve=(z0,W)=>{let w=0,a=0,b=0,c=0,d=0;P.forEach((p,i)=>{w+=W[i];a+=W[i]*p[0];b+=W[i]*p[1];c+=W[i]*Q[i][0];d+=W[i]*Q[i][1]});a/=w;b/=w;c/=w;d/=w;const pr=1/.03**2;let u=z0[0]*pr,v=z0[1]*pr,s=pr;P.forEach((p,i)=>{const x=p[0]-a,y=p[1]-b,e=Q[i][0]-c,f=Q[i][1]-d;u+=W[i]*(x*e+y*f);v+=W[i]*(x*f-y*e);s+=W[i]*(x*x+y*y)});const z=[u/s,v/s];return{z,t:[c-z[0]*a+z[1]*b,d-z[1]*a-z[0]*b]}};
  const cost=(m,z0,pen)=>res(m).reduce((s,r,i)=>s+(A[i].pin?40:1)*Math.log(1+(r/S[i])**2/2),0)+((m.z[0]-z0[0])**2+(m.z[1]-z0[1])**2)/.03**2/2+pen;
  const Z=[[[1,0],0]];   // תוכנית מסובבת: רק אם שני גובים רחוקים מראים סיבוב ברור
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const x=P[j][0]-P[i][0],y=P[j][1]-P[i][1],e=Q[j][0]-Q[i][0],f=Q[j][1]-Q[i][1],q=x*x+y*y;if(q<1500**2)continue;const z=[(x*e+y*f)/q,(x*f-y*e)/q],s=Math.hypot(...z);if(Math.abs(s-1)<.06&&Math.hypot(z[0]-1,z[1])>.12)Z.push([z.map(v=>v/s),6])}
  let best=null;for(const[z0,pen]of Z.slice(0,200))for(let i=0;i<n;i++){let m={z:z0,t:[Q[i][0]-z0[0]*P[i][0]+z0[1]*P[i][1],Q[i][1]-z0[1]*P[i][0]-z0[0]*P[i][1]]};for(let k=0;k<25;k++){const r=res(m),W=r.map((v,q)=>(A[q].pin?40:1)/S[q]**2/(1+(v/S[q])**2/2));m=solve(z0,W)}const c=cost(m,z0,pen);if(!best||c<best.c-1e-9)best={c,m}}
  const m=best.m,r=res(m),ok=r.map((v,i)=>v<(A[i].pin?120:200)),I=A.filter((_,i)=>ok[i]);let far=0;I.forEach((a,i)=>I.slice(i+1).forEach(b=>far=Math.max(far,Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]))));
  const D=m.z[0]**2+m.z[1]**2,err=I.length?Math.sqrt(r.filter((_,i)=>ok[i]).reduce((s,v)=>s+v*v,0)/I.length):null;
  return{f:p=>{const q=ap(m,p);return[la+q[1]/Y,lo+q[0]/K]},inv:(lat,lon)=>{const x=(lon-lo)*K-m.t[0],y=(lat-la)*Y-m.t[1];return[(m.z[0]*x+m.z[1]*y)/D,(m.z[0]*y-m.z[1]*x)/D]},
    n:I.length,err,far,bad:A.map((a,i)=>({...a,r:Math.round(r[i])})).filter((_,i)=>!ok[i]),good:I.length>1&&far>Math.min(800,(span||1e9)*.5)&&(n<4||I.length>=n*.5)}}
return{fit}})();
if(typeof module!=='undefined')module.exports=GeoFit;
