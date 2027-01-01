/* 1.1.27 סדר הגובים לפי הקווים שמחברים ביניהם, ולא לפי המיקום בדף. כרגע פעיל רק בגרסת הניסיון (?test).
   Chain.image – קווים מתוך תמונה, Chain.pdf – קווים מתוך PDF, Chain.order – מסלול מתוך החיבורים.
   כשקו לא נמצא או לא ברור לא מנחשים בשקט: המקום מסומן ב-gap והמשתמש בודק */
(function(root){
const near=(a,b)=>Math.hypot(Math.max(0,a.x0-b.x1,b.x0-a.x1),Math.max(0,a.y0-b.y1,b.y0-a.y1));
// B = ריבועים לפי הסדר הישן, E = [[i,j,soft]]. מחזיר {ord,gap:Set של מקומות שהחיבור לקודם לא ודאי} או null כשכמעט אין קווים
function order(B,E){const n=B.length;if(n<2)return null;const A=B.map(()=>new Map),par=B.map((_,i)=>i),f=i=>par[i]===i?i:par[i]=f(par[i]);
  const L=new Map;for(const[a,b,s]of E){if(a===b)continue;const i=Math.min(a,b),j=Math.max(a,b),k=i+'-'+j;if(!L.has(k)||!s)L.set(k,{i,j,s:!!s})}
  const D=B.map(()=>0);for(const e of L.values())if(!e.s){D[e.i]++;D[e.j]++}
  // גוב עם יותר משני קווים: הפיצול עצמו לא ודאי
  const S=[...L.values()].map(e=>({...e,s:e.s||D[e.i]>2||D[e.j]>2})).sort((a,b)=>a.s-b.s||(a.j-a.i)-(b.j-b.i));let hard=0;
  for(const e of S){if(A[e.i].size>1||A[e.j].size>1||f(e.i)===f(e.j))continue;A[e.i].set(e.j,e.s);A[e.j].set(e.i,e.s);par[f(e.i)]=f(e.j);hard+=!e.s}
  if(hard<(n-1)*.5)return null;
  const seen=new Set,F=[];for(let i=0;i<n;i++){if(seen.has(i)||A[i].size>1)continue;const p=[i];seen.add(i);for(let c=i;;){const x=[...A[c].keys()].find(x=>!seen.has(x));if(x==null)break;seen.add(x);p.push(x);c=x}F.push(p)}
  // כמה קטעים נפרדים: מחברים אותם במקומות הקרובים ביותר
  let best=null;for(let s=0;s<F.length;s++)for(const r of[0,1]){const o=r?[...F[s]].reverse():[...F[s]],left=F.filter((_,i)=>i!==s);let w=0;const cut=[];while(left.length){const t=B[o[o.length-1]];let m=null;left.forEach((p,i)=>{for(const q of[0,1]){const d=near(t,B[q?p[p.length-1]:p[0]]);if(!m||d<m.d)m={d,i,q}}});w+=m.d;const p=left.splice(m.i,1)[0];cut.push(o.length);o.push(...(m.q?[...p].reverse():p))}if(!best||w<best.w)best={w,o,cut}}
  let o=best.o,g=new Set(best.cut);for(let i=1;i<n;i++)if(A[o[i]].get(o[i-1]))g.add(i);
  if(o[0]>o[n-1]){o=[...o].reverse();g=new Set([...g].map(i=>n-i))}
  return{ord:o,gap:g}}
// קבוצת ריבועים שקו אחד נוגע בהם: שניים = חיבור, יותר = הצטלבות או פיצול, ולכן לא ודאי
const pairs=(t,E,x)=>{t=[...t].sort((a,b)=>a-b);if(t.length===2)E.push([t[0],t[1],0,x]);else for(let i=1;i<t.length;i++)E.push([t[i-1],t[i],1,x])};

// D = תמונה צבעונית, B = ריבועים, H = גובה ריבוע
// קו מקווקו: מגשרים על הרווח בין מקפים דקים שנמצאים על אותו ישר
function dashes(M,w,h,H){const V=new Uint8Array(w*h),st=[],Z=[[],[]];for(let i=0;i<M.length;i++){if(!M[i]||V[i])continue;let x0=w,x1=0,y0=h,y1=0;V[i]=1;st.push(i);while(st.length){const p=st.pop(),x=p%w,y=p/w|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const u=x+a,v=y+b,q=v*w+u;if(u>=0&&v>=0&&u<w&&v<h&&M[q]&&!V[q]){V[q]=1;st.push(q)}}}
    const W=x1-x0,T=y1-y0;if(Math.min(W,T)>H*.06||Math.max(W,T)<H*.04)continue;Z[W>=T?0:1].push(W>=T?{a:x0,b:x1,c:(y0+y1)/2}:{a:y0,b:y1,c:(x0+x1)/2})}
  Z.forEach((L,k)=>{L.sort((p,q)=>p.a-q.a);for(const p of L){const q=L.find(q=>q.a>p.b&&q.a-p.b<H*.16&&Math.abs(q.c-p.c)<=2);if(q)for(let t=p.b;t<=q.a;t++)M[k?t*w+Math.round(p.c):Math.round(p.c)*w+t]=1}})}
function image(D,w,h,B,H,dash){const d=D.data,M=new Uint8Array(w*h),pad=Math.max(3,Math.round(H*.04)),rim=Math.max(4,Math.round(H*(dash?.2:.07)));
  for(let i=0,k=0;i<M.length;i++,k+=4){const l=(d[k]*3+d[k+1]*6+d[k+2])/10;if(l<165||d[k+2]>d[k]+24&&d[k]<165)M[i]=1}
  for(const b of B)for(let y=Math.max(0,b.y0-pad);y<=Math.min(h-1,b.y1+pad);y++)for(let x=Math.max(0,b.x0-pad);x<=Math.min(w-1,b.x1+pad);x++)M[y*w+x]=0;
  if(dash)dashes(M,w,h,H);
  // טבעת דקה סביב כל ריבוע: מי שנוגע בה מחובר אליו
  const R=new Int16Array(w*h);B.forEach((b,i)=>{const q=pad+rim;for(let y=Math.max(0,b.y0-q);y<=Math.min(h-1,b.y1+q);y++)for(let x=Math.max(0,b.x0-q);x<=Math.min(w-1,b.x1+q);x++)if(!R[y*w+x])R[y*w+x]=i+1});
  const E=[],st=[];for(let i=0;i<M.length;i++){if(M[i]!==1)continue;const T=new Set;let n=0,x0=w,x1=0,y0=h,y1=0,tx=0,bx=0;const px=[];st.push(i);M[i]=2;
    while(st.length){const p=st.pop(),x=p%w,y=p/w|0;n++;px.push(p);if(R[p])T.add(R[p]-1);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0){y0=y;tx=x}if(y>y1){y1=y;bx=x}
      for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const u=x+a,v=y+b;if(u>=0&&v>=0&&u<w&&v<h&&M[v*w+u]===1){M[v*w+u]=2;st.push(v*w+u)}}}
    if(Math.max(x1-x0,y1-y0)<H*.12)continue;
    // קו שיורד מתחת לכיתוב "גוב בזק" ולא נוגע בריבוע עצמו
    if(T.size===1&&y1-y0>H*.3)B.forEach((b,k)=>{if(Math.abs(tx-(b.x0+b.x1)/2)<H*.3&&y0>b.y1&&y0<b.y1+H*1.05)T.add(k)});
    if(T.size<2)continue;
    const r=new Map,c=new Map;for(const p of px){const x=p%w,y=p/w|0,a=r.get(y),b=c.get(x);a?(a[0]=Math.min(a[0],x),a[1]=Math.max(a[1],x),a[2]++):r.set(y,[x,x,1]);b?(b[0]=Math.min(b[0],y),b[1]=Math.max(b[1],y),b[2]++):c.set(x,[y,y,1])}
    const big=m=>[...m].reduce((a,b)=>b[1][2]>a[1][2]?b:a),hr=big(r),vr=big(c);
    pairs(T,E,{hr:{y:hr[0],x0:hr[1][0],x1:hr[1][1],n:hr[1][2]},vr:{x:vr[0],y0:vr[1][0],y1:vr[1][1],n:vr[1][2]}})}
  return E}

