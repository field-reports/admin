/* נוצר מתוך app/villa.html (tools/make-villa-pdf.py): אותו PDF כמו באפליקציית הווילות. לא לערוך ידנית */
const Villa=(()=>{
const lrm=t=>'\u2066'+t+'\u2069';
const dd=s=>s?s.split('-').reverse().join('/'):'';
const rtm=w=>{const f=fdt(w.closed);return f.startsWith(dd(w.date)+' ')?f.slice(-5):f};
const fdt=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes())};
const PH=[['entry','סיב בדירה',1],['cab','סיב בארון',1],['pits','תמונת בורות',0],['free','תמונה חופשית',0]];
const PH_SRK=[['s1','תמונה 1',0],['s2','תמונה 2',0]],isSrk=w=>w.kind==='סרק',phOf=w=>isSrk(w)?PH_SRK:PH;   // סרק: שתי תמונות, לא חובה
const hasNo=w=>/\d/.test(w.hn||'');
const full=w=>[w.addr,w.hn,w.en?'כניסה '+w.en:''].map(v=>String(v||'').trim()).filter(Boolean).join(' ');
const FAR=300,FAR_STREET=1500;   // מטרים: כשהמפה מכירה את מספר הבית / כשהיא מכירה רק את הרחוב
const km=m=>m<1000?Math.max(10,Math.round(m/10)*10)+' מטר':(m/1000).toFixed(1)+' ק״מ';
const locTxt=w=>{const L=w.loc;if(!L)return'';if(L.lat==null)return L.err==='denied'?'לא התקבל – הטכנאי לא אישר מיקום':'לא התקבל – הטלפון לא קלט מיקום';
  const at=L.near?' ('+L.near+')':'';if(L.m==null)return'נשמר'+at+(L.key?' – הכתובת לא נמצאה במפה, לא ניתן להשוות':' – ההשוואה לכתובת תושלם כשתהיה קליטה');
  return L.far?'רחוק מהכתובת: כ־'+km(L.m)+at:L.acc>FAR&&L.m>FAR?'קליטת המיקום לא מדויקת, לא ניתן לקבוע'+at:L.exact?'ליד כתובת ההתקנה':'באזור רחוב ההתקנה'};
