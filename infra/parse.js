// Reads planner PDFs: sketch pages -> cables, map page -> manhole positions, cable line and background.
(function(root){
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const len=P=>{let s=0;for(let i=1;i<P.length;i++)s+=dist(P[i-1],P[i]);return s};
const nSort=(a,b)=>(parseInt(String(a.n).replace(/^\D+/,''))||0)-(parseInt(String(b.n).replace(/^\D+/,''))||0);
const med=a=>{a=[...a].sort((x,y)=>x-y);return a.length?a[a.length>>1]:NaN};
const items=async p=>(await p.getTextContent()).items.map(i=>({s:i.str.trim(),x:i.transform[4],y:i.transform[5],w:i.width,a:i.transform}));

// Q = הקווים שבעמוד (Chain.lines), רק בגרסת הניסיון: סדר הגובים נקבע לפי הקווים
function sketchPage(T,Q){
  const at=T.findIndex(t=>/^מספר כבל/.test(t.s));if(at<0)return null;
  const val=k=>{const i=T.findIndex(t=>t.s.startsWith(k));if(i<0)return'';const o=[T[i].s.slice(k.length)];
    for(let j=i+1;j<T.length&&T[j].s!==''&&Math.abs(T[j].y-T[i].y)<3;j++)o.push(T[j].s);
    return o.join(' ').replace(/^[\s:]+/,'').replace(/_{2,}/g,'').replace(/\s+-\s+/g,'-').trim()};
  const nv=val('מספר כבל'),two=/(\d{4,6})\s*[-–\/,+ ]\s*(\d{4,6})/.exec(nv),n=two&&two[1].length===two[2].length&&two[1]!==two[2]?two[1]+'-'+two[2]:(nv.match(/\d{3,}/)||[])[0];if(!n)return null;
  const low=Math.min(...['מספר כבל','עיר','תאריך ביצוע','אורך כללי'].map(k=>T.find(t=>t.s.startsWith(k))?.y??1e9))-5;
  const B=T.filter(t=>t.s&&t.y<low),lab=B.filter(t=>/^(גוב|פילר|עמוד|גומחה|תא|חדר)/.test(t.s)&&t.s.length<16);
  const box=lab.map(l=>{const nm=B.filter(t=>t!==l&&t.y>l.y+6&&t.y<l.y+18&&Math.abs(t.x+t.w/2-l.x-l.w/2)<32).sort((a,b)=>b.x-a.x);
    return{x:l.x+l.w/2,y:l.y,g:nm.map(t=>t.s).join(' '),nm}}).filter(b=>b.g);
  if(box.length<2)return null;
  const rows=[];box.sort((a,b)=>b.y-a.y).forEach(b=>{const r=rows.find(r=>Math.abs(r[0].y-b.y)<8);r?r.push(b):rows.push([b])});
  let seq=rows.flatMap((r,i)=>r.sort((a,b)=>i%2?a.x-b.x:b.x-a.x));const seq0=seq;
  const used=new Set(box.flatMap(b=>b.nm)),num=B.filter(t=>/^\d{1,4}$/.test(t.s)&&!used.has(t)).map(t=>({v:+t.s,x:t.x+t.w/2,y:t.y}));
  let sp=seq.map(b=>num.find(t=>Math.abs(t.x-b.x)<14&&t.y>b.y+30&&t.y<b.y+52));const free=num.filter(t=>!sp.includes(t));
  const mid=med(sp.map((t,i)=>t&&t.y-seq[i].y).filter(Boolean))||41;
  let ch=null,unsure=null;if(Q){ch=root.Chain.pdf(seq.map(b=>({x:b.x,y:b.y+mid,ly:b.y})),Q);if(ch){seq=ch.ord.map(i=>seq0[i]);sp=ch.ord.map(i=>sp[i]);unsure=[...ch.gap].sort((a,b)=>a-b)}else unsure='all'}
  const taken=new Set,d=seq.slice(1).map((b,i)=>{const a=seq[i],same=Math.abs(a.y-b.y)<8;
    const c=free.filter(t=>same?Math.abs(t.y-a.y-mid)<8&&t.x>Math.min(a.x,b.x)+12&&t.x<Math.max(a.x,b.x)-12:Math.abs(t.x-a.x)<55&&t.y<a.y+mid-15&&t.y>b.y+mid+15);
    c.sort((p,q)=>Math.abs(p.x-(a.x+b.x)/2)-Math.abs(q.x-(a.x+b.x)/2));
    // המרחק נלקח מהמספר שצמוד לקו של הקטע הזה
    if(ch){const I=seq0.indexOf(a),J=seq0.indexOf(b),e=ch.E.find(e=>!e[2]&&(e[0]===I&&e[1]===J||e[0]===J&&e[1]===I));if(e){const k=free.filter(t=>!taken.has(t)).map(t=>({t,d:Math.min(...e[3].map(s=>root.Chain.segD([t.x,t.y+3],s)))})).filter(k=>k.d<16).sort((p,q)=>p.d-q.d),z=k.find(k=>c.includes(k.t))||k[0];if(z){taken.add(z.t);return z.t.v}return null}
      if(same&&seq0.some(s=>s!==a&&s!==b&&Math.abs(s.y-a.y)<8&&s.x>Math.min(a.x,b.x)&&s.x<Math.max(a.x,b.x)))return null}
    return c[0]?c[0].v:null});
  const i=k=>+(val(k).match(/\d+/)||[0])[0];
  return{...(Q?{unsure}:{}),n:/^\d+$/.test(n)?+n:n,g:seq.map(b=>b.g),d,sp:sp.map(t=>t?t.v:0),route:i('אורך תוואי'),total:i('אורך כללי'),size:val('גודל כבל'),kind:val('סוג כבל'),city:val('עיר'),a:val('כתובת צד א'),b:val('כתובת צד ב'),line:val('קוד קו בבזק'),team:val('קבלן מבצע'),date:val('תאריך ביצוע'),sup:val('שם מפקח')};
}

// 27.12 קנה מידה מהמרחקים שכתובים על קווי התשתית (למשל 59.9): אורך כתוב חלקי האורך של הקו בשרטוט. מחזיר מטרים ליחידה, רק כשרוב המדידות מסכימות
function condScale(T,lay){const N=T.filter(t=>/^\d{1,3}(\.\d)?$/.test(t.s)&&+t.s>=25),R=[],L=Object.entries(lay).filter(([n])=>/COND_L/i.test(n)).flatMap(([,e])=>e.line).filter(P=>P.length>1).map(P=>({P,l:len(P)})).filter(o=>o.l>15);
  for(const t of N.slice(0,1500)){const h=Math.hypot(t.a[0],t.a[1])||1,ux=t.a[0]/h,uy=t.a[1]/h,q=[t.x+ux*t.w/2,t.y+uy*t.w/2];let b=null,m=12;for(const o of L)for(let i=1;i<o.P.length;i++){const a=o.P[i-1],c=o.P[i],l=dist(a,c);if(l<8||Math.abs((c[0]-a[0])*ux+(c[1]-a[1])*uy)<l*.97)continue;const d=dist(q,proj(q,a,c)[0]);if(d<m){m=d;b=o}}if(b)R.push(+t.s/b.l)}
  let best=[];for(const r of R){const g=R.filter(x=>Math.abs(x/r-1)<.03);if(g.length>best.length)best=g}if(best.length<5)return null;const c=med(best),W=R.filter(x=>Math.abs(x/c-1)>.08);let k=0;for(const r of W)k=Math.max(k,W.filter(x=>Math.abs(x/r-1)<.03).length);return best.length>=R.length*.35||best.length>=12&&best.length>=k*2.5?{v:c,n:best.length}:null}
async function readMap(pdfjs,doc,page,tick){
  const T=await items(page),pos={},tx={};
  for(const t of T){const m=t.s.match(/^\d{5,7}$/);if(!m)continue;const h=Math.hypot(t.a[0],t.a[1])||1,q=[t.x+t.a[0]/h*t.w/2,t.y+t.a[1]/h*t.w/2],o=pos[m[0]]??=[];(tx[m[0]]??=[]).push({q,h,a:Math.atan2(t.a[1],t.a[0])});if(o.every(z=>dist(z,q)>1))o.push(q)}
  tick&&tick('קורא את הקווים במפה');
  const O=await page.getOperatorList(),oc=await doc.getOptionalContentConfig(),S=pdfjs.OPS,lay={};
  let M=[1,0,0,1,0,0],st=[],L=[],col='',scol=[0,0,0],pend=null;
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const nm=id=>oc?.getGroup?.(id)?.name||'';
  for(let i=0;i<O.fnArray.length;i++){const f=O.fnArray[i],a=O.argsArray[i];
    if(f===S.save)st.push([M,scol]);else if(f===S.restore){const z=st.pop();if(z)[M,scol]=z}
    else if(f===S.transform)M=mul(M,a);
    else if(f===S.beginMarkedContentProps)L.push(a[0]==='OC'?nm(a[1]?.id):'');else if(f===S.beginMarkedContent)L.push('');else if(f===S.endMarkedContent)L.pop();
    else if(f===S.setStrokeRGBColor)scol=[a[0],a[1],a[2]];else if(f===S.setStrokeGray)scol=[a[0]*255,a[0]*255,a[0]*255];
    else if(f===S.constructPath){const[ops,xy]=a,P=[];let k=0,c=null;const pt=()=>{const x=xy[k++],y=xy[k++];return[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]]};
      for(const o of ops){if(o===S.moveTo){c=[pt()];P.push(c)}else if(o===S.lineTo)c&&c.push(pt());else if(o===S.curveTo){k+=4;c&&c.push(pt())}else if(o===S.curveTo2||o===S.curveTo3){k+=2;c&&c.push(pt())}else if(o===S.closePath)c&&(c.z=1);else if(o===S.rectangle)k+=4}pend=P}
    else if(f===S.stroke||f===S.closeStroke||f===S.fillStroke||f===S.closeFillStroke||f===S.fill||f===S.eoFill){if(pend){const n=[...L].reverse().find(Boolean)||'',fill=f!==S.stroke&&f!==S.closeStroke,e=lay[n]??={line:[],fill:[],gray:0};
      (fill?e.fill:e.line).push(...pend);if(!fill&&Math.abs(scol[0]-scol[1])<4&&Math.abs(scol[1]-scol[2])<4&&scol[0]>90&&scol[0]<225)e.gray+=pend.length;pend=null}}
    else if(f===S.endPath)pend=null}
  const sc=T.map(t=>/(?:^|\D)1\s*:\s*(\d{3,5})(?!\d)/.exec(t.s.replace(/,/g,''))).filter(Boolean).map(m=>+m[1]).filter(n=>n>=250&&n<=50000);
  return{pos,tx,lay,mpu:condScale(T,lay),ext:page.view,plot:new Set(sc).size===1?sc[0]:0};
}
// AutoCAD plots a wide polyline as pairs of triangles: take the centre line
function segs(e){const o=[];for(const P of e.line)for(let i=1;i<P.length;i++)o.push([P[i-1],P[i]]);
  const F=e.fill;for(let i=0;i+1<F.length;i+=2){const[A,B,C]=F[i],D=F[i+1]&&F[i+1][2];if(A&&B&&C&&D)o.push([[(A[0]+B[0])/2,(A[1]+B[1])/2],[(C[0]+D[0])/2,(C[1]+D[1])/2]])}
  return o.filter(s=>dist(s[0],s[1])>.01)}
const proj=(p,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y||1e-9,t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l));return[[a[0]+t*x,a[1]+t*y],t]};
function rdp(P,e){if(P.length<3)return P;let m=0,k=0;for(let i=1;i<P.length-1;i++){const d=dist(P[i],proj(P[i],P[0],P[P.length-1])[0]);if(d>m){m=d;k=i}}return m>e?[...rdp(P.slice(0,k+1),e).slice(0,-1),...rdp(P.slice(k),e)]:[P[0],P[P.length-1]]}

