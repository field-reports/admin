/* 24.12 קריאת סקיצה אחרי ביצוע מתמונה, בתוך הדפדפן (Tesseract, בלי שרת ובלי AI).
   מוצאים את הריבועים הכחולים, קוראים כל מידה וכל מספר גוב בנפרד, ומשווים לגובים שבתכנון.
   לא מתקנים מספרים: מה שלא נקרא בביטחון מסומן low והמשתמש מאשר לפני שמירה. */
const Sketch=(()=>{
let W=null;
const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('רכיב הקריאה לא נטען. רענן את הדף.'));document.head.append(s)});
const worker=()=>W??=(async()=>{if(!window.Tesseract)await load('ocr/tesseract.min.js');const b=new URL('ocr/',location.href).href.replace(/\?.*$/,'');
  return Tesseract.createWorker('eng',1,{workerPath:b+'worker.min.js',corePath:b+'tesseract-core-simd-lstm.wasm.js',langPath:b.replace(/\/$/,''),workerBlobURL:false})})().catch(e=>{W=null;throw e instanceof Error?e:Error('רכיב הקריאה לא נטען. רענן את הדף.')});
const DBG=(...a)=>window.DBG&&console.log(...a);
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]};
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
// מרחק עריכה בין שני מספרים
const ed=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]};

// JPG דחוס מדהה את הכחול, לכן מנסים כמה ספי צבע ולוקחים את הראשון שמוצא הכי הרבה ריבועים
function boxes(D,w,h){let b=[];for(const[t,m]of[[24,165],[15,165],[9,165],[22,205],[14,205],[11,226],[8,238]]){const x=boxesAt(D,w,h,t,m);if(x.flat().length>b.flat().length*1.1)b=x}return b}
function boxesAt(D,w,h,T,M){const d=D.data,B=new Uint8Array(w*h);for(let i=0,k=0;i<B.length;i++,k+=4)if(d[k+2]>d[k]+T&&d[k+2]>=d[k+1]&&d[k]<M)B[i]=1;
  const C=[],st=[];for(let i=0;i<B.length;i++){if(B[i]!==1)continue;let x0=w,x1=0,y0=h,y1=0,n=0;st.push(i);B[i]=2;while(st.length){const p=st.pop(),x=p%w,y=p/w|0;n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const u=x+a,v=y+b;if(u>=0&&v>=0&&u<w&&v<h&&B[v*w+u]===1){B[v*w+u]=2;st.push(v*w+u)}}}
    if(n>30)C.push({x0,x1,y0,y1})}
  const tall=C.map(c=>c.y1-c.y0).filter(v=>v>h*.025&&v<h*.2);if(tall.length<2)return[];const H=med(tall.filter(v=>v>med(tall)*.7)),rows=[];
  // ריבוע שהטקסט חתך לחתיכות: מחברים חתיכות שביחד יוצרות ריבוע בגודל הרגיל
  {const full=C.filter(c=>c.y1-c.y0>H*.85&&c.y1-c.y0<H*1.2&&c.x1-c.x0>H*.8&&c.x1-c.x0<H*2.4);if(full.length>1){const bw=med(full.map(c=>c.x1-c.x0)),Q=C.filter(c=>!full.includes(c)&&c.y1-c.y0<H*1.1&&(c.x1-c.x0>H*.15||c.y1-c.y0>H*.15)&&c.x1-c.x0<bw*1.08);let go=true;while(go){go=false;out:for(let i=0;i<Q.length;i++)for(let j=i+1;j<Q.length;j++){const a=Q[i],b=Q[j],u={x0:Math.min(a.x0,b.x0),x1:Math.max(a.x1,b.x1),y0:Math.min(a.y0,b.y0),y1:Math.max(a.y1,b.y1)};if(u.x1-u.x0<bw*1.08&&u.y1-u.y0<H*1.1){Q[i]=u;Q.splice(j,1);go=true;break out}}}
    const ok=Q.filter(q=>q.x1-q.x0>bw*.85&&q.y1-q.y0>H*.82);if(ok.length){const rest=C.filter(c=>!ok.some(q=>c.x0>=q.x0-1&&c.x1<=q.x1+1&&c.y0>=q.y0-1&&c.y1<=q.y1+1));C.length=0;C.push(...rest,...ok)}}}
  C.filter(c=>c.y1-c.y0<H*1.35).sort((a,b)=>(b.y1-b.y0)-(a.y1-a.y0)).forEach(c=>{const m=(c.y0+c.y1)/2,r=rows.find(r=>c.y0>r.y0-H*.25&&c.y1<r.y1+H*.25);if(r)r.c.push(c);else if(c.y1-c.y0>H*.75)rows.push({y0:c.y0,y1:c.y1,c:[c]})});
  return rows.sort((a,b)=>a.y0-b.y0).map(r=>{const o=[];r.c.sort((a,b)=>a.x0-b.x0).forEach(c=>{const l=o[o.length-1];if(l&&Math.max(l.x1,c.x1)-l.x0<H*1.65)l.x1=Math.max(l.x1,c.x1);else o.push({x0:c.x0,x1:c.x1,y0:r.y0,y1:r.y1})});return o.filter(b=>b.x1-b.x0>H*.8)}).filter(r=>r.length)}

