{
const $=i=>document.getElementById(i),fmt=n=>Math.round(n).toLocaleString('en'),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ST={plan:['ממתין','#1f7fd1','#dcecfa','#0d4f8a'],part:['חלקי','#e07b00','#ffe9cf','#7a3f00'],wait:['הושחל','#2fa552','#dcf4e2','#11622b'],ok:['אושר','#066b33','#066b33','#fff']};
const CL={ok:['מוכן לביצוע','#e0182d','#ffe1e4','#9b0f1f'],mid:['חסר כבל','#f2b705','#fff3c4','#6b5000'],no:['טרם הושחל','#8a9aa0','#e9eef0','#445960'],fin:['בוצע','#4b2fd6','#4b2fd6','#fff']};
const tag=x=>`<span class="t" style="background:${x[2]};color:${x[3]}">${x[0]}</span>`,num=n=>Math.round(n).toLocaleString('en');
let db=null,assets=null,sample=null,ready=false,projs={},reps={},cur='',P=null,AUTO=[],open=null,openJ=null,flt='',fltJ='',tab='cab',gOn=true,un=[],seen={};
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const say=t=>$('msg').textContent=t;
/* ---------- data ---------- */
const rid=n=>cur+'_'+n,rep=n=>reps[rid(n)]||{};
const timers={},busy={};
async function flush(id){if(busy[id]){busy[id]=2;return}busy[id]=1;try{await db.doc('reports/'+id).set(reps[id])}catch(e){say('השמירה נכשלה. בדוק חיבור ונסה שוב.')}const again=busy[id]===2;busy[id]=0;if(again)flush(id)}
function put(n,ch){const id=rid(n);reps[id]={...reps[id],...ch,p:cur,n};if(db){clearTimeout(timers[id]);timers[id]=setTimeout(()=>{delete timers[id];flush(id)},500)}else ls.set('hs-reps',JSON.stringify(reps));paint()}
const list=()=>Object.entries(projs).map(([k,v])=>({...v,id:k})).sort((a,b)=>(b.created||0)-(a.created||0));
const meta=()=>projs[cur]||{name:''};
// תקציר קטן בשורת הציר (מספרי כבלים, אורכים, קלוז'רים) – כדי להציג התקדמות של כל הצירים בלי לטעון את המפות
const liteOf=P=>({c:P.cables.map(c=>[c.n,c.route,c.g.length-1,c.total]),j:jointsOf(P).map(j=>[j.g,j.n])});
async function saveProj(id,name,data,extra={}){seen[id]=data;const m={...projs[id],name,created:projs[id]?.created||Date.now(),lite:liteOf(data),...extra};
  if(assets){const u=await assets.upload(new Blob([JSON.stringify(data)],{type:'application/json'}));const old=m.asset;m.asset=u.id;projs[id]=m;await db.doc('projects/'+id).set(m);if(old)assets.delete(old).catch(()=>{})}
  else projs[id]=m;return!!assets}
async function load(id){document.body.classList.remove('ov');if(!projs[id])id=list()[0]?.id||'';cur=id;if(!id){P=null;document.body.classList.add('empty');$('add').hidden=false;$('ttl').textContent='מפת השחלות';$('pick').hidden=true;return}document.body.classList.remove('empty');ls.set('hs-cur',cur);const m=meta(),key=m.asset||cur;
  if(!seen[cur]||seen[cur].k&&seen[cur].k!==key){const r=await Infra.files.get(m.asset);const j=await r.json();j.k=key;seen[cur]=j}
  P=seen[cur];open=null;openJ=null;flt='';fltJ='';$('q').value='';document.body.classList.remove('empty');build();map.invalidateSize();fit();if((projs[cur].lite?.c?.[0]||[]).length<4)setP({lite:liteOf(P)})}
/* ---------- status ---------- */
const cab=n=>P.cables.find(c=>c.n===n);
const stat=c=>{const r=rep(c.n),m=r.m||{},has=i=>m[i]&&(m[i][0]!=null||m[i][1]!=null),e=has(0)&&has(c.g.length-1);if(r.ok&&(e||r.done))return'ok';if(e||r.done)return'wait';return Object.keys(m).some(has)||r.file?'part':'plan'};
const did=c=>['wait','ok'].includes(stat(c));
const actual=c=>{const v=Object.values(rep(c.n).m||{}).flat().filter(x=>x!=null);return v.length>1?Math.max(...v)-Math.min(...v):0};
// מרחק בפועל בין גובים: מהיציאה של הגוב הקודם שנמדד עד הכניסה לגוב הזה (בלי הרזרבות)
const gaps=c=>{const m=rep(c.n).m||{},ok=i=>m[i]?.[0]!=null&&m[i]?.[1]!=null,k=c.g.map((_,i)=>i).filter(ok),o={};if(k.length<2)return o;const up=m[k[k.length-1]][0]>=m[k[0]][0];
  k.slice(1).forEach((i,z)=>{const p=k[z],a=up?Math.min(...m[i])-Math.max(...m[p]):Math.min(...m[p])-Math.max(...m[i]);o[i]={p,act:a,plan:c.d.slice(p,i).reduce((x,y)=>x+(y||0),0)}});return o};
const settled=(c,i)=>{const m=rep(c.n).m||{},a=m[i],b=m[i+1];if(!a||!b||a.includes(null)||b.includes(null))return false;const g=Math.min(Math.abs(b[0]-a[1]),Math.abs(b[1]-a[0]));return Math.abs(g-c.d[i])<=25};
const odd=c=>c.d.map((d,i)=>c.len[i]!=null&&d!=null&&!c.guess.includes(i)&&!c.guess.includes(i+1)&&Math.abs(c.len[i]-d)>40&&!settled(c,i)?i:-1).filter(i=>i>=0);
// readings that do not add up: distance between neighbours against the plan, and odd spare lengths
const checks=c=>{const m=rep(c.n).m||{},k=Object.keys(m).map(Number).filter(i=>m[i]?.[0]!=null&&m[i]?.[1]!=null).sort((a,b)=>a-b),o={};if(k.length<2)return o;
  const up=m[k[k.length-1]][0]>=m[k[0]][0]?1:-1;k.forEach((i,z)=>{const L=Math.abs(m[i][1]-m[i][0]);if(L>45)o[i]=`רזרבה ${L} מ׳?`;if(!z)return;const p=k[z-1],act=up>0?Math.min(...m[i])-Math.max(...m[p]):Math.min(...m[p])-Math.max(...m[i]),plan=c.d.slice(p,i).reduce((a,b)=>a+(b||0),0),t=Math.max(30,plan*.25);
    if(act<0||Math.abs(act-plan)>t)o[i]=(o[i]?o[i]+' ':'')+`יצא ${act} מ׳, בתכנון ${plan}`});return o};
const joints=()=>jointsOf(P),jointsOf=P=>{const J=new Map;P.cables.forEach(c=>[0,c.g.length-1].forEach(i=>{if(!c.p[i])return;const g=c.g[i];if(!J.has(g))J.set(g,{g,p:c.p[i],n:[]});J.get(g).n.push(c.n)}));return[...J.values()].filter(j=>j.n.length>1||P.encl?.includes(j.g))};
const auto=(g,id=cur)=>{const m=projs[id]||{},x=reps[id+'_j'+g]||{};return AUTO.find(a=>a.g===g&&a.id!==x.skip&&(!m.company||a.company===m.company)&&(!m.from||a.date>=m.from))};
const fin=g=>!!reps[cur+'_j'+g]?.fin||!!auto(g),jst=j=>{const k=j.n.filter(n=>did(cab(n))).length;return fin(j.g)?'fin':k===j.n.length?'ok':k?'mid':'no'};const jr=g=>{const x=reps[cur+'_j'+g]||{},a=x.fin?null:auto(g);return a?{...x,date:a.date,team:a.team,rep:a}:x};
// מה בוצע בקלוז'ר: סוגי עבודה, גודל, היתוכים והסתעפויות. מה שלא מולא ידנית נלקח מדיווח הטכנאי
const WK=["התקנת קלוז'ר",'היתוכים','הסתעפות','פתיחה סגירה','תיקון'],SZ=['קטן','בינוני','גדול'];
const wkOf=g=>{const x=jr(g),k=x.rep?.kind||'',a=x.wk||(k?[/פתיחה סגירה/.test(k)?'פתיחה סגירה':"התקנת קלוז'ר",...(+x.rep?.fus?['היתוכים']:[])]:[]);return{wk:a,size:x.size??(SZ.find(z=>k.includes(z))||''),fus:x.fus??(x.rep?.fus||''),br:x.br||[]}};
const isBr=g=>{const w=wkOf(g);return w.wk.includes('הסתעפות')||w.br.some(b=>b.to||b.fib)};
const sumW=g=>{const w=wkOf(g),o=[];w.wk.forEach(k=>{if(k==='היתוכים'){o.push(w.fus?w.fus+' היתוכים':'היתוכים')}else if(k==="התקנת קלוז'ר")o.push("קלוז'ר"+(w.size?' '+w.size:' הותקן'));else if(k!=='הסתעפות')o.push(k)});if(w.size&&!w.wk.includes("התקנת קלוז'ר"))o.unshift("קלוז'ר "+w.size);if(w.fus&&!w.wk.includes('היתוכים'))o.push(w.fus+' היתוכים');
  if(isBr(g)){const b=w.br.filter(b=>b.to||b.fib);o.push(b.length?b.map(b=>'הסתעפות'+(b.to?(/^\d{5,7}$/.test(b.to)?' לגוב ':' ל')+b.to:'')+(b.fib?` (${b.fib} סיבים)`:'')).join(', '):'הסתעפות')}return o.join(' · ')};
const brPos=(j,to)=>{const c=P.mh?.[to]||[];return c.length?c.reduce((a,b)=>Math.hypot(a[0]-j.p[0],a[1]-j.p[1])<Math.hypot(b[0]-j.p[0],b[1]-j.p[1])?a:b):null};
/* ---------- map ---------- */
const ll=p=>[p[1],p[0]];
const map=L.map('map',{crs:L.CRS.Simple,preferCanvas:true,zoomSnap:.25,minZoom:-7,maxZoom:3,attributionControl:false});map.setView([0,0],-4);
map.createPane('bg').style.zIndex=300;map.createPane('top').style.zIndex=450;
const rb=L.canvas({pane:'bg',padding:.2}),rt=L.canvas({pane:'top',padding:.3,tolerance:10});L.control.scale({imperial:false}).addTo(map);
let BR=L.layerGroup().addTo(map),G=null,lines={},cas={},mk=[],bgs=[],gov=null,box=null;
// מיקום מדויק של גוב קצה: הודבק ידנית, או הגיע מדיווח של טכנאי. שני גובים עם מיקום מכיילים לבד את כל הציר
const locOf=g=>{const x=jr(g);return x.loc?{ll:x.loc,by:'m'}:x.rep?.gps?{ll:x.rep.gps,by:'r'}:null};
const parseLL=t=>{try{t=decodeURIComponent(t)}catch{}const m=t.match(/(-?\d{1,2}\.\d{3,})[^\d-]+(-?\d{1,3}\.\d{3,})/);return m&&+m[1]>29&&+m[1]<34&&+m[2]>34&&+m[2]<36?[+m[1],+m[2]]:null};
const flat=(a,b)=>Math.hypot((b.lon-a.lon)*Math.cos(a.lat*Math.PI/180)*111320,(b.lat-a.lat)*110870);
function calib(){if(projs[cur]?.geo)return projs[cur].geo;const A=joints().map(j=>{const l=locOf(j.g);return l&&{p:j.p,lat:l.ll[0],lon:l.ll[1],by:l.by}}).filter(Boolean),best=S=>{let b=null;S.forEach((a,i)=>S.slice(i+1).forEach(c=>{const v=Math.hypot(c.p[0]-a.p[0],c.p[1]-a.p[1]);if(v>800&&(!b||v>b.v)&&Math.abs(flat(a,c)/v-1)<.03)b={a,b:c,v}}));return b};return best(A.filter(a=>a.by==='m'))||best(A)}
function geo(p){const g=calib();if(!g||!p)return null;const[a,b]=[g.a,g.b],K=Math.cos(a.lat*Math.PI/180)*111320,Y=110870,w=[(b.lon-a.lon)*K,(b.lat-a.lat)*Y],v=[b.p[0]-a.p[0],b.p[1]-a.p[1]],q=v[0]**2+v[1]**2,k=[(w[0]*v[0]+w[1]*v[1])/q,(w[1]*v[0]-w[0]*v[1])/q],d=[p[0]-a.p[0],p[1]-a.p[1]];
  return[a.lat+(k[1]*d[0]+k[0]*d[1])/Y,a.lon+(k[0]*d[0]-k[1]*d[1])/K]}
const waze=(p,g0)=>{const g=g0||geo(p);return g?`<a class="b" target="_blank" rel="noopener" href="https://waze.com/ul?ll=${(+g[0]).toFixed(6)},${(+g[1]).toFixed(6)}&navigate=yes">Waze</a>`:''};
const locLine=j=>{const l=locOf(j.g),e=l?null:geo(j.p),g=l?.ll||e;return`<span class="lo">${g?`${waze(j.p,g)}<button class="b" data-j="cpl" data-g="${esc(j.g)}" data-l="${(+g[0]).toFixed(6)}, ${(+g[1]).toFixed(6)}">העתק מיקום</button><span class="s">${l?(l.by==='r'?'מיקום מדיווח הטכנאי':'מיקום מדויק'):'מיקום משוער'}</span>`:`<button class="b" data-j="loc" data-g="${esc(j.g)}">הוסף מיקום</button>`}</span>`};
function build(){
  G&&G.remove();Object.values(lines).forEach(l=>l.tip&&l.tip.remove());G=L.layerGroup().addTo(map);lines={};cas={};bgs.forEach(b=>b.remove());gov&&gov.remove();
  const g=[[],[],[]];P.bg.forEach(b=>{const o=[];for(let i=1;i<b.length;i+=2)o.push([b[i+1],b[i]]);g[b[0]].push(o)});
  bgs=[{color:'#aebcc0',weight:1},{color:'#8fa0a6',weight:1.4},{color:'#d3ccbb',weight:1}].map((o,i)=>L.polyline(g[i],{renderer:rb,interactive:false,...o}));
  const M={};
  P.cables.forEach(c=>{const seg=c.path.filter(Boolean).map(s=>s.map(ll));cas[c.n]=L.polyline(seg,{renderer:rt,weight:11,color:'#fff',interactive:false}).addTo(G)});
  P.cables.forEach(c=>{const seg=c.path.filter(Boolean).map(s=>s.map(ll)),mid=seg[seg.length>>1];lines[c.n]=L.polyline(seg,{renderer:rt,weight:6}).addTo(G).on('click',()=>show(c.n,true));
    if(mid)lines[c.n].tip=L.tooltip({permanent:true,direction:'center',className:'k',offset:[0,0]}).setLatLng(mid[mid.length>>1]).setContent(String(c.n));c.g.forEach((x,i)=>{if(c.p[i])M[x+'|'+c.p[i]]=[x,c.p[i]]})});
  gov=L.layerGroup(Object.values(M).map(([x,p])=>L.circleMarker(ll(p),{renderer:rt,radius:4,color:'#0a5f9e',weight:2,fillColor:'#fff',fillOpacity:1}).on('click',e=>{L.DomEvent.stop(e);L.popup().setLatLng(ll(p)).setContent(`<b>גוב ${esc(x)}</b><br>${waze(p)}`).openOn(map)}).bindTooltip(esc(x),{permanent:true,direction:'top',offset:[0,-4],className:'g'})));
  mk=joints().map(j=>{const m=L.circleMarker(ll(j.p),{renderer:rt,radius:9,color:'#fff',weight:3,fillOpacity:1}).addTo(G);m.j=j;return m.on('click',e=>{L.DomEvent.stop(e);pop(j)})});
  box=L.latLngBounds(P.cables.flatMap(c=>c.p.filter(Boolean).map(ll)));fit();
  $('pick').hidden=list().length<2;$('all').hidden=false;$('pick').replaceChildren(...list().map(p=>new Option(p.name,p.id,false,p.id===cur)));$('ttl').textContent=meta().name;$('adm').hidden=false;$('del').textContent='מחק ציר';go2('cab');
  $('gm').textContent=projs[cur]?.geo?'מחובר':'';$('co').value=projs[cur]?.company||'';$('fr').value=projs[cur]?.from||'';paint();zoomed();
}
// כיתוב ליד קלוז'ר: מספר הגוב, ומה בוצע בו
function tipJ(m,z){const w=jst(m.j)==='fin'?sumW(m.j.g):'',on=w?z>=-2.7:z>=-1.9&&z<.4;if(!on){m.closeTooltip();return}if(!m.getTooltip())m.bindTooltip('',{permanent:true,direction:'bottom',offset:[0,9],className:'g jt'});m.setTooltipContent(`<b>${z>=-1.9?'גוב '+esc(m.j.g):''}</b>${w?`<span>${esc(w)}</span>`:''}`);m.openTooltip()}
const fit=()=>map.fitBounds(box,{padding:[26,26]});
function zoomed(){const z=map.getZoom();if(!P)return;mk.forEach(m=>{const k=jst(m.j),b=k==='fin'&&isBr(m.j.g);tipJ(m,z);m.setRadius((z<-3.6?4:z<-2.6?7:9)+(k==='ok'||b?2:0));m.setStyle({weight:b?(z<-3.6?2:4):z<-3.6?1:3})});labels();gOn&&z>=-1.2?gov.addTo(map):gov.remove();gov.eachLayer(l=>z>=.4?l.openTooltip():l.closeTooltip());bgs[1].addTo(map);z>=-2.6?bgs[0].addTo(map):bgs[0].remove();z>=-3?bgs[2].addTo(map):bgs[2].remove()}
map.on('zoomend',zoomed);map.on('moveend',()=>P&&labels());
// תווית לכל כבל: מספר + אורך ההשחלה. בפועל אם הושחל, אחרת התכנון. תווית שאין לה מקום פנוי מופיעה כשמתקרבים
function labels(){const used=[],W=79,H=40,far=map.getSize().x<600&&map.getZoom()<-4.4,vb=map.getPixelBounds(),o=vb.min;const L0=[...P.cables].sort((a,b)=>(b.n===open)-(a.n===open)||did(b)-did(a));
  const pts=P.cables.flatMap(c=>c.path.filter(Boolean).flatMap(s=>s.filter((_,i)=>i%2===0).map(p=>map.project(ll(p)))));
  L0.forEach(c=>{const t=lines[c.n]?.tip;if(!t)return;const m=map.project(t.getLatLng()),a=actual(c),opt=[['top',m.x-W/2,m.y-H-8],['bottom',m.x-W/2,m.y+8],['left',m.x-W-10,m.y-H/2],['right',m.x+10,m.y-H/2]].map(q=>({d:q[0],b:[q[1],q[2],q[1]+W,q[2]+H]})).filter(q=>!used.some(u=>q.b[0]<u[2]&&q.b[2]>u[0]&&q.b[1]<u[3]&&q.b[3]>u[1]));
    if(!opt.length||m.x<vb.min.x-50||m.x>vb.max.x+50||m.y<vb.min.y-50||m.y>vb.max.y+50){t.remove();return}
    opt.forEach(q=>q.k=pts.filter(p=>p.x>q.b[0]-2&&p.x<q.b[2]+2&&p.y>q.b[1]-2&&p.y<q.b[3]+2).length+(q.b[0]<vb.min.x+4||q.b[2]>vb.max.x-4||q.b[1]<vb.min.y+4||q.b[3]>vb.max.y-4?far?99:3:0));opt.sort((x,y)=>x.k-y.k);if(far&&opt[0].k>1){t.remove();return}used.push(opt[0].b);
    t.options.direction=opt[0].d;t.setContent(`<b>${c.n}</b><span class="${did(c)?'dn':''}">${a?num(a)+' מ׳':'תכנון '+num(c.total)}</span>`);t.addTo(map);t.update()})}
const JN=j=>j.n.length>1?`בין כבל ${j.n.join(' לכבל ')}`:`קצה כבל ${j.n[0]}`;
function pop(j){go2('clo');openJ=j.g;fltJ='';paint();$('j'+j.g)?.scrollIntoView({block:'center',behavior:'smooth'})}
/* ---------- panel ---------- */
const chk=()=>P.cables.flatMap(c=>{const k=checks(c),o=odd(c);return[...Object.entries(k).map(([i,t])=>({c,g:c.g[i],t})),...o.map(i=>({c,g:c.g[i]+' – '+c.g[i+1],t:`בסקיצה ${c.d[i]} מ׳, במפה כ-${c.len[i]} מ׳`}))]});
function go2(t){if(t!==tab)say('');tab=t;const d=t==='det';for(const v of['cab','det','clo','chk','more'])$('v-'+v).hidden=v!==t;document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===(d?'cab':t)));if(!d&&open!=null){open=null;if(P)paint()}}
const chips=(el,S,k,sel,all)=>el.innerHTML=`<button data-s="" aria-pressed="${!sel}">הכול <b>${all}</b></button>`+Object.keys(S).map(s=>`<button data-s="${s}" aria-pressed="${sel===s}">${S[s][0]} <b>${k[s]}</b></button>`).join('');
const today=()=>{const d=new Date;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')},il=d=>d?d.split('-').reverse().join('.'):'';
function wform(j){const g=esc(j.g),w=wkOf(j.g),c=(k,v,t,on)=>`<button class="ch" data-j="${k}" data-g="${g}" data-v="${esc(v)}" aria-pressed="${on}">${esc(t)}</button>`,br=w.br.length?w.br:w.wk.includes('הסתעפות')?[{}]:[];
  return`<h4>מה בוצע בקלוז'ר</h4><div class="row">${WK.map(k=>c('wk',k,k,w.wk.includes(k))).join('')}</div><h4>גודל</h4><div class="row">${SZ.map(k=>c('sz',k,k,w.size===k)).join('')}</div>
  <label class="f" style="margin-top:10px;max-width:180px">כמות היתוכים<input data-jk="fus" inputmode="numeric" value="${esc(w.fus)}"></label>
  ${w.wk.includes('הסתעפות')?`<h4>הסתעפות</h4>${br.map((b,i)=>`<div class="br"><label class="f">לאן (מספר גוב או שם)<input data-br="${i}" data-bk="to" value="${esc(b.to)}"></label><label class="f">סיבים<input data-br="${i}" data-bk="fib" inputmode="numeric" value="${esc(b.fib)}"></label><button class="b" data-j="brx" data-v="${i}" data-g="${g}">הסר</button>${b.to?`<span class="n">${brPos(j,b.to)?'מצוירת על המפה':/^\d{5,7}$/.test(b.to)?'הגוב לא נמצא במפה, תופיע ככיתוב':'תופיע ככיתוב. לציור קו צריך מספר גוב'}</span>`:''}</div>`).join('')}<button class="b" data-j="bra" data-g="${g}">הוסף הסתעפות</button>`:''}<hr>`}
function jrow(j,full){const s=jst(j),x=jr(j.g),mis=j.n.filter(n=>!did(cab(n))),on=full&&openJ===j.g;
  return`<div id="${full?'j'+esc(j.g):''}"><div class="r"><span><b>גוב ${esc(j.g)}</b></span><span class="s">${JN(j)}</span>${s==='fin'?`<span class="s">${[il(x.date),esc(x.team),x.rep?(x.rep.test?'דיווח בדיקה מהניסיון':x.rep.ok?'מדיווח שאושר':'מדיווח, ממתין לאישור'):x.report?'מדיווח':'סומן ידנית'].filter(Boolean).join(' · ')}</span>`:mis.length?`<span class="s">ממתין לכבל ${mis.join(', ')}</span>`:''}
  <span class="g">${s==='ok'?`<button class="b v" data-j="fin" data-g="${esc(j.g)}">סמן בוצע</button>`:tag(CL[s])}${full?`<br><button class="b" data-j="open" data-g="${esc(j.g)}" aria-expanded="${on}" style="border:0;background:none;font-size:14px;padding:0 4px;min-height:40px">${on?'סגור':'פרטים'}</button>`:''}</span></div>
  ${sumW(j.g)?`<p class="wk">${esc(sumW(j.g))}</p>`:''}${locLine(j)}${on?`<div class="o">${wform(j)}${x.rep||x.report?`<p class="n" style="margin-bottom:8px">דיווח ${esc(x.rep?.id||x.report)}${x.rep?.kind?' · '+esc(x.rep.kind):''}${x.rep?.city?' · '+esc(x.rep.city):''}</p>`:''}<div class="two"><label class="f">תאריך ביצוע<input type="date" data-jk="date" value="${esc(x.date)}"></label><label class="f">צוות<input data-jk="team" value="${esc(x.team)}"></label><label class="f w">מיקום הגוב (מ-Waze, גוגל מפות או וואטסאפ)<input data-jl dir="ltr" placeholder="31.7512, 34.9871" value="${x.loc?esc(x.loc.join(', ')):''}"></label><label class="f w">הערות<input data-jk="note" value="${esc(x.note)}"></label></div><div class="row" style="margin-top:10px"><button class="b" data-j="map" data-g="${esc(j.g)}">הצג במפה</button>${s==='fin'?`<button class="b" data-j="un" data-g="${esc(j.g)}">בטל סימון</button>`:s!=='ok'?`<button class="b" data-j="fin" data-g="${esc(j.g)}">סמן בוצע בכל זאת</button>`:''}</div></div>`:''}</div>`}
function paint(){if(!P)return;const dm=P.cables.reduce((a,c)=>a+(did(c)?actual(c)||c.total:0),0),tot=P.cables.reduce((a,c)=>a+(did(c)?0:c.total),dm),k={plan:0,part:0,wait:0,ok:0},J=joints(),kj={ok:0,mid:0,no:0,fin:0},C=chk(),q=$('q').value.trim();
  P.cables.forEach(c=>{const s=stat(c),on=open===c.n;k[s]++;lines[c.n].setStyle({color:ST[s][1],weight:on?10:6});cas[c.n].setStyle({weight:on?17:11,color:on?'#ffd23f':'#fff'})});J.forEach(j=>kj[jst(j)]++);
  const bar=(i,a,b)=>{$('k'+i).innerHTML=`${num(a)} <small>מתוך ${num(b)}</small>`;$('k'+i).parentNode.querySelector('i').style.setProperty('--w',(b?a/b*100:0)+'%')};bar(1,k.wait+k.ok,P.cables.length);bar(2,dm,tot);$('k2').innerHTML=`${(dm/1000).toFixed(1)} <small>מתוך ${(tot/1000).toFixed(1)}</small>`;bar(3,kj.fin,J.length);
  chips($('fc'),ST,k,flt,P.cables.length);chips($('fj'),CL,kj,fltJ,J.length);$('kc').hidden=!C.length;$('kc').textContent=C.length;
  const nf=n=>C.filter(x=>x.c.n===n).length;
  $('ls').innerHTML=P.cables.filter(c=>(!flt||stat(c)===flt)&&(!q||String(c.n).includes(q)||c.g.some(g=>g.includes(q)))).map(c=>{const a=actual(c),f=nf(c.n);return`<button class="r" data-n="${c.n}"><span><b>${c.n}</b><span class="m">${a?num(a)+' מ׳ בפועל':num(c.total)+' מ׳ בתכנון'}</span></span><span class="s">${esc(c.a||c.g[0])} ← ${esc(c.b||c.g[c.g.length-1])}</span>${f||rep(c.n).note||(did(c)&&!a)?`<span class="e">${[did(c)&&!a?'הושחל, חסרות מידות':'',f?(f===1?'מידה אחת לבדיקה':f+' מידות לבדיקה'):'',esc(rep(c.n).note)].filter(Boolean).join(' · ')}</span>`:''}<span class="g">${tag(ST[stat(c)])}</span></button>`}).join('')||'<p class="n" style="padding:20px 0">אין כבלים שמתאימים.</p>';
  if(!$('lj').contains(document.activeElement)||document.activeElement.tagName!=='INPUT')$('lj').innerHTML=J.filter(j=>!fltJ||jst(j)===fltJ||openJ===j.g).sort((a,b)=>(jst(b)==='ok')-(jst(a)==='ok')).map(j=>jrow(j,1)).join('')||'<p class="n" style="padding:20px 0">אין קלוז\'רים במצב הזה.</p>';
  $('lc').innerHTML=C.map(x=>`<button class="r" data-n="${x.c.n}"><span><b>${x.c.n}</b><span class="m">גוב ${esc(x.g)}</span></span><span class="e">${esc(x.t)}</span><span class="g s">פתח</span></button>`).join('')||'<p class="n" style="padding:20px 0">כל המידות מסתדרות.</p>';
  const dj=$('dj');if(dj)dj.innerHTML=J.filter(j=>j.n.includes(open)).map(j=>jrow(j)).join('');
  BR.clearLayers();mk.forEach(m=>{if(jst(m.j)!=='fin'||!isBr(m.j.g))return;wkOf(m.j.g).br.forEach(b=>{const q=b.to&&brPos(m.j,b.to);if(!q)return;L.polyline([ll(m.j.p),ll(q)],{renderer:rt,color:'#fff',weight:8,interactive:false}).addTo(BR);L.polyline([ll(m.j.p),ll(q)],{renderer:rt,color:CL.fin[1],weight:4,dashArray:'8 7',interactive:false}).addTo(BR);L.circleMarker(ll(q),{renderer:rt,radius:5,color:CL.fin[1],weight:3,fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(BR)})});
  mk.forEach(m=>{const k=jst(m.j),z=map.getZoom(),b=k==='fin'&&isBr(m.j.g);tipJ(m,z);m.setStyle({fillColor:CL[k][1],color:b?'#ffd23f':'#fff',weight:b?(z<-3.6?2:4):z<-3.6?1:3});m.setRadius((z<-3.6?4:z<-2.6?7:9)+(k==='ok'||b?2:0));m.bringToFront()});mk.forEach(m=>jst(m.j)==='ok'&&m.bringToFront());labels()}
function show(n,scroll){if(n==null){go2('cab');return}go2('det');open=n;paint();det(n);map.flyToBounds(L.latLngBounds(cab(n).p.filter(Boolean).map(ll)),{padding:[34,34],maxZoom:0,duration:.6});
  if(innerWidth<900)scrollTo({top:$('mw').offsetTop,behavior:'smooth'});else $('side').scrollTop=0}
function det(n){const c=cab(n),r=rep(n),e=$('v-det'),o=odd(c),ck=checks(c),last=c.g.length-1,gp=gaps(c),s=stat(c),D=(t,v)=>v?`<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`:'',a=actual(c),F=(k,t,x='')=>`<label class="f">${t}<input data-k="${k}" ${x} value="${esc(r[k])}"></label>`;
  e.innerHTML=`<div class="hd"><button class="b" data-a="back">חזרה</button><h2>${c.n}</h2>${tag(ST[s])}</div><p class="n">${esc(c.a||c.g[0])} ← ${esc(c.b||c.g[last])}</p>
  <fieldset style="border:0;padding:0;margin:0" ${ready?'':'disabled'}><dl>${D('אורך כללי בתכנון',num(c.total)+' מ׳')}${D('בפועל',a?num(a)+' מ׳':'טרם הושחל')}${D('אורך תוואי',num(c.route)+' מ׳')}${D('סוג כבל',[c.size,c.kind].filter(Boolean).join(', '))}${D('קוד קו בבזק',c.line)}</dl>
  <h3>קלוז'רים בקצוות</h3><div id="dj"></div>
  <h3>פרטי ביצוע</h3><div class="two">${F('drum','מספר תוף')}${F('team','צוות')}${F('date','תאריך ביצוע','type="date"')}${F('total','אורך כללי שנרשם','inputmode="numeric"')}${F('sup','שם מפקח')}<label class="f w">הערות<input data-k="note" value="${esc(r.note)}"></label></div>
  <h3>מטראז׳ בגובים</h3><p class="n">מידה בגוב הראשון ובאחרון מסמנת את הכבל כהושחל.</p>
  <table><thead><tr><th>גוב</th><th>מרחק</th><th>כניסה</th><th>יציאה</th></tr></thead><tbody>${c.g.map((g,i)=>`<tr><td>${esc(g)}${c.guess.includes(i)?'<small>מיקום משוער</small>':''}${ck[i]?`<small>${esc(ck[i])}</small>`:''}</td><td>${!i?'התחלה':gp[i]&&gp[i].act>=0?`<b class="act">${gp[i].act} מ׳</b><small class="pl">${gp[i].p<i-1?`מגוב ${esc(c.g[gp[i].p])}, `:''}תכנון ${gp[i].plan}</small>`:`<span class="pl">תכנון ${c.d[i-1]??'?'}</span>`}${i&&o.includes(i-1)?`<small>במפה כ-${c.len[i-1]}</small>`:''}</td>${[0,1].map(j=>`<td><input inputmode="numeric" class="${i===0||i===last?'must':''}" data-i="${i}" data-j="${j}" aria-label="גוב ${esc(g)} ${j?'יציאה':'כניסה'}" value="${r.m?.[i]?.[j]??''}"></td>`).join('')}</tr>`).join('')}</tbody></table>
  <div class="bar row">${s==='wait'?'<button class="b p" data-a="ok">אשר ביצוע</button>':''}${s==='ok'?'<button class="b" data-a="no">בטל אישור</button>':''}${s==='plan'||s==='part'?'<button class="b" data-a="done">סמן הושחל בלי מידות</button>':''}${r.file?`<a class="b" target="_blank" rel="noopener" href="#" data-file="${esc(r.file)}">פתח סקיצה</a>`:''}${s!=='plan'?'<button class="b" data-a="clr">נקה דיווח</button>':''}</div></fieldset>`;paint()}
document.querySelector('#tabs').onclick=e=>{const b=e.target.closest('button');if(b)go2(b.dataset.t)};
$('ls').onclick=$('lc').onclick=e=>{const b=e.target.closest('[data-n]');if(b)show(+b.dataset.n)};
const open_=()=>{const w=window.open('','_blank');if(w)w.opener=null;return w};
function jact(e){const b=e.target.closest('[data-j]');if(!b||b.tagName!=='BUTTON')return false;const g=b.dataset.g,k=b.dataset.j,j=joints().find(j=>j.g===g);if(!ready){say('עוד רגע, הנתונים נטענים.');return true}
  const W=()=>{const w=wkOf(g);return{wk:[...w.wk],size:w.size,fus:w.fus,br:w.br.map(b=>({...b}))}};
  if(k==='fin'){const three=j.n.length>2&&!wkOf(g).wk.length;put('j'+g,{fin:true,date:jr(g).date||today(),...(three?{wk:['הסתעפות']}:{})});openJ=g;if(tab!=='clo'){go2('clo')}fltJ='';paint();$('j'+g)?.scrollIntoView({block:'start',behavior:'smooth'});say(`קלוז'ר בגוב ${g} סומן כבוצע. עכשיו אפשר לרשום מה בוצע.`)}
  else if(k==='wk'){const w=W(),v=b.dataset.v;w.wk=w.wk.includes(v)?w.wk.filter(x=>x!==v):WK.filter(x=>w.wk.includes(x)||x===v);if(v==='הסתעפות'&&!w.wk.includes(v))w.br=[];put('j'+g,w)}
  else if(k==='sz'){const w=W();w.size=w.size===b.dataset.v?'':b.dataset.v;put('j'+g,w)}
  else if(k==='bra'){const w=W();if(!w.br.length)w.br.push({});w.br.push({});put('j'+g,w)}
  else if(k==='brx'){const w=W();w.br.splice(+b.dataset.v,1);if(!w.br.length)w.wk=w.wk.filter(x=>x!=='הסתעפות');put('j'+g,w)}else if(k==='un'){{const a=auto(g)||{};put('j'+g,{fin:false,date:'',team:'',report:'',skip:a.id||jr(g).report||''})}}else if(k==='open'){openJ=openJ===g?null:g;paint()}else if(k==='cpl'){navigator.clipboard.writeText(b.dataset.l).then(()=>{b.textContent='הועתק'},()=>say(b.dataset.l))}else if(k==='loc'){go2('clo');fltJ='';openJ=g;paint();const r=$('j'+g);r?.scrollIntoView({block:'center',behavior:'smooth'});r?.querySelector('[data-jl]')?.focus({preventScroll:true})}else if(k==='map'){map.flyTo(ll(j.p),-.5,{duration:.6});if(innerWidth<900)scrollTo({top:$('mw').offsetTop,behavior:'smooth'})}return true}
$('lj').onclick=jact;$('lj').onchange=e=>{if(e.target.dataset.jl==null)return;const v=e.target.value.trim(),l=parseLL(v),g=openJ;if(v&&!l)return say('לא נמצא מיקום בטקסט. צריך שני מספרים, למשל 31.7512, 34.9871. בקישור מקוצר של Waze אין מספרים.');
  const j=joints().find(j=>j.g===g),e0=l&&calib()&&!locOf(g)?geo(j.p):null;e.target.blur();put('j'+g,{loc:l});say(!l?'המיקום נמחק.':e0&&flat({lat:e0[0],lon:e0[1]},{lat:l[0],lon:l[1]})>300?`המיקום נשמר, אבל הוא רחוק ${num(flat({lat:e0[0],lon:e0[1]},{lat:l[0],lon:l[1]}))} מ׳ מהמקום של הגוב במפה. בדוק אותו.`:calib()?'המיקום נשמר.':'המיקום נשמר. עוד מיקום אחד, בגוב רחוק, ייתן מיקום משוער לכל הציר.')};
$('lj').oninput=e=>{const t=e.target,k=t.dataset.jk;if(k==='fus'||t.dataset.bk==='fib'){const x=t.value.replace(/\D/g,'');if(x!==t.value)t.value=x}
  if(k)put('j'+openJ,{[k]:t.value});else if(t.dataset.br!=null){const w=wkOf(openJ),br=w.br.length?w.br.map(b=>({...b})):[{}];br[+t.dataset.br]={...br[+t.dataset.br],[t.dataset.bk]:t.value.trim()};put('j'+openJ,{wk:w.wk,size:w.size,fus:w.fus,br})}};
$('lj').addEventListener('focusout',e=>{if(e.target.dataset?.br!=null||e.target.dataset?.jk==='fus')setTimeout(()=>{if(!$('lj').querySelector('input:focus'))paint()},60)});
$('fc').onclick=e=>{const b=e.target.closest('button');if(b){flt=b.dataset.s;paint()}};$('fj').onclick=e=>{const b=e.target.closest('button');if(b){fltJ=b.dataset.s;openJ=null;paint()}};
$('v-det').onclick=async e=>{const fl=e.target.closest('[data-file]');if(fl){e.preventDefault();const w=open_();try{const u=await Infra.files.link(fl.dataset.file);w?w.location=u:location.href=u}catch{w?.close();say('הסקיצה לא נפתחה.')}return}if(jact(e))return;const a=e.target.closest('[data-a]');if(!a)return;const k=a.dataset.a;if(k==='back')return show(null);
  if(k==='clr'&&a.textContent!=='לחץ שוב לניקוי'){a.textContent='לחץ שוב לניקוי';return}
  if(k==='clr'){reps[rid(open)]={};put(open,{})}else put(open,k==='ok'?{ok:true}:k==='no'?{ok:false}:{done:true});det(open)};
$('v-det').oninput=e=>{const t=e.target,r=rep(open);if(t.dataset.k)put(open,{[t.dataset.k]:t.value});else if(t.dataset.i!=null){const m={...r.m},i=t.dataset.i,p=[...(m[i]||[null,null])],x=t.value.replace(/\D/g,'');if(x!==t.value)t.value=x;p[t.dataset.j]=x===''?null:+x;if(p[0]==null&&p[1]==null)delete m[i];else m[i]=p;put(open,{m})}};
$('v-det').onchange=e=>{if(e.target.dataset.i!=null){const n=open;setTimeout(()=>{if(open===n&&!$('v-det').querySelector('input:focus'))det(n)},50)}};
$('q').oninput=paint;$('fit').onclick=()=>{show(null);fit()};$('gv').onclick=e=>{gOn=!gOn;e.currentTarget.setAttribute('aria-pressed',gOn);zoomed()};
$('pick').onchange=e=>load(e.target.value).catch(()=>say('הציר לא נטען. רענן את הדף.'));
/* ---------- reading PDFs ---------- */
let lib=null;const pdfjs=()=>lib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='pdf.min.js';s.onload=()=>{window.pdfjsLib.GlobalWorkerOptions.workerSrc='pdf.worker.min.js';ok(window.pdfjsLib)};s.onerror=()=>{lib=null;no(Error('רכיב הקריאה לא נטען. רענן את הדף.'))};document.head.append(s)});
const pdf=async f=>{const j=await pdfjs();try{return await j.getDocument({data:new Uint8Array(await f.arrayBuffer()),verbosity:0}).promise}catch{throw Error(`הקובץ ${f.name} לא נפתח כ-PDF.`)}};
async function sketches(f,tick){const d=await pdf(f),o=[];for(let i=1;i<=d.numPages;i++){tick&&tick(`קורא סקיצה ${i} מתוך ${d.numPages}`);const c=Parse.sketchPage(await Parse.items(await d.getPage(i)));if(c)o.push(c)}return o}
$('new').onclick=()=>{$('add').hidden=!$('add').hidden;if(!$('add').hidden)$('an').focus()};$('ax').onclick=()=>$('add').hidden=true;
$('af').onsubmit=async e=>{e.preventDefault();const t=x=>$('amsg').textContent=x,fm=$('am').files[0],fs=[...$('as').files];if(!fm||!fs.length)return t('בחר גם מפה וגם סקיצות.');$('ago').disabled=true;
  try{let C=[];for(const f of fs)C.push(...await sketches(f,t));C=[...new Map(C.map(c=>[c.n,c])).values()].sort((a,b)=>a.n-b.n);
    if(!C.length)throw Error('לא נמצאו סקיצות בקובץ. אם זו סריקה או תמונה, צריך את ה-PDF המקורי מהמתכנן.');
    t('פותח את המפה');const d=await pdf(fm),page=await d.getPage(1),m=await Parse.readMap(await pdfjs(),d,page,t);t('מחבר את הסקיצות למפה');await new Promise(r=>setTimeout(r,30));
    const name=$('an').value.trim()||C[0].city||'ציר חדש',data=Parse.build(C,m,name),id='m'+Date.now().toString(36),kept=await saveProj(id,name,data,{company:$('ac').value,from:$('af2').value});await load(id);$('af').reset();$('add').hidden=true;t('');
    const miss=C.length-data.cables.filter(c=>c.path.some(Boolean)).length;say(`${data.cables.length} כבלים נקלטו.${miss?` ${miss} מהם לא נמצאו על המפה.`:''}${kept?'':' המפה לא נשמרה, כי הדף פתוח בלי הרשאת שמירה.'}`)}
  catch(x){t(x.message||'הקריאה נכשלה.')}$('ago').disabled=false};

const ASK=`The image is a Hebrew cable-pulling sketch after the work was done. Boxes in rows are manholes, connected as a chain; under each box is its printed 6-digit manhole number. Typed or handwritten over/above/in a box are two cable meter marks (usually 20 apart), e.g. 235 and 255. A box that still shows only the small printed "20" was NOT measured. Small numbers between boxes are planned distances: ignore them. In the header: מספר כבל (cable), קבלן מבצע (team), תאריך ביצוע (date, day first), שם מפקח (supervisor). A code such as HC3487, usually written on the שם מפקח line, is the cable drum number: put it in "drum", not in "sup", אורך כללי (total). Free text elsewhere on the page is a note.
Copy numbers exactly as written, even if they look wrong. Never guess or correct: if a number is unreadable use null.
Reply with only JSON: {"cable":10621,"team":"","date":"YYYY-MM-DD","sup":"","drum":"","total":2104,"note":"","manholes":[{"g":"183304","a":0,"b":20}]} with one entry per box in chain order, a/b null when not measured, and empty string for a missing header field.`;
async function readDone(blob,name){const lim=sample&&await sample.limits().catch(()=>null);if(!lim?.images)return null;let j;
  try{j=await sample.json(ASK+(name?`\nFile name: ${name}`:''),{images:blob})}catch(e){throw Error(e.code==='not_granted'?'לא ניתן אישור לקריאת הסקיצה':e.code==='rate_limited'?'הגעת למגבלת השימוש, נסה שוב אחר כך':'הקריאה האוטומטית נכשלה')}
  const c=cab(+j?.cable);if(!c||!Array.isArray(j.manholes))return null;const m={},num=x=>typeof x==='number'&&isFinite(x)&&x>=0?Math.round(x):null;let hit=0,bad=0;
  j.manholes.forEach(x=>{const i=c.g.indexOf(String(x.g));if(i<0){bad++;return}hit++;const v=[num(x.a),num(x.b)];if(v[0]!=null||v[1]!=null)m[i]=v});if(!hit||bad>hit)return null;
  const k=Object.keys(m).map(Number).sort((a,b)=>a-b),mx=i=>Math.max(...m[i].filter(x=>x!=null)),up=k.length<2||mx(k[k.length-1])>=mx(k[0]);k.forEach(i=>{if(!m[i].includes(null))m[i].sort((a,b)=>up?a-b:b-a)});
  const t=x=>typeof x==='string'?x.trim().slice(0,300):'',code=/^[A-Z]{1,4}[- ]?\d{3,}$/i,sup=t(j.sup),drum=t(j.drum)||(code.test(sup)?sup:'');return{n:c.n,bad,data:{m,team:t(j.team),drum,sup:code.test(sup)?'':sup,note:t(j.note).replace(/,?\s*נא לעדכן מידות סופיות לאחר ביצוע\s*/,''),date:/^\d{4}-\d\d-\d\d$/.test(j.date)?j.date:'',...(num(j.total)?{total:num(j.total)}:{})}}}
async function shot(pg){const v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:1700/v0.width}),cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;return new Promise(r=>cv.toBlob(r,'image/jpeg',.9))}
async function takeDone(blob,name,hint){let r=null,why='';try{r=await readDone(blob,name)}catch(e){why=e.message}
  const n=r?.n||hint;if(!n||!cab(n)){un.push(Object.assign(blob,{label:name}));return why||''}
  if(rep(n).ok)return`כבל ${n} כבר אושר ולא שונה`;if(r)put(n,{...Object.fromEntries(Object.entries(r.data).filter(([,v])=>v!=='')),done:false});else put(n,{done:true});await attach(blob,n);
  const q=Object.keys(checks(cab(n))).length;return`כבל ${n}: `+(r?`${Object.keys(r.data.m).length} גובים מולאו${q?`, ${q} מידות לבדיקה`:''}`:`סומן הושחל והסקיצה צורפה. המידות ממולאות ידנית`)}