// choose a position for every manhole; repeated numbers take the one nearest the chain
function place(C,pos){for(const c of C){const K=c.g.map(g=>pos[g]||[]);let prev=null;const idx=K.map((k,i)=>k.length?i:-1).filter(i=>i>=0);c.p=c.g.map(()=>null);
  let best=null;for(const i of idx){const k=K[i].map(q=>{if(!prev)return{q,w:0,b:null};let r=null;for(const z of prev){const w=z.w+dist(z.q,q);if(!r||w<r.w)r={q,w,b:z}}return r});k.forEach(z=>z.i=i);prev=k}
  if(prev){best=prev.reduce((a,b)=>a.w<b.w?a:b);while(best){c.p[best.i]=best.q;best=best.b}}}}

function trace(C,E,SC){
  const N=[],G=[],nid=(p,t)=>{for(let i=0;i<N.length;i++)if(dist(p,N[i])<t)return i;N.push(p);G.push(new Map);return N.length-1};
  const add=(a,b)=>{if(a!==b){const w=dist(N[a],N[b]);if(w<(G[a].get(b)??1e9)){G[a].set(b,w);G[b].set(a,w)}}};
  const ed=E.map(s=>[nid(s[0],4/SC),nid(s[1],4/SC)]).filter(e=>e[0]!==e[1]),cut=ed.map(()=>[]),mk=new Map,key=(g,p)=>g+'|'+p;
  for(const c of C)c.g.forEach((g,i)=>{const p=c.p[i];if(!p||mk.has(key(g,p)))return;let b=[1e9];ed.forEach((e,j)=>{const[q,t]=proj(p,N[e[0]],N[e[1]]),d=dist(p,q);if(d<b[0])b=[d,j,q,t]});
    if(b[0]*SC>40){mk.set(key(g,p),-1);return}N.push(b[2]);G.push(new Map);cut[b[1]].push([b[3],N.length-1]);mk.set(key(g,p),N.length-1)});
  ed.forEach((e,j)=>{const L=[[0,e[0]],...cut[j].sort((a,b)=>a[0]-b[0]),[1,e[1]]];for(let i=1;i<L.length;i++)add(L[i-1][1],L[i][1])});
  const ends=N.map((_,i)=>i).filter(i=>G[i].size===1);
  const path=(s,t,max)=>{if(s<0||t<0)return null;const d=new Map([[s,0]]),pv=new Map,Q=new Set([s]);while(Q.size){let u=-1,m=1e18;for(const q of Q)if(d.get(q)<m){m=d.get(q);u=q}if(u===t)break;if(m>max)return null;Q.delete(u);for(const[v,w]of G[u])if(m+w<(d.get(v)??1e18)){d.set(v,m+w);pv.set(v,u);Q.add(v)}}
    if(!d.has(t))return null;const o=[t];while(o[0]!==s)o.unshift(pv.get(o[0]));return o.map(i=>N[i])};
  const cutAt=(P,f)=>{let L=len(P)*f;for(let i=1;i<P.length;i++){const w=dist(P[i-1],P[i]);if(L<=w){const t=w?L/w:0,q=[P[i-1][0]+(P[i][0]-P[i-1][0])*t,P[i-1][1]+(P[i][1]-P[i-1][1])*t];return[[...P.slice(0,i),q],[q,...P.slice(i)]]}L-=w}return[P,[P[P.length-1]]]};
  for(const c of C){c.path=[];c.guess=[];const k=c.p.map((p,i)=>p?i:-1).filter(i=>i>=0),id=i=>mk.get(key(c.g[i],c.p[i]));
    for(let z=1;z<k.length;z++){const i=k[z-1],j=k[z],D=c.d.slice(i,j).reduce((a,b)=>a+(b||0),0)||1;let P=path(id(i),id(j),(D*2.5+300)/SC)||[c.p[i],c.p[j]],left=D;
      for(let m=i+1;m<j;m++){const f=(c.d[m-1]||0)/(left||1),[A,B]=cutAt(P,f);c.path[m-1]=A;c.p[m]=A[A.length-1];c.guess.push(m);left-=c.d[m-1]||0;P=B}c.path[j-1]=P}
    const edge=(known,miss,seg)=>{if(known==null)return;const want=(c.d[seg]||0)/SC,s=id(known);let b=null;for(const e of ends){if(s<0||dist(N[e],c.p[known])>want*1.6+15)continue;const P=path(s,e,want*2+40);if(P&&(!b||Math.abs(len(P)-want)<Math.abs(len(b)-want)))b=P}
      if(b){c.p[miss]=b[b.length-1];c.path[seg]=miss>known?b:b.reverse();c.guess.push(miss)}};
    const n=c.g.length;if(k.length){if(k[0]===1)edge(1,0,0);if(k[k.length-1]===n-2)edge(n-2,n-1,n-2)}
    for(let i=0;i<n-1;i++)c.path[i]??=null}
}
// 27.12 אותו ציר משורטט לפעמים בכמה שכבות לפי גודל הכבל (48F - כבל, 288F - כבל): שכבות ששמן זהה מלבד המספר
const fam=n=>n.replace(/\d+/g,'').trim(),kin=(a,b)=>fam(b).startsWith(fam(a));
const cableLayer=(C,lay)=>{const ps=C.flatMap(c=>c.p.filter(Boolean)).slice(0,120);if(!ps.length)return[];const all=Object.entries(lay).map(([n,e])=>({n,s:segs(e)})).filter(l=>l.s.length>5&&!/road|bldg|build|רקע|כביש|מבנ|FRAME/i.test(l.n));
  const score=l=>med(ps.map(p=>{let m=1e9;for(const s of l.s){const d=dist(p,proj(p,s[0],s[1])[0]);if(d<m)m=d}return m}));
  const wide=l=>l.s.reduce((a,s)=>a+dist(s[0],s[1]),0),need=C.reduce((a,c)=>{for(let i=1;i<c.p.length;i++)if(c.p[i]&&c.p[i-1])a+=dist(c.p[i],c.p[i-1]);return a},0)*.8;
  const ok=all.filter(l=>wide(l)>need).map(l=>({...l,m:score(l)})).filter(l=>l.m<6);
  ok.sort((a,b)=>(/כבל|cable/i.test(b.n)&&!/קיים/.test(b.n))-(/כבל|cable/i.test(a.n)&&!/קיים/.test(a.n))||a.m-b.m);if(ok[0])return ok[0].s;const K=all.filter(l=>/כבל|cable/i.test(l.n)&&!/קיים|exist|text|טקסט|txt/i.test(l.n)).sort((a,b)=>wide(b)-wide(a)),U=K.filter(l=>kin(K[0].n,l.n));if(U.length<2)return[];const u={s:U.flatMap(l=>l.s)};return wide(u)>need&&score(u)<6?u.s:[]};