// שכבת הדיו: בלי הכחול של הריבועים ובלי קווי החיבור השחורים
function ink(D,w,h,H){const d=D.data,g=new Uint8Array(w*h),L=165;for(let i=0,k=0;i<g.length;i++,k+=4){const blue=d[k+2]>d[k]+18&&d[k+2]>=d[k+1]&&d[k+2]>45;g[i]=blue?255:(d[k]*3+d[k+1]*6+d[k+2])/10}
  const cut=(n,m,at,min,thick)=>{for(let a=0;a<n;a++){let s=-1,gap=0;for(let b=0;b<=m;b++){const on=b<m&&g[at(a,b)]<L;if(on){if(s<0)s=b;gap=0}else if(s>=0&&(++gap>2||b===m)){const e=b-gap+1;if(e-s>min)for(let q=s;q<e;q++)for(let t=-thick;t<=thick;t++){const z=a+t;if(z>=0&&z<n)mark[at(z,q)]=1}s=-1;gap=0}}}},mark=new Uint8Array(w*h);
  cut(h,w,(a,b)=>a*w+b,H*.55,1);cut(w,h,(a,b)=>b*w+a,H*.6,1);for(let i=0;i<g.length;i++)if(mark[i])g[i]=255;return g}

const bands=(g,w,x0,x1,y0,y1,H)=>{const o=[];let s=-1,gap=0;for(let y=y0;y<=y1+1;y++){let n=0;if(y<=y1)for(let x=x0;x<=x1;x++)if(g[y*w+x]<130)n++;if(n>1){if(s<0)s=y;gap=0}else if(s>=0&&(++gap>2||y>y1)){o.push([s,y-gap]);s=-1;gap=0}}
  return o.filter(b=>b[1]-b[0]>H*.1).map(([a,b])=>{let l=x1,r=x0;for(let y=a;y<=b;y++)for(let x=x0;x<=x1;x++)if(g[y*w+x]<130){if(x<l)l=x;if(x>r)r=x}return{x0:l,x1:r,y0:a,y1:b}}).filter(b=>b.x1-b.x0>H*.03)};
function strip(g,w,h,b,size,wide=1){let mn=255;for(let y=b.y0;y<=b.y1;y++)for(let x=b.x0;x<=b.x1;x++)if(g[y*w+x]<mn)mn=g[y*w+x];
  // כתב דק ואפור של התוכנה: מחזקים ניגודיות ולוקחים קצת יותר מלמעלה ומלמטה
  const faint=mn>35&&b.y1-b.y0<30,p=3,py=faint?Math.max(3,Math.round((b.y1-b.y0)*.24)):3,hi=faint?205:185,x0=Math.max(0,b.x0-p),y0=Math.max(0,b.y0-py),cw=Math.min(w-1,b.x1+p)-x0+1,ch=Math.min(h-1,b.y1+py)-y0+1,a=canvas(cw,ch),x=a.getContext('2d'),I=x.createImageData(cw,ch);
  for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){let v=g[(y0+j)*w+x0+i];const k=(j*cw+i)*4;v=v>hi?255:faint?Math.max(0,(v-mn)/(hi-mn)*235):v;I.data[k]=I.data[k+1]=I.data[k+2]=v;I.data[k+3]=255}x.putImageData(I,0,0);
  const s=size/(b.y1-b.y0+1),o=canvas(cw*s*wide+40,ch*s+30),z=o.getContext('2d');z.fillStyle='#fff';z.fillRect(0,0,o.width,o.height);z.imageSmoothingQuality='high';z.drawImage(a,20,15,cw*s*wide,ch*s);return o}

// כל "מילה" בדף: רצף של כתמי דיו באותה שורה
function words(g,w,h,H,y0,y1){const S=new Uint8Array(w*h),C=[],st=[];for(let y=y0;y<y1;y++)for(let x=0;x<w;x++){const i=y*w+x;if(S[i]||g[i]>=135)continue;let a=x,b=x,c=y,d=y,n=0;S[i]=1;st.push(i);while(st.length){const p=st.pop(),u=p%w,v=p/w|0;n++;if(u<a)a=u;if(u>b)b=u;if(v<c)c=v;if(v>d)d=v;for(let q=-1;q<2;q++)for(let e=-1;e<2;e++){const X=u+q,Y=v+e;if(X>=0&&X<w&&Y>=y0&&Y<y1&&!S[Y*w+X]&&g[Y*w+X]<135){S[Y*w+X]=1;st.push(Y*w+X)}}}
    const cw=b-a+1,ch=d-c+1;if(ch<H*.1||ch>H*.85||cw>H*2.6||n<12||(cw>H*.3&&ch>H*.2&&n<cw*ch*.13))continue;C.push({x0:a,x1:b,y0:c,y1:d})}
  C.sort((a,b)=>a.x0-b.x0);const W=[];for(const c of C){const ch=c.y1-c.y0+1;let best=null;for(const q of W){const m=Math.min(ch,q.h),o=Math.min(c.y1,q.y1)-Math.max(c.y0,q.y0)+1,gap=c.x0-q.x1;if(o>m*.6&&gap<Math.max(ch,q.h)*.72&&Math.max(ch,q.h)<m*2.2&&(!best||q.x1>best.x1))best=q}if(best){best.x1=Math.max(best.x1,c.x1);best.y0=Math.min(best.y0,c.y0);best.y1=Math.max(best.y1,c.y1);best.h=Math.max(best.h,ch);best.n++}else W.push({...c,h:ch,n:1})}
  return W.filter(q=>q.h>=H*.12&&q.x1-q.x0<H*3.2)}