$('up').onchange=async e=>{const F=[...e.target.files];e.target.value='';if(!ready)return say('עוד רגע, הנתונים נטענים.');const out=[];
  for(const[fi,f]of F.entries()){const hint=P.cables.find(c=>new RegExp(`(^|\\D)${c.n}(\\D|$)`).test(f.name))?.n,wait=()=>say(`קורא סקיצה ${fi+1} מתוך ${F.length}. זה לוקח עד דקה.`);
    try{if(/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name)){const d=await pdf(f),pl=[];let any=0;
        for(let i=1;i<=d.numPages;i++){const pg=await d.getPage(i),c=Parse.sketchPage(await Parse.items(pg)),an=(await pg.getAnnotations().catch(()=>[])).filter(a=>['FreeText','Ink','Stamp'].includes(a.subtype));
          if(c&&!c.date&&!an.length){pl.push(c);any=1}else if(c||d.numPages===1){any=1;wait();out.push(await takeDone(await shot(pg),f.name,c?.n||hint))}}
        if(pl.length){const r=Parse.extend(P,pl);if(r.add.length){await saveProj(cur,meta().name,{...r.proj,k:undefined});await load(cur);out.push(`${r.add.length} סקיצות תכנון נקלטו`)}if(r.miss.length)out.push(`כבלים ${r.miss.join(', ')} לא שייכים למפה הזאת`)}
        if(!any)out.push(`לא נמצאו סקיצות בקובץ ${f.name}`)}
      else{wait();out.push(await takeDone(f,f.name,hint))}}
    catch(x){out.push(x.message||f.name)}}
  uns();if(open!=null)det(open);say(out.filter(Boolean).join('. ')||(un.length?'בחר לאיזה כבל לשייך.':''))};