// כמה גיליונות של אותו ציר: מיישר אותם לגיליון אחד לפי גובים שמופיעים בשניהם (הזזה, סיבוב וקנה מידה)
function align(A,B){const s=Object.keys(A.pos).filter(g=>B.pos[g]&&A.pos[g].length===1&&B.pos[g].length===1),a=s.map(g=>A.pos[g][0]),b=s.map(g=>B.pos[g][0]);if(s.length<4)return null;
  const T=(z,t)=>p=>[z[0]*p[0]-z[1]*p[1]+t[0],z[1]*p[0]+z[0]*p[1]+t[1]],two=(i,j)=>{const x=b[j][0]-b[i][0],y=b[j][1]-b[i][1],l=x*x+y*y;if(l<900)return null;const u=a[j][0]-a[i][0],v=a[j][1]-a[i][1],z=[(u*x+v*y)/l,(v*x-u*y)/l];return[z,[a[i][0]-z[0]*b[i][0]+z[1]*b[i][1],a[i][1]-z[1]*b[i][0]-z[0]*b[i][1]]]};
  let best=[],sd=7;const rnd=n=>(sd=sd*16807%2147483647)%n;for(let k=0;k<600;k++){const i=rnd(s.length),j=rnd(s.length);if(i===j)continue;const t=two(i,j);if(!t)continue;const f=T(...t),o=[];for(let q=0;q<s.length;q++)if(dist(f(b[q]),a[q])<4)o.push(q);if(o.length>best.length)best=o}
  if(best.length<4||best.length<s.length*.3)return null;
  const n=best.length,m=(P,k)=>best.reduce((t,i)=>t+P[i][k],0)/n,ax=m(a,0),ay=m(a,1),bx=m(b,0),by=m(b,1);let l=0,c=0,d=0;for(const i of best){const x=b[i][0]-bx,y=b[i][1]-by,u=a[i][0]-ax,v=a[i][1]-ay;l+=x*x+y*y;c+=u*x+v*y;d+=v*x-u*y}const z=[c/l,d/l],f=T(z,[ax-z[0]*bx+z[1]*by,ay-z[1]*bx-z[0]*by]);
  return{f,n,err:med(best.map(i=>dist(f(b[i]),a[i])))}}
