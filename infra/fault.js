// איתור תקלה: ממרחק של OTDR לנקודה על הכבל. חישוב בלבד, בלי מסך.
// הסימונים על הכבל כוללים את הרזרבות שבגובים, לכן המרחק נספר לאורך הכבל עצמו ולא על הקרקע.
(function(root){
const pair=v=>Array.isArray(v)&&v[0]!=null&&v[1]!=null;
// רצף המידות הארוך ביותר שעולה לאורך הכבל. מידה שלא מסתדרת עם השאר לא נכנסת לחישוב
function rising(K,s){const n=K.length,b=Array(n).fill(1),p=Array(n).fill(-1);let e=n?0:-1;
  for(let i=0;i<n;i++){for(let j=0;j<i;j++)if(K[i].f(s)[0]>=K[j].f(s)[1]&&b[j]+1>b[i]){b[i]=b[j]+1;p[i]=j}if(b[i]>b[e])e=i}
  const o=[];for(;e>=0;e=p[e])o.unshift(K[e]);return o}
// at[i]=[כניסה,יציאה] במטרים מתחילת הכבל; src: m נמדד, e משוער בין מידות, p תכנון; mark(x)=הסימון על הכבל
function posOf(c,m){m=m||{};const n=c.g.length,d=i=>c.d[i]||0,sp=i=>c.sp?.[i]??20;
  const all=c.g.map((_,i)=>i).filter(i=>pair(m[i])),K=all.filter(i=>Math.abs(m[i][0]-m[i][1])<=45).map(i=>{const lo=Math.min(...m[i]),hi=Math.max(...m[i]);return{i,lo,hi,f:s=>s>0?[lo,hi]:[-hi,-lo]}});
  const up=rising(K,1),dn=rising(K,-1),s=up.length>=dn.length?1:-1,ok=s>0?up:dn,bad=all.filter(i=>!ok.some(k=>k.i===i)),at=Array(n),src=Array(n).fill('e');
  if(ok.length<2){let x=0;for(let i=0;i<n;i++){at[i]=[x,x+sp(i)];x+=sp(i)+d(i)}return{at,src:src.fill('p'),L:at[n-1][1],bad,mark:null}}
  ok.forEach(k=>{at[k.i]=k.f(s);src[k.i]='m'});
  for(let i=ok[0].i-1;i>=0;i--){const e=at[i+1][0]-d(i);at[i]=[e-sp(i),e]}
  for(let i=ok[ok.length-1].i+1;i<n;i++){const e=at[i-1][1]+d(i-1);at[i]=[e,e+sp(i)]}
  for(let z=1;z<ok.length;z++){const a=ok[z-1].i,b=ok[z].i;if(b-a<2)continue;let plan=0;for(let i=a;i<b;i++)plan+=d(i)+(i>a?sp(i):0);const r=plan?(at[b][0]-at[a][1])/plan:0;let x=at[a][1];for(let i=a+1;i<b;i++){x+=d(i-1)*r;at[i]=[x,x+sp(i)*r];x=at[i][1]}}
  const o=at[0][0];return{at:at.map(v=>[v[0]-o,v[1]-o]),src,L:at[n-1][1]-o,bad,mark:x=>Math.round(s*(x+o))}}
// כל המקומות האפשריים במרחק dist מגוב g. בקצה כבל ממשיכים לכל כבל אחר שמגיע לאותו גוב
function trace(cables,marks,g,dist,ex=0){const M=new Map,P=c=>{if(!M.has(c.n))M.set(c.n,posOf(c,marks(c)));return M.get(c.n)},out=[];
  const go=(c,i,dir,rem,legs)=>{if(out.length>=12||legs.length>200)return;const p=P(c),n=c.g.length-1,end=dir>0?n:0,x0=i===0?0:i===n?p.L:(p.at[i][0]+p.at[i][1])/2,room=dir>0?p.L-x0:x0,leg={c,from:i,dir,x0};
    if(rem<=room){const x=x0+dir*rem;let k=p.at.findIndex(v=>x>=v[0]-.01&&x<=v[1]+.01),h;if(k>=0)h={k,inside:true};else{k=p.at.findIndex((v,j)=>j<n&&x>v[1]&&x<p.at[j+1][0]);h={k,inside:false,a:x-p.at[k][1],b:p.at[k+1][0]-x}}
      out.push({c,x,...h,mark:p.mark&&p.mark(x),legs:[...legs,{...leg,to:x}],...qual([...legs,{...leg,to:x}])});return}
    const L=[...legs,{...leg,to:dir>0?p.L:0}],G=c.g[end];let any=false;
    cables.forEach(q=>{if(q===c||legs.some(l=>l.c===q))return;q.g.forEach((v,j)=>{if(v!==G||c.p?.[end]&&q.p?.[j]&&Math.hypot(c.p[end][0]-q.p[j][0],c.p[end][1]-q.p[j][1])>150)return;if(j<q.g.length-1){any=true;go(q,j,1,rem-room,L)}if(j>0){any=true;go(q,j,-1,rem-room,L)}})});
    if(!any)out.push({end:true,c,k:end,over:rem-room,legs:L,...qual(L)})};
  // כמה מהדרך עבר במקום שנמדד, וכמה לפי תכנון או הערכה. מכאן טווח החיפוש
  const qual=L=>{let ms=0,es=0;const un=new Set,bad=[];L.forEach(l=>{const p=P(l.c),a=Math.min(l.x0,l.to),b=Math.max(l.x0,l.to);if(p.src[0]==='p'){es+=b-a;un.add(l.c.n)}else{const f=p.src.indexOf('m'),z=p.src.lastIndexOf('m'),lo=Math.max(a,p.at[f][0]),hi=Math.min(b,p.at[z][1]),m=Math.max(0,hi-lo);ms+=m;es+=b-a-m}p.bad.forEach(i=>{if(p.at[i][1]>=a&&p.at[i][0]<=b)bad.push([l.c.n,l.c.g[i]])})});return{len:ms+es,plan:[...un],bad,tol:Math.max(15,Math.round((ms*.01+es*.04)/5)*5)}};
  cables.forEach(c=>c.g.forEach((v,i)=>{if(v!==g)return;if(i<c.g.length-1)go(c,i,1,dist/(1+ex/100),[]);if(i>0)go(c,i,-1,dist/(1+ex/100),[])}));return out}
// נקודה על קו, לפי חלק מהאורך; ומסלול חלקי של כבל
const len=Q=>Q.reduce((t,p,i)=>i?t+Math.hypot(p[0]-Q[i-1][0],p[1]-Q[i-1][1]):0,0);
function along(Q,f){let w=len(Q)*Math.max(0,Math.min(1,f));for(let i=1;i<Q.length;i++){const a=Q[i-1],b=Q[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(w<=l)return{p:l?[a[0]+(b[0]-a[0])*w/l,a[1]+(b[1]-a[1])*w/l]:a,i};w-=l}return{p:Q[Q.length-1],i:Q.length-1}}
function seg(c,j){const Q=c.path?.[j];return Q&&Q.length?Q:[c.p[j],c.p[j+1]].filter(Boolean)}
function point(c,p,x){const n=c.g.length-1;for(let j=0;j<=n;j++){if(x<=p.at[j][1])return x>=p.at[j][0]||!j?{p:c.p[j],j,f:0}:mid(j-1);}return{p:c.p[n],j:n,f:0};
  function mid(j){const Q=seg(c,j);if(!Q.length)return{p:null,j,f:0};const f=(x-p.at[j][1])/((p.at[j+1][0]-p.at[j][1])||1);return{p:along(Q,f).p,j,f}}}
function route(c,p,x1,x2){const a=point(c,p,Math.min(x1,x2)),b=point(c,p,Math.max(x1,x2)),o=[];for(let j=a.j;j<=b.j&&j<c.g.length-1;j++){const Q=seg(c,j);if(!Q.length)continue;const s=j===a.j?along(Q,a.f):null,e=j===b.j?along(Q,b.f):null;if(j===b.j&&!b.f)break;o.push(...(s?[s.p]:[]),...Q.slice(s?s.i:0,e?e.i:Q.length),...(e?[e.p]:[]))}return o}
root.Fault={posOf,trace,point,route};
})(typeof window==='undefined'?globalThis:window);