const locBad=w=>!!w.loc&&(w.loc.lat==null||!!w.loc.far);
const rows=w=>[['קבלן מבצע',w.contractor,0],['תאריך ביצוע',w.date?lrm(dd(w.date)):'חסר',0,!w.date],['מספר לקוח',(w.cust||'').trim()||'חסר',0,!(w.cust||'').trim()],['מספר פנייה',w.journal||'לא הוזן',0],...(w.phone?[['טלפון הלקוח',lrm(w.phone),0]]:[]),['עיר',w.city.trim()||'חסר',0,!w.city.trim()],['כתובת',w.addr.trim()||'חסר',0,!w.addr.trim()],['מספר בית',(w.hn||'').trim()||'חסר',0,!hasNo(w)],...(w.en?[['כניסה',w.en+'׳',0]]:[]),['נסגרה בבוט',w.bot||'חסר',1,w.bot!=='כן'],['סוג דיווח',w.kind||'חסר',1,!w.kind],isSrk(w)?['סיבת הסרק',(w.why||[]).join(', ')||'חסר',1,!(w.why||[]).length]:['מה בוצע',w.done.join(', ')||'חסר',1,w.done.length!==1],...(w.loc?[['מיקום בסגירה',locTxt(w),3,locBad(w)]]:[])];
const ld=d=>new Promise((ok,no)=>{const m=new Image();m.onload=()=>ok(m);m.onerror=no;m.src=d});
async function mkPDF(w){
  const PW=1190,H=1684,M=70,pages=[],INK='#b51e61';let c,x,y;
  const np=()=>{c=document.createElement('canvas');c.width=PW;c.height=H;x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,PW,H);x.fillStyle='#000';x.direction='rtl';x.textAlign='right';y=M};
  const fin=()=>{const b=atob(c.toDataURL('image/jpeg',.82).split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);pages.push(u);c.width=c.height=0};
  const wrap=(t,mw)=>{const L=[];let l='';for(const s of String(t).split(' ')){const n=l?l+' '+s:s;if(x.measureText(n).width>mw&&l){L.push(l);l=s}else l=n}L.push(l);return L};
  np();x.font='bold 44px Arial';x.fillStyle=INK;x.fillText('דיווח '+w.kind,PW-M,y+44);y+=72;
  x.font='24px Arial';x.fillStyle='#666';x.fillText('הופק: '+lrm(fdt(Date.now())),PW-M,y);y+=20;x.fillStyle=INK;x.fillRect(M,y,PW-2*M,5);y+=32;
  for(const[a,b,,red]of[['מספר דיווח',lrm(w.id)],...rows(w),['נסגר בתאריך',lrm(fdt(w.closed))],...(w.loc&&w.loc.lat!=null?[['נ.צ בסגירה',lrm(w.loc.lat.toFixed(6)+', '+w.loc.lon.toFixed(6))]]:[])]){x.font='bold 26px Arial';const la=wrap(a,380);x.font='26px Arial';const lb=wrap(b,PW-2*M-420),rh=Math.max(la.length,lb.length)*36+16;
    if(y+rh>H-M){fin();np()}
    x.font='bold 26px Arial';x.fillStyle=INK;la.forEach((t,k)=>x.fillText(t,PW-M,y+30+k*36));x.font=(red?'bold ':'')+'26px Arial';x.fillStyle=red?'#d40000':'#000';lb.forEach((t,k)=>x.fillText(t,PW-M-400,y+30+k*36));
    y+=rh;x.strokeStyle='#ddd';x.beginPath();x.moveTo(M,y-6);x.lineTo(PW-M,y-6);x.stroke()}
  fin();
  for(const[k,t]of phOf(w)){const arr=w.ph[k];for(let j=0;j<arr.length;j++){np();const P=18,cap=t+(arr.length>1?' ('+(j+1)+'/'+arr.length+')':'');
    const m=await ld(arr[j].d),s=Math.min((PW-2*P)/m.width,(H-2*P)/m.height),iw=m.width*s,ih=m.height*s,px=(PW-iw)/2,py=(H-ih)/2;x.drawImage(m,px,py,iw,ih);
    x.font='bold 28px Arial';const cw=x.measureText(cap).width+28,r=px+iw;x.fillStyle=INK;x.fillRect(r-cw-10,py+10,cw,46);x.fillStyle='#fff';x.fillText(cap,r-24,py+43);
    const L=['צולם: '+lrm(fdt(arr[j].at)),full(w)+', '+w.city.trim()];x.font='bold 26px Arial';const bw=Math.min(iw-20,Math.max(...L.map(q=>x.measureText(q).width))+32),bh=90,by=py+ih-bh-10;x.fillStyle='rgba(0,0,0,.62)';x.fillRect(r-bw-10,by,bw,bh);x.fillStyle='#fff';L.forEach((q,i)=>x.fillText(q,r-26,by+38+i*36));fin()}}
  const N=pages.length,E=new TextEncoder(),parts=[],offs=[];let len=0;
  const add=b=>{const u=typeof b==='string'?E.encode(b):b;parts.push(u);len+=u.length},obj=(n,...b)=>{offs[n]=len;add(n+' 0 obj\n');b.forEach(add);add('\nendobj\n')};
  add('%PDF-1.4\n');obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,'<</Type/Pages/Count '+N+'/Kids['+pages.map((_,k)=>5+3*k+' 0 R').join(' ')+']>>');
  pages.forEach((j,k)=>{const cs='q 595 0 0 842 0 0 cm /I Do Q';obj(3+3*k,'<</Type/XObject/Subtype/Image/Width '+PW+'/Height '+H+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+j.length+'>>\nstream\n',j,'\nendstream');obj(4+3*k,'<</Length '+cs.length+'>>\nstream\n'+cs+'\nendstream');obj(5+3*k,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I '+(3+3*k)+' 0 R>>>>/Contents '+(4+3*k)+' 0 R>>')});
  const xr=len,T=3+3*N;add('xref\n0 '+T+'\n0000000000 65535 f \n');for(let n=1;n<T;n++)add(String(offs[n]).padStart(10,'0')+' 00000 n \n');add('trailer\n<</Size '+T+'/Root 1 0 R>>\nstartxref\n'+xr+'\n%%EOF');
  return new Blob(parts,{type:'application/pdf'})}
return{lrm,dd,fdt,rtm,PH,phOf,isSrk,full,locTxt,locBad,rows,mkPDF}})();