// 27.12 גיליונות שכנים עם פחות מארבעה גובים משותפים: הכיתוב של גוב משותף אחד נותן מקום, גודל וסיבוב, והקווים שמופיעים בשני הגיליונות מדייקים ומאמתים.
// בלי התאמה ברורה של הקווים אין חיבור. A,B = תוצאות של readMap
const vert=m=>m.vt??=(()=>{const o=[],s=new Set,[x0,y0,x1,y1]=m.ext;for(const e of Object.values(m.lay))for(const L of[e.line,e.fill])for(const P of L)for(const p of P){if(!p||p[0]<x0||p[1]<y0||p[0]>x1||p[1]>y1)continue;const k=Math.round(p[0]*2)+','+Math.round(p[1]*2);if(!s.has(k)){s.add(k);o.push(p)}}
  const g=new Map;o.forEach(p=>{const k=Math.floor(p[0]/8)+','+Math.floor(p[1]/8);(g.get(k)||g.set(k,[]).get(k)).push(p)});return{o,g}})();
const wkC=new WeakMap;
function weak(A,B){if(!A.tx||!B.tx||!A.ext||!B.ext)return null;let c=wkC.get(A);if(!c)wkC.set(A,c=new Map);if(!c.has(B)){let r=weak1(A,B);
  // גיליון שהתוכן שלו חתוך לפני קצה הדף עובר את הבדיקה רק מהכיוון השני
  if(!r){const v=weak1(B,A);if(v){const o=v.f([0,0]),u=v.f([1,0]),z=[u[0]-o[0],u[1]-o[1]],l=z[0]*z[0]+z[1]*z[1];r={...v,f:p=>{const x=p[0]-o[0],y=p[1]-o[1];return[(x*z[0]+y*z[1])/l,(y*z[0]-x*z[1])/l]}}}}c.set(B,r)}return c.get(B)}