async function attach(f,n){if(!assets)throw Error('אין הרשאה לשמור קבצים בדף הזה');const u=await assets.upload(f);put(n,{file:u.id});if(open===n)det(n)}
function uns(){$('un').replaceChildren(...un.map((f,i)=>{const d=document.createElement('div'),s=document.createElement('select'),t=document.createElement('span');t.textContent=(f.label||f.name||'סקיצה')+' ';s.className='b';s.append(new Option('לאיזה כבל?',''),...P.cables.map(c=>new Option(c.n,c.n)));s.onchange=async()=>{try{await attach(f,+s.value);un.splice(i,1);uns();say('הסקיצה שויכה.')}catch(x){say(x.message||'השמירה נכשלה.')}};d.append(t,s);return d}))}
/* ---------- other actions ---------- */
const copy=async R=>{try{await navigator.clipboard.writeText(R.map(r=>r.map(v=>String(v??'').replace(/[\t\n]/g,' ').replace(/^[=+@-]/,"'$&")).join('\t')).join('\n'));say('הטבלה הועתקה. אפשר להדביק באקסל.')}catch{say('הדפדפן חסם את ההעתקה.')}};
$('cj').onclick=()=>copy([['גוב','כבלים','סטטוס','תאריך','צוות','מה בוצע','היתוכים','גודל','הסתעפות','מיקום','סוג מיקום','הערות'],...joints().map(j=>{const x=jr(j.g);const l=locOf(j.g),e=l?null:geo(j.p),q=l?.ll||e;return[j.g,j.n.join(', '),CL[jst(j)][0],x.date,x.team,wkOf(j.g).wk.join(', '),wkOf(j.g).fus,wkOf(j.g).size,wkOf(j.g).br.map(b=>[b.to,b.fib&&b.fib+' סיבים'].filter(Boolean).join(' ')).filter(Boolean).join('; '),q?q.map(v=>(+v).toFixed(6)).join(', '):'',l?'מדויק':e?'משוער':'',x.note]})]);
$('cp').onclick=()=>{const N={plan:'ממתין',part:'חלקי',wait:'הושחל',ok:'אושר'},t=[['כבל','מגוב','לגוב','כתובת א','כתובת ב','תוואי','תכנון כללי','בפועל','סטטוס','תוף','צוות','תאריך','מפקח','הערות'],...P.cables.map(c=>{const r=rep(c.n);return[c.n,c.g[0],c.g[c.g.length-1],c.a,c.b,c.route,c.total,actual(c)||'',N[stat(c)],r.drum,r.team,r.date,r.sup,r.note]})];copy(t)};
$('gs').onclick=async()=>{const t=x=>$('gm').textContent=x,rd=(g,l)=>{const c=P.cables.find(c=>c.g.includes(g)&&c.p[c.g.indexOf(g)]),m=l.match(/(-?\d{1,2}\.\d{3,})[^\d-]+(-?\d{1,3}\.\d{3,})/);return c&&m?{g,p:c.p[c.g.indexOf(g)],lat:+m[1],lon:+m[2]}:null},a=rd($('g1').value.trim(),$('l1').value),b=rd($('g2').value.trim(),$('l2').value);
  if(!a||!b||a.g===b.g)return t('צריך שני גובים שונים מהציר, עם מיקום לכל אחד.');const w=Math.hypot((b.lon-a.lon)*Math.cos(a.lat*Math.PI/180)*111320,(b.lat-a.lat)*110870),v=Math.hypot(b.p[0]-a.p[0],b.p[1]-a.p[1]);
  if(Math.abs(w/v-1)>.03)return t(`המרחק לא מתאים: במפה ${fmt(v)} מ׳, לפי המיקומים ${fmt(w)} מ׳. בדוק את המספרים.`);projs[cur]={...projs[cur],name:meta().name,geo:{a,b}};if(db)try{await db.doc('projects/'+cur).set(projs[cur])}catch{return t('השמירה נכשלה.')}build();t('מחובר. לחץ על גוב במפה כדי לנווט.')};