// קריאה שלא תלויה בסידור: מספר גוב הוא מספר של 5–7 ספרות ליד ריבוע, ומידות הן זוג מספרים אחד מעל השני.
// המידות יכולות להיות מעל מספר הגוב (בתוך הריבוע או מעליו) או מתחתיו; הכיוון נקבע פעם אחת לכל הדף
async function anyLayout(g,w,h,H,R,num,tick,std){const B=R.flat(),top=Math.max(0,Math.round(R[0][0].y0-H*2)),bot=Math.min(h,Math.round(R[R.length-1][0].y1+H*1.7)),W=words(g,w,h,H,top,bot),N=[];let q=0;
  for(const k of W){tick&&tick(++q,W.length);const a=(k.x1-k.x0)/k.h;if(a<.25&&k.h<H*.16)continue;let t=await num(k,/^\d{1,7}$/);if(t&&t.t.length<k.n&&k.n<8){let f=null;for(const z of[1.35,1.6]){const e=await num(k,/^\d{1,7}$/,z);if(e&&e.t.length===k.n){f=e;break}}t=f||{...t,low:true}}if(t)N.push({...k,...t,x:(k.x0+k.x1)/2,y:(k.y0+k.y1)/2})}
  const near=n=>{let m=null;for(const b of B){const dx=Math.abs(n.x-(b.x0+b.x1)/2);if(dx>H*.75||n.y<b.y0-H*.55||n.y>b.y1+H*1.05)continue;const e=dx+Math.abs(n.y-(b.y0+b.y1)/2)*.5;if(!m||e<m.e)m={b,e}}return m?.b};
  const inBox=n=>B.find(b=>n.x>b.x0&&n.x<b.x1&&n.y>b.y0-2&&n.y<b.y1+2);
  const V=N.filter(n=>n.t.length<5),printed=V.filter(n=>{const b=inBox(n);return n.t==='20'&&b&&n.y<b.y0+(b.y1-b.y0)*.46&&!V.some(z=>z!==n&&inBox(z)===b&&z.y>n.y+n.h*.6)});
  let L=N.filter(n=>n.t.length>4).map(n=>({...n,b:near(n)}));
  // מספרי גובים שכבר נקראו ליד הריבועים
  for(const o of std){const t=o.G.find(x=>x.t.length>4&&x.t.length<8);if(!t||o.g||t.t.split('1').length-1>t.t.length/2)continue;const x=(o.box.x0+o.box.x1)/2;if(L.some(l=>l.t===t.t&&l.b===o.box))continue;const i=L.findIndex(l=>l.b===o.box);if(i>=0){if(!L[i].low)continue;L.splice(i,1)}L.push({t:t.t,low:t.low,all:t.all,x,y:t.y,h:H*.2,x0:x-H*.5,x1:x+H*.5,y0:t.y-H*.1,y1:t.y+H*.1,b:o.box})}
  // זוגות: שני מספרים באותו טור, השני מיד מתחת לראשון
  const U=V.filter(n=>!printed.includes(n)).sort((a,b)=>a.y-b.y),P=[],used=new Set,cand=[];for(const a of U)for(const b of U){const mh=Math.max(a.h,b.h),dy=b.y-a.y;if(a===b||+a.t<10&&+b.t<10||dy<mh*.75||dy>mh*4||Math.abs(a.x-b.x)>mh*1.1)continue;const z=Math.abs(+a.t- +b.t);cand.push({a,b,e:dy/mh+Math.abs(a.x-b.x)/mh+(z===20||z===15?0:z>=5&&z<=45?.6:6)})}
  cand.sort((a,b)=>a.e-b.e).forEach(c=>{if(used.has(c.a)||used.has(c.b))return;used.add(c.a);used.add(c.b);P.push({a:c.a,b:c.b,x:(c.a.x+c.b.x)/2,y:(c.a.y+c.b.y)/2,y0:c.a.y0,y1:c.b.y1,z:Math.abs(+c.a.t- +c.b.t)})});
  const link=dir=>{const o=[];let e=0;for(const p of P.filter(p=>p.z>=3&&p.z<=60)){const c=L.filter(l=>dir>0?l.y>p.b.y:l.y<p.a.y).map(l=>({l,d:Math.abs(l.y-p.y)+Math.abs(l.x-p.x)*1.5,dx:Math.abs(l.x-p.x),dy:Math.abs(l.y-p.y)})).filter(c=>c.dx<H*.8&&c.dy<H*3).sort((a,b)=>a.d-b.d)[0];if(c)o.push({p,...c});e+=c?c.d:H*4}o.sort((a,b)=>a.d-b.d);const s=new Set;return{e,o:o.filter(x=>!s.has(x.l)&&s.add(x.l))}};
  const A=link(1),Z=link(-1),K=A.e<=Z.e?A:Z,got=new Map(K.o.map(x=>[x.l,x.p]));
  // מספר גוב שמוזכר בהערה, רחוק מהריבועים, לא נחשב
  L=L.filter(l=>l.b||got.has(l)&&!L.some(z=>z!==l&&z.b&&z.t===l.t)).filter((l,i,a)=>!a.some((z,j)=>z.t===l.t&&(got.has(z)&&!got.has(l)||got.has(z)===got.has(l)&&j<i)));
  const rows=[];for(const l of [...L].sort((a,b)=>a.y-b.y)){const y=l.y,q=rows.find(q=>Math.abs(q.y-y)<H*.6);q?q.i.push({l}):rows.push({y,i:[{l}]})}
  // זוג מידות בלי מספר גוב (למשל "ללא מספר")
  const left=P.filter(p=>p.z>=5&&p.z<=45&&!p.a.low&&!p.b.low&&![...got.values()].includes(p));for(const p of left){const q=rows.map(q=>({q,d:Math.abs(q.y-p.y)})).sort((a,b)=>a.d-b.d)[0];if(q&&q.d<H*2)q.q.i.push({p})}
  const ctr=(l,p)=>{const x0=Math.min(...[l,p?.a,p?.b].filter(Boolean).map(k=>k.x0)),x1=Math.max(...[l,p?.a,p?.b].filter(Boolean).map(k=>k.x1)),y0=Math.min(...[l,p?.a,p?.b].filter(Boolean).map(k=>k.y0)),y1=Math.max(...[l,p?.a,p?.b].filter(Boolean).map(k=>k.y1));return{x0,x1,y0,y1}};
  const out=rows.map(q=>q.i.map(({l,p})=>{p=p||got.get(l);const bb=l?.b||B.find(b=>p&&Math.abs((b.x0+b.x1)/2-p.x)<H*.55&&(b.y0>p.y?b.y0-p.y:p.y-b.y1)<H*1.7&&!L.some(l=>l.b===b));return{box:bb||ctr(l,p),crop:ctr(l,p),hasBox:!!bb,x:l?l.x:p.x,g:'',G:l?[{t:l.t,low:l.low,all:l.all}]:[],v:p?[+p.a.t,+p.b.t]:[null,null],low:p?[p.a.low&&p.z!==20&&p.z!==15?1:0,p.b.low&&p.z!==20&&p.z!==15?1:0]:[0,0],noNum:!l}}).sort((a,b)=>b.x-a.x));
  return{rows:out,pairs:K.o.length,min:Math.min(...[...L,...P].map(z=>z.y0??z.y))}}