function weak1(A,B){const S=Object.keys(A.tx).filter(g=>B.tx[g]).slice(0,12);if(!S.length)return null;const va=vert(A),vb=vert(B),[X0,Y0,X1,Y1]=A.ext;
  const T=z=>p=>[z[0]*p[0]-z[1]*p[1]+z[2],z[1]*p[0]+z[0]*p[1]+z[3]],near=(q,r)=>{let b=null,m=r;const i=Math.floor(q[0]/8),j=Math.floor(q[1]/8);for(let x=i-1;x<=i+1;x++)for(let y=j-1;y<=j+1;y++)for(const p of va.g.get(x+','+y)||[]){const d=dist(p,q);if(d<m){m=d;b=p}}return b};
  const inA=q=>q[0]>X0+2&&q[1]>Y0+2&&q[0]<X1-2&&q[1]<Y1-2,hits=(z,r,c,R)=>{const f=T(z),o=[];let n=0;for(const p of vb.o){const q=f(p);if(!inA(q)||c&&dist(q,c)>R)continue;n++;const a=near(q,r);if(a)o.push([p,a])}return{o,n}};
  const fit=(H)=>{const n=H.length;let ax=0,ay=0,bx=0,by=0,l=0,c=0,d=0;for(const[b,a]of H){ax+=a[0]/n;ay+=a[1]/n;bx+=b[0]/n;by+=b[1]/n}for(const[b,a]of H){const x=b[0]-bx,y=b[1]-by,u=a[0]-ax,v=a[1]-ay;l+=x*x+y*y;c+=u*x+v*y;d+=v*x-u*y}if(l<1)return null;const z=[c/l,d/l];return[z[0],z[1],ax-z[0]*bx+z[1]*by,ay-z[1]*bx-z[0]*by]};
  let best=null;for(const g of S)for(const a of A.tx[g].slice(0,4))for(const b of B.tx[g].slice(0,4)){const k=a.h/b.h,w=a.a-b.a,k0=k,c0=k*Math.cos(w),s0=k*Math.sin(w);let z=[c0,s0,a.q[0]-c0*b.q[0]+s0*b.q[1],a.q[1]-s0*b.q[0]-c0*b.q[1]];
    for(const[R,r]of[[200,5],[500,5],[1200,4],[1e9,3],[1e9,1.5],[1e9,1]]){const h=hits(z,r,a.q,R).o;if(h.length<6)continue;const y=fit(h),m=y&&Math.hypot(y[0],y[1]);if(y&&Math.abs(m/k0-1)<.04)z=y}
    const h=hits(z,1.2),x=h.o.map(p=>p[1]);if(h.o.length<8||h.o.length<h.n*.6)continue;const sp=Math.hypot(Math.max(...x.map(p=>p[0]))-Math.min(...x.map(p=>p[0])),Math.max(...x.map(p=>p[1]))-Math.min(...x.map(p=>p[1])));
    if(sp<150||[[23,14],[-17,26]].some(([i,j])=>hits([z[0],z[1],z[2]+i,z[3]+j],1.2).o.length>h.o.length*.3))continue;if(!best||h.o.length>best.hit)best={f:T(z),n:Math.min(3,S.length),hit:h.o.length,of:h.n,err:med(h.o.map(([p,q])=>dist(T(z)(p),q)))}}
  return best}