$('del').onclick=async()=>{const b=$('del');if(b.textContent==='מחק ציר'){b.textContent='בטוח? הדיווחים יימחקו';return}const id=cur,a=projs[id]?.asset;try{if(db){for(const k of Object.keys(reps).filter(k=>k.startsWith(id+'_')))await db.doc('reports/'+k).delete();for(const k of Object.keys(reps).filter(k=>k.startsWith(id+'_'))){if(reps[k].file)await assets.delete(reps[k].file).catch(()=>{});delete reps[k]}await db.doc('projects/'+id).delete();if(a)await assets.delete(a).catch(()=>{})}delete projs[id];if(list().length>1)overview();else await load('');say('הציר נמחק.')}catch{say('המחיקה נכשלה.')}};
/* ---------- all projects ---------- */
function sumOf(id){const l=projs[id].lite||{c:[],j:[]},ok=new Set;let km=0,all=0,last='';l.c.forEach(([n,rt0,z,tt])=>{const x=reps[id+'_'+n]||{},m=x.m||{},has=i=>m[i]&&(m[i][0]!=null||m[i][1]!=null);const v=Object.values(m).flat().filter(y=>y!=null),dn=x.done||(has(0)&&has(z)),rt=dn&&v.length>1?Math.max(...v)-Math.min(...v):tt||rt0;all+=rt;if(dn){ok.add(n);km+=rt;if((x.date||'')>last)last=x.date}});
  let fj=0,rd=0;l.j.forEach(([g,n])=>{const x=reps[id+'_j'+g]||{},a=x.fin?null:auto(g,id);if(x.fin||a){fj++;const d=x.date||a?.date||'';if(d>last)last=d}else if(n.every(k=>ok.has(k)))rd++});return{c:l.c.length,ok:ok.size,km,all,j:l.j.length,fj,rd,last}}