// כל הקווים והמלבנים בעמוד PDF
async function lines(pdfjs,page){const O=await page.getOperatorList(),S=pdfjs.OPS,segs=[],rects=[];let M=[1,0,0,1,0,0],st=[],pend=null;
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const bb=P=>{const x=P.map(p=>p[0]),y=P.map(p=>p[1]);return{x0:Math.min(...x),x1:Math.max(...x),y0:Math.min(...y),y1:Math.max(...y)}};
  for(let i=0;i<O.fnArray.length;i++){const f=O.fnArray[i],a=O.argsArray[i];
    if(f===S.save)st.push(M);else if(f===S.restore){if(st.length)M=st.pop()}else if(f===S.transform)M=mul(M,a);
    else if(f===S.paintFormXObjectBegin){st.push(M);if(a[0])M=mul(M,a[0])}else if(f===S.paintFormXObjectEnd){if(st.length)M=st.pop()}
    else if(f===S.constructPath){const[ops,xy]=a,P=[];let k=0,c=null;const at=(x,y)=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]],pt=()=>at(xy[k++],xy[k++]);
      for(const o of ops){if(o===S.moveTo){c=[pt()];P.push(c)}else if(o===S.lineTo)c&&c.push(pt());else if(o===S.curveTo){k+=4;c&&c.push(pt())}else if(o===S.curveTo2||o===S.curveTo3){k+=2;c&&c.push(pt())}else if(o===S.closePath)c&&c.push(c[0]);
        else if(o===S.rectangle){const x=xy[k++],y=xy[k++],W=xy[k++],T=xy[k++];P.push([at(x,y),at(x+W,y),at(x+W,y+T),at(x,y+T),at(x,y)])}}pend=[...(pend||[]),...P]}
    else if([S.stroke,S.closeStroke,S.fillStroke,S.closeFillStroke,S.eoFillStroke,S.closeEOFillStroke].includes(f)){for(const P of pend||[]){if(P.length>3)rects.push(bb(P));for(let q=1;q<P.length;q++)segs.push([P[q-1],P[q]])}pend=null}
    else if(f===S.fill||f===S.eoFill){for(const P of pend||[]){if(P.length<3)continue;const b=bb(P),W=b.x1-b.x0,T=b.y1-b.y0;
        // קו שצויר כמלבן דק
        if(Math.min(W,T)<2.5&&Math.max(W,T)>6)segs.push(W>T?[[b.x0,(b.y0+b.y1)/2],[b.x1,(b.y0+b.y1)/2]]:[[(b.x0+b.x1)/2,b.y0],[(b.x0+b.x1)/2,b.y1]]);else if(P.length>3)rects.push(b)}pend=null}
    else if(f===S.endPath)pend=null}
  return{segs,rects}}