const link=(o,m)=>{const r=align({pos:o.pos},m);if(r||!o.m)return r;const w=weak(o.m,m);return w&&{...w,f:p=>o.f(w.f(p))}};
function merge(M,C,first,f0){if(M.length===1&&!f0)return{mpu:M[0].mpu?.v||0,m:M[0],left:[]};const G=[...new Set(C.flatMap(c=>c.g))],cnt=m=>G.filter(g=>m.pos[g]).length,todo=M.map((m,i)=>({m,i,n:cnt(m)})).sort((a,b)=>b.n-a.n);
  const box=m=>{const p=Object.values(m.pos).flat(),x=p.map(q=>q[0]).sort((a,b)=>a-b),y=p.map(q=>q[1]).sort((a,b)=>a-b),k=p.length*.005|0;return[x[k],y[k],x[x.length-1-k],y[y.length-1-k]]},inv=(f)=>{const o=f([0,0]),u=f([1,0]),z=[u[0]-o[0],u[1]-o[1]],l=z[0]*z[0]+z[1]*z[1];return p=>{const x=p[0]-o[0],y=p[1]-o[1];return[(x*z[0]+y*z[1])/l,(y*z[0]-x*z[1])/l]}};
  const put=(m,f)=>{const pos={};for(const g in m.pos)pos[g]=m.pos[g].map(f);return{m,f,g:inv(f),b:box(m),pos}},on=[put(todo.splice(first==null?0:todo.findIndex(t=>t.i===first),1)[0].m,f0||(p=>p))];
  while(todo.length){let b=null;for(const t of todo)for(const o of on){const r=link(o,t.m);if(r&&(!b||r.n>b.r.n))b={t,r}}if(!b)break;on.push(put(b.t.m,b.r.f));todo.splice(todo.indexOf(b.t),1)}
  // גיליון שלא מוסיף גובים של הציר (מפת-על) עוזר רק ביישור
  const seen=new Set,use=[];for(const o of [...on].sort((a,b)=>cnt(b.m)-cnt(a.m))){const w=G.filter(g=>o.pos[g]&&!seen.has(g));if(use.length&&!w.length)continue;w.forEach(g=>seen.add(g));use.push(o)}
  const pos={},lay={};use.forEach((o,k)=>{for(const g in o.pos)for(const p of o.pos[g]){const z=pos[g]??=[];if(z.every(q=>dist(p,q)>8))z.push(p)}
    const cover=p=>use.slice(0,k).some(u=>{const q=u.g(p);return q[0]>u.b[0]&&q[1]>u.b[1]&&q[0]<u.b[2]&&q[1]<u.b[3]});
    for(const[n,e]of Object.entries(o.m.lay)){const cab=/כבל|cable|enclos|קלוז/i.test(n),x=lay[n]??={line:[],fill:[],gray:0},mv=P=>{const q=P.map(o.f);if(P.z)q.z=P.z;return q};for(const P of e.line){const q=mv(P);if(q.length&&(cab||!cover(q[q.length>>1])))x.line.push(q)}for(const P of e.fill)x.fill.push(mv(P));x.gray+=e.gray*(e.line.length?1:0)}});
  const sc=on.filter(o=>o.m.mpu).sort((a,b)=>b.m.mpu.n-a.m.mpu.n)[0];let mpu=0;if(sc){const a=sc.f([0,0]),b=sc.f([1,0]);mpu=sc.m.mpu.v/dist(a,b)}
  return{mpu,m:{pos,lay,ext:use[0].m.ext},left:todo.map(t=>t.i),used:use.length}}

const nearR=(route,SC)=>{const cell=500/SC;return r=>{const s=new Set;for(const p of route){const a=Math.round(p[0]/cell),b=Math.round(p[1]/cell);for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)s.add((a+i)+','+(b+j))}return p=>s.has(Math.round(p[0]/cell)+','+Math.round(p[1]/cell))}};
function ground(route,lay,SC,skip){const near=nearR(route,SC),n1=near(1),n4=near(4),bg=[];for(const[n,e]of Object.entries(lay)){const b=/bldg|build|מבנ/i.test(n),r=/road|street|כביש|רחוב/i.test(n)&&!/unpaved/i.test(n),u=/unpaved/i.test(n);if(!b&&!r&&!u&&!(e.gray>e.line.length*.8&&e.line.length>200))continue;const k=b?0:r?1:2;
    for(const P of e.line){if(P.length<2||!(k?n4:n1)(P[P.length>>1])||skip?.(P[P.length>>1]))continue;const z=rdp(P,(k?3:1.5)/SC);if(len(z)*SC<4)continue;bg.push([k,...z.flatMap(p=>[Math.round(p[0]*SC),Math.round(p[1]*SC)])])}}return bg}
const enclOf=(C,lay,SC)=>{const sy=Object.entries(lay).filter(([n])=>/enclos|closure|splice.?cl|קלוז/i.test(n)).flatMap(([,e])=>e.line.map(P=>P[0]).filter(Boolean));return[...new Set(C.flatMap(c=>[0,c.g.length-1].filter(i=>c.p[i]&&!c.guess.includes(i)&&sy.some(z=>dist(z,c.p[i])*SC<25)).map(i=>c.g[i])))]};