const kpi=(a)=>{const bar=(i,x,y,f=num)=>{$('k'+i).innerHTML=`${f(x)} <small>מתוך ${f(y)}</small>`;$('k'+i).parentNode.querySelector('i').style.setProperty('--w',(y?x/y*100:0)+'%')},t=k=>a.reduce((z,x)=>z+x[k],0);bar(1,t('ok'),t('c'));bar(2,t('km')/1000,t('all')/1000,x=>x.toFixed(1));bar(3,t('fj'),t('j'))};
function overview(){if(!list().length)return load('');open=null;P=null;cur='';document.body.classList.remove('empty');document.body.classList.add('ov');$('add').hidden=true;$('ttl').textContent='כל הפרויקטים';$('pick').hidden=true;ls.set('hs-cur','*');paintOv()}
function paintOv(){const A=list().map(p=>({p,s:sumOf(p.id)})),ln=(t,x,y,f=num)=>`<span class="ln"><span>${t}</span><b>${f(x)} <small>מתוך ${f(y)}</small></b><i style="--w:${y?x/y*100:0}%"></i></span>`;kpi(A.map(a=>a.s));
  $('ovl').innerHTML=A.map(({p,s})=>`<button class="pc" data-p="${esc(p.id)}"><span class="pt"><b>${esc(p.name)}</b>${p.company?`<em>${esc(p.company)}</em>`:''}</span>${ln('כבלים',s.ok,s.c)}${ln('ק״מ כבל',s.km/1000,s.all/1000,x=>x.toFixed(1))}${ln("קלוז'רים",s.fj,s.j)}<span class="pf">${s.rd?`<strong>${s.rd===1?"קלוז'ר אחד מוכן לביצוע":s.rd+" קלוז'רים מוכנים לביצוע"}</strong>`:s.c&&s.ok===s.c&&s.fj===s.j?'<strong style="color:#11622b">הושלם</strong>':''}<span>${s.last?'ביצוע אחרון '+il(s.last):'עוד לא דווח ביצוע'}</span></span></button>`).join('')}