// C = [{x,y(מרכז הריבוע),ly(גובה הכיתוב שמתחתיו)}] לפי הסדר הישן. y גדל כלפי מעלה
function pdf(C,G){const ok=(r,c)=>r.x1-r.x0>14&&r.x1-r.x0<120&&r.y1-r.y0>14&&r.y1-r.y0<100&&c.x>r.x0&&c.x<r.x1&&c.y>r.y0&&c.y<r.y1;
  let B=C.map(c=>G.rects.filter(r=>ok(r,c)&&C.filter(z=>ok(r,z)).length===1).sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0))[0]||null);
  const K=B.map((b,i)=>b&&[C[i].x-b.x0,b.x1-C[i].x,C[i].y-b.y0,b.y1-C[i].y]).filter(Boolean),md=k=>{const a=K.map(z=>z[k]).sort((x,y)=>x-y);return a[a.length>>1]},df=K.length?[0,1,2,3].map(md):[20,20,18,18];
  B=B.map((b,i)=>b||{x0:C[i].x-df[0],x1:C[i].x+df[1],y0:C[i].y-df[2],y1:C[i].y+df[3]});
  const X=B.map(b=>({x0:b.x0-1.5,x1:b.x1+1.5,y0:b.y0-1.5,y1:b.y1+1.5})),L=[];
  // חותכים כל קו במקום שבו הוא נכנס לריבוע
  for(const[p,q]of G.segs){let I=[[0,1]];const dx=q[0]-p[0],dy=q[1]-p[1];for(const b of X){let a=0,z=1,hit=true;for(const[o,v,l,u]of[[p[0],dx,b.x0,b.x1],[p[1],dy,b.y0,b.y1]]){if(Math.abs(v)<1e-9){if(o<l||o>u)hit=false}else{const s=(l-o)/v,t=(u-o)/v;a=Math.max(a,Math.min(s,t));z=Math.min(z,Math.max(s,t))}}if(!hit||a>=z)continue;I=I.flatMap(([s,t])=>[[s,Math.min(t,a)],[Math.max(s,z),t]].filter(k=>k[1]-k[0]>1e-6))}
    const len=Math.hypot(dx,dy);for(const[s,t]of I)if((t-s)*len>.5)L.push([[p[0]+dx*s,p[1]+dy*s],[p[0]+dx*t,p[1]+dy*t]])}
  if(L.length>6000)return null;
  const par=L.map((_,i)=>i),f=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i},on=(p,[a,b])=>{const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y||1e-9,t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)<1.2};
  // קצה שנוגע בקו אחר מחבר ביניהם. שני קווים שרק מצטלבים לא מתחברים
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(Math.max(a[0][0],a[1][0])<Math.min(b[0][0],b[1][0])-2||Math.max(b[0][0],b[1][0])<Math.min(a[0][0],a[1][0])-2||Math.max(a[0][1],a[1][1])<Math.min(b[0][1],b[1][1])-2||Math.max(b[0][1],b[1][1])<Math.min(a[0][1],a[1][1])-2)continue;if(a.some(p=>on(p,b))||b.some(p=>on(p,a)))par[f(i)]=f(j)}
  const W=new Map;L.forEach((s,i)=>{const r=f(i);W.get(r)?.push(s)||W.set(r,[s])});const E=[];
  for(const g of W.values()){const T=new Set;for(const s of g)for(const p of s)X.forEach((b,i)=>{if(p[0]>b.x0-3&&p[0]<b.x1+3&&p[1]>b.y0-3&&p[1]<b.y1+3||Math.abs(p[0]-C[i].x)<14&&p[1]<b.y0&&p[1]>C[i].ly-8)T.add(i)});if(T.size>1)pairs(T,E,g)}
  // order מצפה ל-y שגדל כלפי מטה, אבל משתמש רק במרחקים
  const o=order(B,E);return o&&{...o,E}}
const segD=(p,[a,b])=>{const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y||1e-9,t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l));return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)};
const api={on:typeof location!=='undefined'&&/[?&]test\b/.test(location.search),order,image,lines,pdf,segD};
if(typeof module!=='undefined')module.exports=api;else root.Chain=api;
})(typeof self!=='undefined'?self:this);