// C: sketch cables, m: result of readMap. Returns the stored project (metres, y up)
function build(C,m,name,o={}){
  C=C.map(c=>({...c}));place(C,m.pos);
  const R=[];C.forEach(c=>c.d.forEach((v,i)=>{if(v>15&&c.p[i]&&c.p[i+1]){const w=dist(c.p[i],c.p[i+1]);if(w>0)R.push([v,v/w])}}));{const L=R.filter(x=>x[0]>60),U=(L.length>2?L:R).map(x=>x[1]);R.length=0;R.push(...U)}
  if(R.length<3)throw Error('לא נמצאו על המפה הגובים שבסקיצות. בדוק שהמפה והסקיצות שייכות לאותו ציר.');
  const SC=med(R),E=cableLayer(C,m.lay);trace(C,E,SC);
  const q=p=>[Math.round(p[0]*SC*10)/10,Math.round(p[1]*SC*10)/10];
  // background near the route, simplified
  const route=[...C.flatMap(c=>c.p.filter(Boolean)),...(o.full?Object.values(m.pos).flat():[])],n1=nearR(route,SC)(1),bg=ground(route,m.lay,SC),encl=enclOf(C,m.lay,SC);
  const mh={};for(const g in m.pos)if(m.pos[g].some(n1))mh[g]=m.pos[g].filter(n1).map(q);
  return{v:1,name,sc:SC,...(o.full?{full:1}:{}),cables:C.map(c=>({...c,p:c.p.map(p=>p&&q(p)),path:c.path.map(P=>P&&rdp(P,1/SC).map(q)),len:c.path.map(P=>P?Math.round(len(P)*SC):null)})),encl,mh,line:E.map(s=>s.map(q)),bg};
}
// 27.12 מפה של המתכנן בלי סקיצות: גובים, קווי הכבלים והרקע. קנה המידה נלקח מהכיתוב במפה (1:2500), ואם אין – הערכה לפי הצפיפות של הגובים. עדיף: האורכים שכתובים על קווי התשתית
function rawMap(M,name,o={}){const all=[...new Set(M.flatMap(m=>Object.keys(m.pos)))],mg=merge(M,[{g:all}],o.first,o.f0),m=mg.m,pts=Object.values(m.pos).flat();if(pts.length<2)throw Error('לא נמצאו מספיק גובים במפה.');
  const plot=M.map(x=>x.plot).find(Boolean)||0,nn=pts.slice(0,400).map(p=>{let b=1e9;for(const q of pts)if(q!==p){const d=dist(p,q);if(d>.5&&d<b)b=d}return b}).filter(d=>d<1e9),SC=o.sc||mg.mpu||(plot?plot*.0254/72:o.sc0||55/(med(nn)||1));
  const L=Object.entries(m.lay).filter(([n])=>/כבל|cable|fib(er|re)|סיב/i.test(n)&&!/קיים|exist|text|טקסט|txt/i.test(n)).map(([n,e])=>({n,s:segs(e)})).filter(l=>l.s.length).sort((a,b)=>b.s.length-a.s.length),LS=L.filter(l=>kin(L[0].n,l.n)).flatMap(l=>l.s);
  const q=p=>[Math.round(p[0]*SC*10)/10,Math.round(p[1]*SC*10)/10],mh={};for(const g in m.pos)mh[g]=m.pos[g].map(q);return{left:mg.left,data:{v:1,name,sc:SC,scOk:o.scOk||!!(mg.mpu||plot),raw:1,cables:[],encl:[],mh,line:LS.map(s=>s.map(q)),bg:ground(pts,m.lay,SC)}}}
// הגיליון שלפיו מניחים את כולם כדי שמפה שמורה (raw) לא תזוז: i = הגיליון, f = המקום שלו במפה. null = אין גיליון שמזוהה עם המפה
const rawBase=(M,pr)=>{let b=-1,m=1;M.forEach((x,i)=>{let n=0;for(const g in x.pos)if(pr.mh[g]?.some(p=>x.pos[g].some(q=>Math.abs(q[0]*pr.sc-p[0])<.2&&Math.abs(q[1]*pr.sc-p[1])<.2)))n++;if(n>m){m=n;b=i}});if(b>=0)return{i:b,f:null};
  const pos={};for(const g in pr.mh)pos[g]=pr.mh[g].map(p=>[p[0]/pr.sc,p[1]/pr.sc]);let w=null;M.forEach((x,i)=>{const a=align({pos},x);if(a&&(!w||a.n>w.n))w={i,f:a.f,n:a.n}});return w};
// add or replace cables on a stored project
function extend(proj,C){const N=C.map(c=>({...c}));place(N,proj.mh);const miss=N.filter(c=>c.p.filter(Boolean).length<2).map(c=>c.n),ok=N.filter(c=>!miss.includes(c.n));trace(ok,proj.line,1);
  const q=p=>p.map(v=>Math.round(v*10)/10),add=ok.map(c=>({...c,p:c.p.map(p=>p&&q(p)),path:c.path.map(P=>P&&rdp(P,1).map(q)),len:c.path.map(P=>P?Math.round(len(P)):null)}));
  return{proj:{...proj,cables:[...proj.cables.filter(c=>!add.some(a=>a.n===c.n||String(a.n).split('-').includes(String(c.n)))),...add].sort(nSort)},add:add.map(c=>c.n),miss}}