$('ovl').onclick=e=>{const b=e.target.closest('[data-p]');if(b)load(b.dataset.p).catch(()=>say('הציר לא נטען. רענן את הדף.'))};$('all').onclick=overview;
/* ---------- settings, import ---------- */
const setP=async ch=>{if(!cur)return;projs[cur]={...projs[cur],...ch};try{await db.doc('projects/'+cur).set(projs[cur])}catch{say('השמירה נכשלה.')}keep();paint()};
$('co').onchange=e=>setP({company:e.target.value});$('fr').onchange=e=>setP({from:e.target.value});
$('imp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const t=x=>{$('amsg').textContent=x;say(x)};try{const j=JSON.parse(await f.text());if(j.kind!=='infra-export'||!Array.isArray(j.project?.cables))throw 0;t('מייבא את הציר');
  if(projs[j.id]){   // הציר כבר באתר: משלימים רק מה שחסר. מידות, אישורים וסקיצות שכבר יש באתר לא נדרסים
    let k=0;for(const x of j.items||[]){const id=j.id+'_'+x.data.n,o=reps[id]||{},has=Object.keys(o.m||{}).length;if(o.ok||has)continue;const d={...x.data,...Object.fromEntries(Object.entries(o).filter(([,v])=>v!=null&&v!==''&&!(typeof v==='object'&&!Object.keys(v).length))),p:j.id};if(JSON.stringify(d)===JSON.stringify(o))continue;if(!d.file&&x.image)d.file=(await assets.upload(await(await fetch(x.image)).blob())).id;await db.doc('reports/'+id).set(d);reps[id]=d;k++}
    await load(j.id);$('add').hidden=true;$('amsg').textContent='';say(k?`הושלמו מידות ב-${k} כבלים. מה שכבר היה באתר לא השתנה.`:'אין מה להשלים, הכול כבר באתר.');return}
  await saveProj(j.id,j.name,j.project,{company:j.company||'',from:j.from||'',...(j.geo?{geo:j.geo}:{})});
  for(const x of j.items||[]){const d={...x.data,p:j.id};if(x.image){const b=await(await fetch(x.image)).blob();d.file=(await assets.upload(b)).id}await db.doc('reports/'+j.id+'_'+d.n).set(d);reps[j.id+'_'+d.n]=d}
  await load(j.id);$('add').hidden=true;$('amsg').textContent='';say(`הציר יובא: ${j.project.cables.length} כבלים, ${(j.items||[]).length} דיווחים.`)}catch(x){t(x?.message||'הקובץ לא נקלט. צריך קובץ ייצוא של מפת השחלות.')}};
