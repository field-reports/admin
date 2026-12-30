// מדידות OTDR על ציר: קריאת קובצי SOR, כיול מול הקלוז'רים שבמפה, וסיכום תקלות. חישוב בלבד, בלי מסך.
(function(root){
const med=a=>{const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length?b.length%2?b[m]:(b[m-1]+b[m])/2:0};
// SOR (Telcordia SR-4731), גרסאות 1 ו-2. אירוע: [מרחק במטרים, ניחות, מחזיר אור, סוף סיב]
function parse(buf,name){
 const v=new DataView(buf),u=new Uint8Array(buf);let p=0;
 const g={H:()=>(p+=2,v.getUint16(p-2,true)),h:()=>(p+=2,v.getInt16(p-2,true)),i:()=>(p+=4,v.getInt32(p-4,true)),I:()=>(p+=4,v.getUint32(p-4,true)),s:()=>{let r='';while(p<u.length&&u[p])r+=String.fromCharCode(u[p++]);p++;return r}};
 const v2=u[0]==77&&u[1]==97&&u[2]==112&&!u[3];if(v2)g.s();g.H();const sz=g.i(),n=g.H(),B={};let o=sz;
 if(n<2||n>60)throw Error('not SOR');for(let k=1;k<n;k++){const a=g.s();g.H();const z=g.i();B[a]=o;o+=z}
 const at=k=>{if(B[k]==null)throw Error('missing '+k);p=B[k];if(v2)g.s()};
 at('GenParams');p+=2;g.s();const fid=g.s();if(v2)g.H();const wl=g.H();
 at('FxdParams');g.I();p+=2;g.H();g.i();if(v2)g.i();const k=g.H();p+=2*k+4*k+4*k;const ior=g.i()/1e5;if(!(ior>1.3&&ior<1.7))throw Error('ior');const q=t=>t*1e-4*.299792458/ior*1000;
 at('KeyEvents');const m=g.H(),e=[],sl=[];for(let j=0;j<m;j++){g.H();const t=g.i();sl.push(g.h()/1000);const l=g.h();g.i();const c=String.fromCharCode(...u.slice(p,p+6));p+=8+(v2?20:0);g.s();e.push([+q(t).toFixed(1),l/1000,c[0]!='0'?1:0,c[1]=='E'?1:0])}
 if(e.length<2)throw Error('no events');let tot=g.i()/1000,est=0;const bf=sl[sl.length-1]!==0?1:0;
 // יש מכשירים שלא רושמים סה"כ: מחשבים אותו מהניחות לק"מ ומהאירועים
 if(!tot){est=1;for(let j=0;j<e.length-1;j++)tot+=(e[j+1][0]-e[j][0])/1000*sl[j+bf]+(j?e[j][1]:0)}
 const nm=name.replace(/^.*[\\/]/,''),ns=nm.replace(/\.sor$/i,'').replace(/(1310|1490|1550|1625|1650) *(nm)?/i,' ').replace(/\d+ *ns/i,' ').match(/\d+/g)||[],nn=ns.map(Number).filter(x=>x!=wl);
 return{n:nn.length?nn[nn.length-1]:parseInt(fid)||0,wl,tot:+tot.toFixed(3),s0:sl[bf],...(est?{est}:{}),e}}
const endOf=f=>(f.e.find(e=>e[3])||f.e[f.e.length-1])[0];
// קבוצות של ערכים קרובים: [{d:אמצע, i:[אינדקסים]}]
function groups(V,gap){const S=V.map((d,i)=>({d,i})).sort((a,b)=>a.d-b.d),o=[];S.forEach(x=>{const l=o[o.length-1];if(l&&x.d-l.z<=gap){l.z=x.d;l.m.push(x)}else o.push({z:x.d,m:[x]})});return o.map(g=>({d:med(g.m.map(x=>x.d)),m:g.m.map(x=>x.i)}))}
// הקלוז'רים שעל המסלול והמרחק של כל אחד לאורך הכבל, מהגוב שמודדים ממנו
function stops(legs,pos,isJ,over){const o=[];let s=0;legs.forEach((l,z)=>{const p=pos(l.c),n=l.c.g.length-1,last=z===legs.length-1,to=last&&!over?l.to:(l.dir>0?p.L:0);
  for(let i=l.from+l.dir;i>=0&&i<=n;i+=l.dir){const e=i===(l.dir>0?n:0),x=e?(l.dir>0?p.L:0):(p.at[i][0]+p.at[i][1])/2,d=s+Math.abs(x-l.x0);if((e||isJ(l.c.g[i]))&&(!last||over||Math.abs(x-l.x0)<=Math.abs(to-l.x0)*1.08+60))o.push({g:l.c.g[i],d})}s+=Math.abs(to-l.x0)});
  return o.filter((x,i)=>!o.slice(0,i).some(y=>y.g===x.g&&Math.abs(y.d-x.d)<60))}
// כיול: סיב ארוך מהכבל. מחפשים יחס אחד שמצמיד הכי הרבה היתוכים לקלוז'רים, ואז מיישרים בין נקודה לנקודה
function calib(O,D){let b={n:0,s:1,q:0,r:1e9};for(let s=.98;s<=1.0801;s+=.0005){let n=0,r=0,q=0;D.forEach(x=>{const t=Math.max(18,x.d*.006),h=O.reduce((a,o)=>Math.abs(o.d-x.d*s)<Math.abs((a?.d??1e9)-x.d*s)?o:a,null);if(h&&Math.abs(h.d-x.d*s)<=t){n++;q+=h.m.length;r+=Math.abs(h.d-x.d*s)/t}});if(n>b.n||n===b.n&&(q>b.q||q===b.q&&r<b.r))b={n,s,q,r}}
  if(b.n<2)return{ok:false,s:1,K:[],conv:d=>d};
  const K=[];D.forEach(x=>{const t=Math.max(18,x.d*.006),h=O.filter(o=>Math.abs(o.d-x.d*b.s)<=t).sort((p,q)=>Math.abs(p.d-x.d*b.s)-Math.abs(q.d-x.d*b.s))[0];if(h&&!K.some(k=>k.o===h.d))K.push({o:h.d,d:x.d,g:x.g})});K.sort((p,q)=>p.o-q.o);
  const Z=[{o:0,d:0}];K.forEach(k=>{const l=Z[Z.length-1];if(k.d>l.d&&k.o>l.o)Z.push(k)});
  return{ok:K.length>1,s:Z.length>1?Z[Z.length-1].o/Z[Z.length-1].d:1,K,conv:o=>{for(let i=1;i<Z.length;i++)if(o<=Z[i].o)return Z[i-1].d+(o-Z[i-1].o)*(Z[i].d-Z[i-1].d)/(Z[i].o-Z[i-1].o);const l=Z[Z.length-1];return l.d+(o-l.o)/b.s}}}
/* F: סיבים; D: קלוז'רים על המסלול; lim: ניחות מותר להיתוך. מחזיר: כיול, ניחות לכל קלוז'ר, עצירות, וניחותים שלא בקלוז'ר */
function analyze(F,D,o={}){const off=o.off||0,lim=o.lim||.2,E=[];F.forEach((f,i)=>{const end=endOf(f)-off;f.e.forEach(e=>{const d=e[0]-off;if(d>15)E.push({i,d,l:e[1],r:e[2],z:e[3]||d>=end-.05})})});
  const G=groups(E.map(e=>e.d),22),big=G.filter(g=>new Set(g.m.map(k=>E[k].i)).size>=Math.max(2,Math.ceil(new Set(F.map(f=>f.n)).size*.15))||F.length<4),C=calib(big,D),near=d=>{const x=C.conv(d),t=Math.max(25,x*.006);return D.filter(s=>Math.abs(s.d-x)<=t).sort((a,b)=>Math.abs(a.d-x)-Math.abs(b.d-x))[0]};
  const J={},mid=[],ends=F.map(f=>endOf(f)-off),top=Math.max(...ends),full=med(ends.filter(d=>d>top*.97)),name=k=>F[E[k].i].n;
  G.forEach(g=>{const s=near(g.d),K=g.m.filter(k=>!E[k].z);if(s){const a=J[s.g]=J[s.g]||{g:s.g,v:[]};K.forEach(k=>a.v.push({n:name(k),wl:F[E[k].i].wl,l:E[k].l}))}else{const bad=K.filter(k=>E[k].l>=lim);if(bad.length){const n=[...new Set(bad.map(name))].sort((a,b)=>a-b),w=w=>med(bad.filter(k=>F[E[k].i].wl===w).map(k=>E[k].l)),a=w(1310),b=w(1550)||w(1625);
      mid.push({d:g.d,x:C.conv(g.d),n,l:Math.max(...bad.map(k=>E[k].l)),bend:!!b&&F.some(f=>f.wl===1310)&&b>Math.max(a*1.6,a+.1)})}}});
  Object.values(J).forEach(j=>{j.med=med(j.v.map(x=>x.l));j.bad=j.v.filter(x=>x.l>lim).sort((a,b)=>b.l-a.l);j.c=new Set(j.v.map(x=>x.n)).size});
  const st=groups(ends,40).filter(g=>g.d<full-60).map(g=>{const n=[...new Set(g.m.map(i=>F[i].n))].sort((a,b)=>a-b),s=near(g.d);return{d:g.d,x:C.conv(g.d),n,g:s?.g||'',pass:s?(J[s.g]?.c||0):0}});
  return{cal:C,J,mid,stops:st,full,fullX:C.conv(full),fullG:near(full)?.g||'',n:new Set(F.map(f=>f.n)).size,wl:[...new Set(F.map(f=>f.wl))].sort()}}
root.Otdr={parse,analyze,stops,endOf};
})(typeof window==='undefined'?globalThis:window);