async function read(blob,cables,tick,known={g:[]}){let bm;try{bm=await createImageBitmap(blob)}catch{throw Error('התמונה לא נפתחת בדפדפן. שמור אותה כ-JPG או PDF ונסה שוב.')}
  // צילום מסך של טלפון: מורידים את השוליים השחורים
  {const k=Math.min(1,500/Math.max(bm.width,bm.height)),c=canvas(bm.width*k,bm.height*k),x=c.getContext('2d');x.drawImage(bm,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height).data,row=y=>{let n=0;for(let i=0;i<c.width;i++)if(d[(y*c.width+i)*4+1]>140)n++;return n>c.width*.45};let a=0,b=c.height-1;while(a<b&&!row(a))a++;while(b>a&&!row(b))b--;if(b-a>c.height*.15&&b-a<c.height*.93)bm=await createImageBitmap(bm,0,Math.ceil(a/k)+2,bm.width,Math.floor((b-a)/k)-4)}
  // מגדילים כך שגובה ריבוע יהיה כ-110 נקודות, גם בצילום מסך קטן
  let s=Math.min(3,2600/bm.width),cv,D,R,H,w,h;for(let z=0;z<2;z++){cv=canvas(bm.width*s,bm.height*s);const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.imageSmoothingQuality='high';cx.drawImage(bm,0,0,cv.width,cv.height);
    w=cv.width;h=cv.height;D=cx.getImageData(0,0,w,h);R=boxes(D,w,h);if(R.flat().length<2)return null;H=med(R.map(r=>r[0].y1-r[0].y0));const f=Math.min(110/H,Math.sqrt(15e6/(w*h)));if(z||f>.85&&f<1.18)break;s*=f}
  if(H/s<30)throw Error('התמונה קטנה מדי לקריאה. בוואטסאפ כדאי לשלוח ולשמור אותה כמסמך, או להעלות את ה-PDF');
  const g=ink(D,w,h,H),T=await worker();
  const num=async(b,re,wide=1)=>{const v=[];for(const z of[38,52,30]){await T.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});const{data}=await T.recognize(strip(g,w,h,b,z,wide)),t=data.text.replace(/\D/g,'');v.push({t,c:data.confidence});if(v.length>1&&v[0].t===v[1].t)break}
    const ok=v.filter(x=>re.test(x.t));if(!ok.length)return null;const n={};ok.forEach(x=>n[x.t]=(n[x.t]||0)+1);const t=Object.keys(n).sort((a,b)=>n[b]-n[a])[0];return{t,low:n[t]<2,all:Object.keys(n)}};
  // מספר גוב קטן או מטושטש: עוד קריאות, ובסוף בוחרים את זו שמופיעה במפה או הכי נפוצה
  const label=async(l,first)=>{const t=await num(l,/^\d{4,9}$/);if(!t&&!(first&&l.x1-l.x0>H*.5&&l.x1-l.x0<H*.95)||t&&t.t.length===6&&!t.low)return t;const n={};const add=x=>{if(/^\d{6}$/.test(x))n[x]=(n[x]||0)+1};t?.all.forEach(add);
    for(const[z,k,m]of[[38,1.3,'7'],[52,1.25,'7'],[64,1.2,'8'],[30,1.5,'7'],[45,1,'8'],[45,1.4,'8']]){await T.setParameters({tessedit_pageseg_mode:m,tessedit_char_whitelist:'0123456789'});add((await T.recognize(strip(g,w,h,l,z,k))).data.text.replace(/\D/g,''))}
    const o=Object.keys(n).sort((a,b)=>n[b]-n[a]);return o.length?{t:o[0],low:n[o[0]]<3,all:o}:t};
  // דוח השחלות: שלוש שורות ריבועים צמודות (פ/ס, מידות, מספר גוב)
  const form=R.length>1&&R.some((r,i)=>i&&r[0].y0-R[i-1][0].y1<H*.35);
  let RR=R,seq=R.flatMap((r,i)=>[...r].sort((a,b)=>i%2?a.x0-b.x0:b.x0-a.x0)),out=[];let q=0;
  if(!form)for(const b of seq){tick&&tick(++q,seq.length);const o={box:b,g:'',v:[null,null],low:[0,0]},cxm=(b.x0+b.x1)/2,mid=(b.y0+b.y1)/2;
    // מספר הגוב: מתחת לריבוע, לפני או אחרי המילים "גוב בזק"
    const L=bands(g,w,Math.max(0,Math.round(cxm-H*.95)),Math.min(w-1,Math.round(cxm+H*.95)),b.y1+3,Math.min(h-1,Math.round(b.y1+H*1.02)),H),G=[];for(const l of L){const t=await label(l,l===L[0]);if(t){t.y=(l.y0+l.y1)/2;G.push(t)}}o.G=G;
    let V=bands(g,w,b.x0+3,b.x1-3,Math.max(0,Math.round(b.y0-H*.12)),Math.min(h-1,Math.round(b.y1+H*.08)),H);
    // שתי מידות שנדבקו בגלל דחיסה: מפרידים בשורה הכי ריקה באמצע
    V=V.flatMap(v=>{if(v.y1-v.y0<H*.5)return[v];const c=(v.y0+v.y1)/2;let y0=0,m=1e9;for(let y=Math.round(c-H*.1);y<=c+H*.1;y++){let n=0;for(let x=v.x0;x<=v.x1;x++)if(g[y*w+x]<130)n++;if(n<m){m=n;y0=y}}return[{...v,y1:y0-1},{...v,y0:y0+1}]});
    const big=[...V].sort((p,q)=>(q.y1-q.y0)-(p.y1-p.y0))[0],word=!!big&&Math.abs((big.y0+big.y1)/2-mid)<H*.2&&V.every(v=>v===big||v.y1-v.y0<(big.y1-big.y0)*.65);   // "מעבר" במרכז הריבוע
    o.word=word;
    if(!word)for(const l of V.slice(0,2)){const t=await num(l,/^\d{1,5}$/),i=V.length>1?V.indexOf(l):(l.y0+l.y1)/2<mid?0:1;if(t){o.v[i]=+t.t;o.low[i]=t.low;(o.alt??=[])[i]=t.all.map(Number)}else o.low[i]=1}
    // הזוג לא נותן רזרבה של 20: קוראים שוב בכמה גדלים ובמתיחה, שמפרידה ספרות צמודות
    if(!word&&V.length>1&&(o.v[0]==null||o.v[1]==null||Math.abs(o.v[0]-o.v[1])!==20))for(let i=0;i<2;i++){const a=(o.alt??=[])[i]??=[];for(const[z,k,m]of[[38,1.35,'7'],[52,1.2,'8'],[30,1.5,'7'],[64,1.35,'8']]){await T.setParameters({tessedit_pageseg_mode:m,tessedit_char_whitelist:'0123456789'});const t=(await T.recognize(strip(g,w,h,V[i],z,k))).data.text.replace(/\D/g,'');if(/^\d{1,5}$/.test(t)&&!a.includes(+t))a.push(+t)}if(o.v[i]==null&&a.length){o.v[i]=a[0];o.low[i]=1}}
    // מתוך הקריאות השונות של אותו מספר, עדיפה זו שנותנת רזרבה של 20
    if(o.alt?.[0]&&o.alt[1]&&Math.abs(o.v[0]-o.v[1])!==20)for(const a of o.alt[0])if(Math.abs(o.v[0]-o.v[1])!==20)for(const c of o.alt[1])if(Math.abs(a-c)===20){o.low=[a!==o.v[0]?1:0,c!==o.v[1]?1:0];o.v=[a,c];break}
    // רזרבה של 20 בדיוק מאשרת את שני המספרים; הפרש לא סביר מסמן את שניהם לבדיקה
    if(o.v[0]!=null&&o.v[1]!=null){const z=Math.abs(o.v[0]-o.v[1]);if(z<5||z>45)o.low=[1,1]}
    if(o.v[0]===20&&o.v[1]==null&&!o.low[1]||o.v[1]===20&&o.v[0]==null&&!o.low[0])o.v=[null,null];
    // סידור הפוך: מספר הגוב בתוך הריבוע (או מעליו) והמידות מתחתיו
    if(!o.G.some(x=>x.t.length>4)){const X0=Math.max(0,Math.round(cxm-H*.95)),X1=Math.min(w-1,Math.round(cxm+H*.95)),cut=l=>{const c=[];let s0=-1,gp=0;for(let x=l.x0;x<=l.x1+1;x++){let on=0;if(x<=l.x1)for(let y=l.y0;y<=l.y1;y++)if(g[y*w+x]<130){on=1;break}if(on){if(s0<0)s0=x;gp=0}else if(s0>=0&&(++gp>H*.16||x>l.x1)){c.push([s0,x-gp]);s0=-1;gp=0}}return c.flatMap(([a,b2])=>bands(g,w,a,b2,l.y0,l.y1,H)).filter(z=>z.y1-z.y0>H*.17)};
      const Z=bands(g,w,X0,X1,Math.max(0,Math.round(b.y0-H*.2)),Math.min(h-1,Math.round(b.y1+H*1.02)),H).flatMap(cut),lab=[],val=[];for(const l of Z){if(l.x1-l.x0<H*.2)continue;const big=l.x1-l.x0>H*.72,t=await num(l,big?/^\d{5,7}$/:/^\d{1,4}$/);if(!t)continue;const y=(l.y0+l.y1)/2;if(big&&y<b.y1){t.y=y;lab.push(t)}else if(!big&&y>b.y1-H*.12)val.push([l,t])}
      if(lab.length===1&&val.length){const v=val.slice(0,2);o.G=lab;o.word=false;o.v=[null,null];o.low=[0,0];v.forEach(([,t],i)=>{o.v[i]=+t.t;o.low[i]=t.low?1:0});if(v.length<2)o.low[1]=1;else{const z=Math.abs(o.v[0]-o.v[1]);if(z<5||z>45)o.low=[1,1]}}}
    out.push(o)}
  // הסידור הרגיל לא נתן מספיק מידות: קוראים את כל הדף בלי להניח סידור
  let gen=false,ymin=null;if(form||out.filter(o=>o.G.some(x=>x.t.length>4)&&o.v.every(x=>x!=null)).length<Math.max(2,out.filter(o=>o.G.some(x=>x.t.length>4)).length*.5)){const a=await anyLayout(g,w,h,H,R,num,tick,out),full=out.filter(o=>o.G.some(x=>x.t.length>4)&&o.v.every(x=>x!=null)).length;DBG('gen',a.pairs,full);if(a.pairs>=full&&a.rows.flat().length>1){gen=true;ymin=a.min;RR=a.rows;const z=a.rows.flatMap((r,i)=>i%2?[...r].reverse():r);out.splice(0,out.length,...z);seq=z.map(o=>o.box)}}
  // כותרת ומספרים שנרשמו מחוץ לריבועים
  const page=async(x0,y0,x1,y1,psm,wl,f=1)=>{let c=canvas(x1-x0,y1-y0),z=c.getContext('2d'),I=z.createImageData(c.width,c.height);for(let j=0;j<c.height;j++)for(let i=0;i<c.width;i++){const v=g[(y0+j)*w+x0+i],k=(j*c.width+i)*4;I.data[k]=I.data[k+1]=I.data[k+2]=v>185?255:v;I.data[k+3]=255}z.putImageData(I,0,0);if(f!==1){const e=canvas(c.width*f,c.height*f),q=e.getContext('2d');q.imageSmoothingQuality='high';q.drawImage(c,0,0,e.width,e.height);c=e}
    await T.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:wl||''});const{data}=await T.recognize(c);return{text:data.text,words:data.words.map(k=>({t:k.text,c:k.confidence,x0:k.bbox.x0+x0,x1:k.bbox.x1+x0,y0:k.bbox.y0+y0,y1:k.bbox.y1+y0}))}};
  const top=Math.max(40,Math.round(gen?Math.min(R[0][0].y0-H*.1,ymin-H*.1):R[0][0].y0-H*.3)),hd=[await page(0,0,w,top,'11'),await page(0,0,w,top,'6'),await page(0,0,w,top,'11','0123456789./:-'),await page(0,0,w,top,'11','',.65),await page(0,0,w,top,'6','',.65)],ht=hd.map(x=>x.text).join('\n');
  const free=[];if(!gen){const zone=seq.map(b=>[b.x0-H*.5,b.y0-H*.2,b.x1+H*.5,b.y1+H*1.02]),y0=top,p=await page(0,y0,w,h,'11','0123456789'),N=p.words.map(k=>({...k,t:k.t.replace(/\D/g,'')})).filter(k=>k.t&&!zone.some(z=>(k.x0+k.x1)/2>z[0]&&(k.x0+k.x1)/2<z[2]&&(k.y0+k.y1)/2>z[1]&&(k.y0+k.y1)/2<z[3]));
    for(const k of N.filter(k=>/^\d{5,7}$/.test(k.t))){const m=(k.x0+k.x1)/2,kh=k.y1-k.y0,P=N.filter(z=>/^\d{1,5}$/.test(z.t)&&z!==k&&Math.abs((z.x0+z.x1)/2-m)<H&&z.y0<k.y0&&z.y0>k.y0-kh*6).sort((a,b)=>b.y0-a.y0).slice(0,2);if(P.length===2)free.push({box:{x0:Math.min(k.x0,...P.map(z=>z.x0)),x1:Math.max(k.x1,...P.map(z=>z.x1)),y0:Math.min(...P.map(z=>z.y0)),y1:k.y1},free:1,G:[{t:k.t}],v:P.map(z=>+z.t),low:[1,1]})}}
  // איזה כבל: לפי הכותרת ולפי מספרי הגובים
  const hc={};(ht.match(/\b\d{4,6}\b/g)||[]).forEach(x=>hc[x]=(hc[x]||0)+1);const hn=Object.keys(hc).sort((a,b)=>hc[b]-hc[a]),score=c=>out.reduce((a,o)=>a+(o.G.some(x=>c.g.includes(x.t)||x.all?.some(t=>c.g.includes(t)))?1:0),0)+(String(c.n).split('-').some(x=>hn.includes(x))?2.5:0);
  const best=cables.map(c=>({c,s:score(c)})).sort((a,b)=>b.s-a.s)[0],cab=best&&best.s>=2?best.c:null;
  const pick=(o,has)=>{for(const x of o.G){const a=[x.t,...(x.all||[])].find(has);if(a){x.t=a;return x}}return null},all=new Set([...cables.flatMap(c=>c.g),...known.g]),used=new Set;
  [...out,...free].forEach(o=>{const e=pick(o,t=>!!cab?.g.includes(t))||pick(o,t=>all.has(t));if(e){o.g=e.t;o.sure=1;used.add(o.g)}});
  [...out,...free].forEach(o=>{if(o.g||!o.G.length)return;const c=(cab?.g||(cables.length?[]:known.g)).filter(x=>!used.has(x)).map(x=>({x,d:Math.min(...o.G.flatMap(t=>[t.t,...(t.all||[])].map(q=>ed(q,x))))})).sort((a,b)=>a.d-b.d);if(c[0]&&c[0].d<=(cab?2:1)&&(!c[1]||c[1].d>c[0].d)&&!o.free){o.g=c[0].x;o.near=1;used.add(o.g)}else{o.g=[...o.G].sort((a,b)=>(b.t.length===6)-(a.t.length===6))[0].t;o.lowG=1}});
  // השרשרת יכולה להתחיל מימין או משמאל: בוחרים את הכיוון שבו המידות עולות או יורדות ברצף
  const jumps=A=>{const v=A.map(o=>o.v.find(x=>x!=null)).filter(x=>x!=null);let a=0,b=0;for(let i=1;i<v.length;i++)v[i]>v[i-1]?a++:b++;return Math.min(a,b)};
  // 1.1.27 ניסיון: קודם המסלול לפי הקווים שבין הריבועים. רק כשכמעט אין קווים חוזרים לסדר לפי שורות
  let ch=null,CE=null,CB=null;const CH=window.Chain?.on&&!form;if(CH){CB=R.flat();const at=b=>{const i=out.findIndex(o=>o.box===b);return i<0?1e6+CB.indexOf(b):i};CB.sort((a,b)=>at(a)-at(b));CE=Chain.image(D,w,h,CB,H);ch=Chain.order(CB,CE);if(!ch){CE=Chain.image(D,w,h,CB,H,true);ch=Chain.order(CB,CE)}DBG('chain',CE.length,ch&&[...ch.gap]);
    if(ch){const o2=[];let gap=false;ch.ord.forEach((i,k)=>{gap=gap||ch.gap.has(k);out.filter(o=>o.box===CB[i]).forEach(o=>{o.gap=gap&&o2.length>0;gap=false;o2.push(o)})});out.forEach((o,i)=>{if(o2.includes(o))return;o.gap=true;const k=i?o2.indexOf(out[i-1]):-1;o2.splice(k+1,0,o)});out.splice(0,out.length,...o2)}}
  if(!ch){let k=0;const alt=RR.flatMap((r,i)=>{const z=out.slice(k,k+=r.length);return z.reverse()});const pl=A=>{const v=A.map(o=>cab?cab.g.indexOf(o.g):-1).filter(i=>i>=0);let a=0,b=0;for(let i=1;i<v.length;i++)v[i]>v[i-1]?a++:b++;return Math.min(a,b)};if(RR.length>1&&jumps(alt)+pl(alt)<jumps(out)+pl(out))out.splice(0,out.length,...alt)}
  // מרחקים שבתכנון: המספר שמעל הקו בין שני ריבועים, או לצד הקו כשעוברים שורה
  const dist={};if(known.d)for(let i=1;i<out.length;i++){const a=out[i-1],b=out[i];if(!a.g||!b.g||gen&&(form||!a.hasBox||!b.hasBox))continue;const A=a.box,B=b.box,same=Math.abs(A.y0-B.y0)<H*.5,m=(A.y0+A.y1)/2;tick&&tick(seq.length,seq.length);
    const ce=ch&&CE.find(e=>!e[2]&&(CB[e[0]]===A&&CB[e[1]]===B||CB[e[0]]===B&&CB[e[1]]===A)),far=ch&&(same?R.flat().some(c=>c!==A&&c!==B&&Math.abs(c.y0-A.y0)<H*.5&&c.x0>Math.min(A.x0,B.x0)&&c.x0<Math.max(A.x0,B.x0)):Math.abs(A.x0-B.x0)>H*.5);
    // קו שעוקף ריבועים אחרים: המרחק כתוב מעל הקטע הארוך שלו או לידו
    const byLine=async()=>{const{hr,vr}=ce[3],Z=(hr.n>=vr.n?[[hr.x0,hr.x1,hr.y-H*.45,hr.y-H*.05],[hr.x0,hr.x1,hr.y+H*.05,hr.y+H*.45]]:[[vr.x-H*.6,vr.x-H*.05,vr.y0,vr.y1],[vr.x+H*.05,vr.x+H*.6,vr.y0,vr.y1]]);fz:for(const q of Z)for(const l of bands(g,w,Math.max(0,Math.round(q[0])),Math.min(w-1,Math.round(q[1])),Math.max(0,Math.round(q[2])),Math.min(h-1,Math.round(q[3])),H).filter(l=>l.y1-l.y0<H*.4&&l.x1-l.x0<H)){const t=await num(l,/^\d{1,4}$/);if(t&&!t.low&&+t.t>0){dist[a.g+'>'+b.g]=+t.t;break fz}}};if(far){if(ce)await byLine();continue}
    const z=same?[Math.min(A.x1,B.x1)+4,Math.max(A.x0,B.x0)-4,m-H*.5,m-H*.05]:[A.x0-H*.55,A.x0+H*.12,Math.min(A.y1,B.y1)+H*.1,Math.max(A.y0,B.y0)-H*.05];if(gen&&same&&R.flat().some(c=>c!==A&&c!==B&&Math.abs(c.y0-A.y0)<H*.5&&c.x0>Math.min(A.x0,B.x0)&&c.x0<Math.max(A.x0,B.x0)))continue;if(z[1]-z[0]<H*.2||z[3]-z[2]<H*.15)continue;
    const L=bands(g,w,Math.max(0,Math.round(z[0])),Math.min(w-1,Math.round(z[1])),Math.max(0,Math.round(z[2])),Math.min(h-1,Math.round(z[3])),H).filter(l=>l.y1-l.y0<H*.4);for(const l of L){const t=await num(l,/^\d{1,4}$/);if(t&&!t.low&&+t.t>0){dist[a.g+'>'+b.g]=+t.t;break}}if(ce&&!same&&dist[a.g+'>'+b.g]==null)await byLine()}
  // המילים "גוב בזק" נקראות לפעמים כמספר כמו 11114: ריבוע ריק בלי מספר גוב אמיתי יורד
  out.forEach(o=>{if(o.lowG&&o.v.every(x=>x==null)&&(o.g.length<5||o.g.split('1').length-1>=o.g.length/2||/1[014]4$/.test(o.g))){o.g='';o.low=[0,0]}});
  const keep=o=>o.g||o.v.some(x=>x!=null)||o.low.some(Boolean);if(ch)out.forEach((o,i)=>{if(o.gap&&!keep(o)&&out[i+1])out[i+1].gap=true});let rows=out.filter(keep);if(rows[0])rows[0].gap=false;
  // גובים שנרשמו מחוץ לריבועים נכנסים לפי המידות שלהם
  const mn=o=>Math.min(...o.v.filter(x=>x!=null)),me=rows.filter(o=>o.v[0]!=null&&o.v[1]!=null),up=me.length<2||mn(me[me.length-1])>=mn(me[0]);
  for(const f of free){const old=rows.find(o=>o.g===f.g);if(old){if(old.v.every(x=>x==null)){old.v=f.v;old.low=[1,1]}continue}const k=rows.findIndex(o=>o.v.some(x=>x!=null)&&(up?mn(o)>mn(f):mn(o)<mn(f)));
    let i=k<0?rows.length:k;while(i>0&&rows[i-1].v.every(x=>x==null)&&k>=0)i--;rows.splice(i,0,f)}
  rows.forEach(o=>{if(o.v[0]!=null&&o.v[1]!=null)o.v.sort((a,b)=>up?a-b:b-a);const k=gen?{x0:o.crop.x0,x1:o.crop.x1,y0:o.hasBox?Math.min(o.box.y0,o.crop.y0):o.crop.y0,y1:o.hasBox?Math.max(o.box.y1+(o.g?0:H*.5),o.crop.y1):o.crop.y1}:null,b=k||o.box,m=H*.12,y=Math.max(0,b.y0-m),x=Math.max(0,(b.x0+b.x1)/2-H*.95),cw=Math.min(w-x,H*1.9),ch=Math.min(h-y,b.y1-b.y0+m+(o.free||gen?m:H*1.0)),c=canvas(cw*.8,ch*.8);c.getContext('2d').drawImage(cv,x,y,cw,ch,0,0,c.width,c.height);o.img=c.toDataURL('image/jpeg',.85)});
  const V=rows.flatMap(o=>o.v).filter(x=>x!=null),act=V.length>1?Math.max(...V)-Math.min(...V):0,tot=(ht.match(/\d{2,5}/g)||[]).map(Number).filter((x,i,a)=>act&&Math.abs(x-act)<=1&&(x===act||a.filter(y=>y===x).length>1)).sort((a,b)=>Math.abs(a-act)-Math.abs(b-act))[0];
  const dc={};(ht.match(/\b[A-Z]{2}[- ]?\d{4,5}\b/g)||[]).forEach(x=>{x=x.replace(/[- ]/,'');dc[x]=(dc[x]||0)+1});const drum=Object.keys(dc).filter(x=>dc[x]>1||x[0]==='H').sort((a,b)=>dc[b]-dc[a])[0]||'';let date='';const tc={};for(const m of ht.matchAll(/(?<![\d.])(\d{1,2})\s?[-./:]\s?(\d{1,2})\s?[-./:]\s?(20\d\d|\d\d)\b/g)){const y=m[3].length===2?2000+ +m[3]:+m[3],t=new Date(y,m[2]-1,+m[1]);if(+m[2]<=12&&t.getDate()===+m[1]&&y>2020&&t<=Date.now()+864e5){const k=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;tc[k]=(tc[k]||0)+1}}date=Object.keys(tc).sort((a,b)=>tc[b]-tc[a])[0]||''
  const sz=[...new Set(ht.match(/\b(12|24|48|72|96|144|288)\b/g)||[])];
  const gs=hn.find(x=>x.length===5&&!rows.some(o=>o.g===x))||'',other=gs?[1,2,-1,-2].map(k=>String(+gs+k)).filter(x=>new RegExp('(^|\\D)'+x).test(ht)):[];
  return{...(CH?{route:ch?rows.some(o=>o.gap)?'part':'line':'none'}:window.Chain?.on?{route:'none'}:{}),other,dist,guess:hn.find(x=>x.length===5&&!rows.some(o=>o.g===x))||'',size:sz.length===1?sz[0]:'',cable:cab?.n||null,heads:hn,drum,date,total:tot||null,rows:rows.map(({g,v,low,lowG,near,free,img,word,gap})=>({gap:!!gap,word:!!word,g,v,low:low.map(Boolean),lowG:!!lowG,near:!!near,noNum:!g,free:!!free,img}))}}
return{read}})();