// דיווח שאושר נשמר בקלוז'ר עצמו, כדי שהסימון יישאר גם אחרי מחיקת הדיווח
function keep(){if(!ready||!P)return;joints().forEach(j=>{const a=auto(j.g);if(a&&a.ok&&!a.test&&!reps[cur+'_j'+j.g]?.fin){const w=wkOf(j.g);put('j'+j.g,{fin:true,date:a.date,team:a.team,report:a.id,wk:w.wk,size:w.size,fus:w.fus,br:w.br,...(a.gps&&!jr(j.g).loc?{loc:a.gps}:{})})}})}
async function sync(){try{AUTO=await Infra.closures();if(document.body.classList.contains('ov'))paintOv();$('sy').textContent='עודכן '+new Date().toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'});keep();paint()}catch(e){$('sy').textContent='הדיווחים לא נטענו'}}
$('rf').onclick=()=>{$('sy').textContent='מרענן…';sync()};setInterval(()=>document.hidden||sync(),300000);
/* ---------- start ---------- */
(async()=>{$('home').href=Infra.HOME;$('bdg').hidden=!Infra.TEST;const want=ls.get('hs-cur');let s;try{s=await Infra.start()}catch{say('אין חיבור לשרת. רענן את הדף.');return}
  db=s.db;assets=s.files;const got={p:0,r:0};
  const bad=e=>{say(e?.status===404||/infra_/.test(e?.body||'')?'צריך להריץ קודם את הקובץ supabase_infra.sql ב-Supabase.':'החיבור לנתונים נפל. מנסה שוב לבד.')};
  const go=async()=>{if(!got.p||!got.r||ready)return;ready=true;try{if(list().length>1&&!projs[want])overview();else await load(want)}catch{say('הציר לא נטען. רענן את הדף.')}sync()};
  db.collection('projects').onSnapshot(x=>{projs=Object.fromEntries(x.docs.map(d=>[d.id,d.data()]));got.p=1;if(ready&&document.body.classList.contains('ov'))paintOv();if(P){$('pick').hidden=list().length<2;$('all').hidden=false;$('pick').replaceChildren(...list().map(p=>new Option(p.name,p.id,false,p.id===cur)))}go()},bad);
  db.collection('reports').onSnapshot(x=>{const n={};x.docs.forEach(d=>n[d.id]=d.data());Object.keys(reps).forEach(k=>{if(timers[k]||busy[k])n[k]=reps[k]});reps=n;got.r=1;go();if(ready&&document.body.classList.contains('ov'))paintOv();if(P){paint();if(open!=null&&!$('v-det').querySelector('input:focus'))det(open)}},bad)})();
}