// מרחיב ציר שמור בגיליונות נוספים. מה שכבר על המפה נשאר במקומו; משלימים רק כבלים שחסר להם מיקום, ומוסיפים כבלים חדשים (C)
// גיליון עם bridge = כבר חלק מהציר, משמש רק כדי לחבר אליו את החדשים
function addMaps(pr,M,C){const SC=pr.sc,dn=p=>[p[0]/SC,p[1]/SC],up=p=>[Math.round(p[0]*SC*10)/10,Math.round(p[1]*SC*10)/10],pos={};for(const g in pr.mh)pos[g]=pr.mh[g].map(dn);
  const on=[],todo=M.map((m,i)=>({m,i}));while(todo.length){let b=null;for(const t of todo)for(const o of [{pos},...on]){const r=link(o,t.m);if(r&&(!b||r.n>b.r.n))b={t,r}}if(!b)break;
    const f=b.r.f,mv=P=>{const q=P.map(f);if(P.z)q.z=P.z;return q},m=b.t.m,o={i:b.t.i,pos:{},lay:{},m,f};for(const g in m.pos)o.pos[g]=m.pos[g].map(f);for(const[n,e]of Object.entries(m.lay))o.lay[n]={line:e.line.map(mv),fill:e.fill.map(mv),gray:e.gray};on.push(o);todo.splice(todo.indexOf(b.t),1)}
  const left=todo.filter(t=>!t.m.bridge).map(t=>t.i);on.splice(0,on.length,...on.filter(o=>!o.m.bridge));if(!on.length)return{left,on:0};
  const U={};for(const g in pos)U[g]=[...pos[g]];const nw=new Set;for(const o of on)for(const g in o.pos)for(const p of o.pos[g]){const z=U[g]??=[];if(z.every(q=>dist(p,q)*SC>25)){z.push(p);nw.add(g)}}
  const has=n=>pr.cables.some(c=>c.n===n),fix=c=>c.p.some((p,i)=>!p||c.guess.includes(i)&&nw.has(c.g[i])&&!c.chg?.length),add=C.filter(c=>!has(c.n)),T=[...pr.cables.filter(fix),...add].map(c=>({...c}));place(T,U);
  const ok=T.filter(c=>c.p.filter(Boolean).length>1),E=(pr.line||[]).map(s=>s.map(dn));
  for(const o of on){const on1=ok.map(c=>({...c,p:c.p.map((p,i)=>p&&o.pos[c.g[i]]?.some(q=>dist(p,q)*SC<25)?p:null)}));E.push(...cableLayer(on1,o.lay))}
  trace(ok,E,SC);const fin=ok.map(c=>({...c,p:c.p.map(p=>p&&up(p)),path:c.path.map(P=>P&&rdp(P,1/SC).map(up)),len:c.path.map(P=>P?Math.round(len(P)*SC):null)}));
  // רקע וגובים רק באזור שעוד לא היה במפה
  const K=p=>Math.round(p[0]*SC/250)+','+Math.round(p[1]*SC/250),old=new Set;for(const b of pr.bg)for(let i=1;i<b.length;i+=2)old.add(K([b[i]/SC,b[i+1]/SC]));for(const g in pos)pos[g].forEach(p=>old.add(K(p)));
  const route=ok.flatMap(c=>c.p.filter(Boolean)),bg=[...pr.bg],mh={...pr.mh},n1=nearR(route,SC)(1);for(const o of on){const cov=new Set(old);bg.push(...ground(route,o.lay,SC,p=>cov.has(K(p))));for(const e of Object.values(o.lay))for(const P of e.line)P.length&&old.add(K(P[P.length>>1]))}
  for(const g of nw){const z=U[g].slice((pos[g]||[]).length).filter(n1).map(up);if(z.length)mh[g]=[...(mh[g]||[]),...z]}
  const encl=[...new Set([...(pr.encl||[]),...on.flatMap(o=>enclOf(ok,o.lay,SC))])],cables=[...pr.cables.map(c=>fin.find(x=>x.n===c.n)||c),...add.map(c=>fin.find(x=>x.n===c.n)).filter(Boolean)].sort(nSort);
  const full=c=>c.p.every(Boolean);return{proj:{...pr,cables,mh,encl,bg,line:[...(pr.line||[]),...E.slice((pr.line||[]).length).map(s=>s.map(up))]},left,on:on.length,
    fixed:fin.filter(c=>has(c.n)&&c.p.filter(Boolean).length>pr.cables.find(x=>x.n===c.n).p.filter(Boolean).length).map(c=>c.n),add:add.filter(c=>fin.some(x=>x.n===c.n)).map(c=>c.n),miss:add.filter(c=>!fin.some(x=>x.n===c.n)).map(c=>c.n),dup:C.filter(c=>has(c.n)).map(c=>c.n),off:cables.filter(c=>!full(c)).map(c=>c.n)}}
const api={weak,rawBase,items,sketchPage,readMap,align,merge,build,rawMap,extend,addMaps};
if(typeof module!=='undefined')module.exports=api;else root.Parse=api;
})(typeof self!=='undefined'?self:this);
