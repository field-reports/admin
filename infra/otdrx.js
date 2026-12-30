// 30.12 מדידות OTDR לאקסל: שורה לכל סיב, עמודה לכל נקודת ניחות. מקבל מדידה שמורה או קבצים שהועלו עכשיו. חישוב בלבד, בלי מסך.
(function(root){
const med=a=>{const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length?b.length%2?b[m]:(b[m-1]+b[m])/2:0},r2=x=>Math.round(x*100)/100+0;
// ניחות מותר: היתוך, מחבר, ולק"מ ב-1310 / ב-1550. קו קצר מ-5 ק"מ מקבל יותר לק"מ, כי המחבר וההיתוכים הם רוב הניחות
const MX=.2,CN=.5,limit=(k,w)=>{const p=w<1450?.45:.3,b=CN+.3;return k>=5?k*p:b+(5*p-b)*k/5};
// סיב השיגור: מחבר שמחזיר אור באותו מרחק כמעט בכל הסיבים
function launch(F){const a=F.map(f=>f.e[1]).filter(e=>e&&e[2]&&!e[3]&&e[0]<2500).map(e=>e[0]);if(!a.length)return 0;
  if(F.length<3)return a.length===F.length&&Math.max(...a)-Math.min(...a)<15&&a[0]<1200?Math.round(med(a)):0;
  if(a.length<F.length*.8)return 0;const m=med(a);return a.filter(x=>Math.abs(x-m)<15).length>=F.length*.8?Math.round(m):0}
// X: סיבים באורך גל אחד; lf: אורך סיב השיגור; at(מרחק ב-OTDR): {g: גוב, t: מי עשה את הקלוז'ר, d: תאריך, est: בלי כיול, b: תיאור מקום שאינו קלוז'ר} לפי המפה, או ריק
function table(X,lf,at){const wl=X[0].wl;
  const R=X.map(f=>{const E=f.e.map(e=>({d:e[0]-lf,l:r2(e[1]),z:e[3]})),q=E.findIndex(e=>e.z),z=q<0?E.length-1:q,s0=f.s0??(wl<1450?.33:.2);
    return{f,odf:lf?E.slice(0,z).find(e=>Math.abs(e.d)<25):null,ev:E.slice(0,z).filter(e=>e.d>25),end:E[z].d,net:f.tot?r2(f.tot-s0*lf/1000):null}});
  const es=R.map(r=>r.end),L=med(es.map(d=>es.filter(z=>Math.abs(z-d)<60)).sort((a,b)=>b.length-a.length||med(b)-med(a))[0]);R.forEach(r=>r.full=r.end>L-100);
  const C=[];R.flatMap(r=>[...r.ev.map(e=>({r,d:e.d,l:e.l})),...(r.full?[]:[{r,d:r.end,stop:1}])]).sort((a,b)=>a.d-b.d).forEach(p=>{const c=C[C.length-1];c&&p.d-c[c.length-1].d<40?c.push(p):C.push([p])});
  const K=C.filter(c=>new Set(c.map(p=>p.r)).size>=Math.min(3,X.length)&&c.some(p=>!p.stop)).map(c=>{const d=med(c.map(p=>p.d));return{c,d,...(at(d+lf)||{})}}),O=C.filter(c=>!K.some(k=>k.c===c)).flat(),lim=limit(L/1000,wl),oth=O.length>0,tot=R.some(r=>r.net!=null);
  const head=['סיב',...(lf?['מחבר בתחילת הקו']:[]),...K.map((k,i)=>`${k.g?'גוב '+k.g+(k.est?' (משוער)':''):k.b||'נקודה '+(i+1)}\n${Math.round(k.d)} מ׳${k.t?'\n'+k.t:''}`),...(oth?['ניחותים נוספים']:[]),'אורך (מ׳)',...(tot?[`סה״כ dB\n(מותר ${lim.toFixed(2)})`]:[]),'מצב'];
  const cl=l=>l>MX?'hi':l<0?'ng':'ok';
  const rows=R.map(r=>{const c=[[r.f.n,'n']];
    if(lf)c.push(!r.odf?['✓','ok']:r.f.est&&!r.odf.l?['לא נמדד','']:[r.odf.l,r.odf.l>CN?'hi':r.odf.l<0?'ng':'ok']);
    K.forEach(k=>{const h=k.c.filter(p=>p.r===r),v=h.filter(p=>!p.stop).sort((a,b)=>b.l-a.l)[0];c.push(h.some(p=>p.stop)?['נעצר','x']:v?[v.l,cl(v.l)]:r.end<k.d?['','']:['✓','ok'])});
    const o=O.filter(p=>p.r===r);if(oth)c.push([o.map(p=>p.stop?`נעצר ב-${Math.round(p.d)} מ׳`:`${p.l.toFixed(2)} ב-${Math.round(p.d)} מ׳`).join(', '),o.some(p=>p.stop)?'x':o.some(p=>p.l>MX)?'hi':'']);
    c.push([Math.round(r.end),r.full?'':'x']);const over=r.full&&r.net!=null&&r.net>lim;if(tot)c.push(r.net==null?['לא נמדד','']:[r.net,!r.full?'':over?'hi':'ok']);
    const s=!r.full?'x':over||c.some(x=>x[1]==='hi')?'hi':'ok';c.push([{ok:'תקין',hi:'לבדיקה',x:'לא מגיע לקצה'}[s],s]);r.s=s;return c});
  const pts=K.map((k,i)=>{const v=k.c.filter(p=>!p.stop),n=[...new Set(v.map(p=>p.r))].map(r=>[r.f.n,Math.max(...v.filter(p=>p.r===r).map(p=>p.l))]);return{...k,i:i+1,n:n.length,avg:r2(n.reduce((a,x)=>a+x[1],0)/n.length),max:Math.max(...n.map(x=>x[1])),hi:n.filter(x=>x[1]>MX).map(x=>x[0]),st:[...new Set(k.c.filter(p=>p.stop).map(p=>p.r.f.n))]}});
  return{wl,head,rows,L,lim,pts,n:s=>R.filter(r=>r.s===s).length}}
function book(X,F,o={}){const wb=X.utils.book_new(),PT=[];wb.Workbook={Views:[{RTL:true}]};
  const lf=o.lf||launch(F),B={style:'thin',color:{rgb:'C4D2D6'}},bd={top:B,bottom:B,left:B,right:B},FL={ok:'DFF5E6',hi:'FFC27A',ng:'DBE8FB',x:'F7B9BD',n:'EEF5F6'};
  [...new Set(F.map(f=>f.wl))].sort().forEach(wl=>{const S=F.filter(f=>f.wl===wl).sort((a,b)=>a.n-b.n),T=table(S,lf,o.at||(()=>null)),N=T.head.length,
    sub=`אורך גל ${wl} ננומטר · ${S.length} סיבים · ${T.n('ok')} תקינים · ${T.n('hi')} לבדיקה · ${T.n('x')} לא מגיעים לקצה · ${o.info?o.info+' · ':''}${lf?`המרחקים אחרי סיב שיגור של ${Math.round(lf)} מ׳`:'המרחקים מהמכשיר'}`,
    key=`✓ אין ניחות בנקודה · ירוק: תקין · כתום: מעל המותר (היתוך ${MX.toFixed(2)}, מחבר ${CN.toFixed(2)}) · כחול: ניחות שלילי, מדידה מצד אחד מטעה שם · אדום: הסיב נעצר`;
    const ws=X.utils.aoa_to_sheet([[o.title||'מדידות OTDR'],[sub],[key],T.head,...T.rows.map(r=>r.map(c=>c[0]))]),al=(h,w)=>({horizontal:h,vertical:'center',wrapText:!!w,readingOrder:2});
    ws['!merges']=[0,1,2].map(r=>({s:{r,c:0},e:{r,c:Math.max(N-1,7)}}));
    ws['A1'].s={font:{name:'Arial',sz:16,bold:true,color:{rgb:'063B4A'}},alignment:al('right')};ws['A2'].s={font:{name:'Arial',sz:11},alignment:al('right',1)};ws['A3'].s={font:{name:'Arial',sz:10,color:{rgb:'4D646C'}},alignment:al('right',1)};
    T.head.forEach((h,c)=>ws[X.utils.encode_cell({r:3,c})].s={font:{name:'Arial',sz:11,bold:true,color:{rgb:'FFFFFF'}},fill:{fgColor:{rgb:'063B4A'}},alignment:al('center',1),border:bd});
    T.rows.forEach((r,i)=>r.forEach(([v,k],c)=>{const A=X.utils.encode_cell({r:4+i,c}),h=T.head[c],e=ws[A]||(ws[A]={t:'s',v:''});e.s={font:{name:'Arial',sz:11,bold:k==='n'||k==='hi'||k==='x'},alignment:al('center',h==='ניחותים נוספים'),border:bd,...(FL[k]?{fill:{fgColor:{rgb:FL[k]}}}:{})};if(typeof v==='number'&&k!=='n')e.z=h==='אורך (מ׳)'?'#,##0':'0.00'}));
    ws['!cols']=T.head.map((h,c)=>({wch:c===0?8:h==='ניחותים נוספים'?34:h==='מצב'?15:h.startsWith('מחבר')?14:12}));ws['!rows']=[{hpt:26},{hpt:32},{hpt:32},{hpt:T.pts.some(p=>p.t)?66:36}];PT.push(...T.pts.map(p=>({...p,wl})));
    ws['!autofilter']={ref:X.utils.encode_range({r:3,c:0},{r:3+T.rows.length,c:N-1})};X.utils.book_append_sheet(wb,ws,wl+' nm')});
  // גיליון סיכום: כל גוב, מי עשה בו את הקלוז'ר, ואיך יצאו הניחותים שלו
  if(PT.some(p=>p.g)){const H=['גוב','טכנאי','תאריך ביצוע','מרחק (מ׳)','אורך גל','סיבים עם ניחות','ניחות אמצעי','הניחות הגבוה',`סיבים מעל ${MX.toFixed(2)}`,'סיבים שנעצרו'],Q=PT.sort((a,b)=>Math.abs(a.d-b.d)<40?a.wl-b.wl:a.d-b.d),al=h=>({horizontal:h,vertical:'center',wrapText:true,readingOrder:2}),f=(s,x)=>({font:{name:'Arial',sz:11,...x},alignment:al('center'),border:bd});
    const ws=X.utils.aoa_to_sheet([[(o.title||'מדידות OTDR')+' – לפי גוב וטכנאי'],['הטכנאי והתאריך הם מהדיווח על הקלוז׳ר במפה. המדידה היא מצד אחד, אז ניחות של היתוך בודד הוא הערכה.'],H,...Q.map(p=>[p.g?p.g+(p.est?' (משוער)':''):p.b||'לא קלוז׳ר במפה',p.g?p.t||'אין דיווח במפה':'',p.dt||'',Math.round(p.d),p.wl,p.n,p.avg,p.max,p.hi.join(', '),p.st.join(', ')])]);
    ws['!merges']=[0,1].map(r=>({s:{r,c:0},e:{r,c:9}}));ws['A1'].s={font:{name:'Arial',sz:16,bold:true,color:{rgb:'063B4A'}},alignment:al('right')};ws['A2'].s={font:{name:'Arial',sz:10,color:{rgb:'4D646C'}},alignment:al('right')};
    H.forEach((h,c)=>ws[X.utils.encode_cell({r:2,c})].s={...f(0,{bold:true,color:{rgb:'FFFFFF'}}),fill:{fgColor:{rgb:'063B4A'}}});
    Q.forEach((p,i)=>H.forEach((h,c)=>{const A=X.utils.encode_cell({r:3+i,c}),e=ws[A]||(ws[A]={t:'s',v:''}),k=c===7&&p.max>MX||c===8&&p.hi.length?'hi':c===9&&p.st.length?'x':c===6&&p.avg>MX?'hi':'';e.s={...f(0,{bold:c<2||!!k}),...(k?{fill:{fgColor:{rgb:FL[k]}}}:{})};if(c===6||c===7)e.z='0.00';if(c===3)e.z='#,##0'}));
    ws['!cols']=[22,24,14,12,10,12,12,13,30,30].map(wch=>({wch}));ws['!rows']=[{hpt:26},{hpt:20},{hpt:36}];ws['!autofilter']={ref:X.utils.encode_range({r:2,c:0},{r:2+Q.length,c:9})};X.utils.book_append_sheet(wb,ws,'לפי גוב וטכנאי')}
  return wb}
root.OtdrX={book,table,launch};
})(typeof window==='undefined'?globalThis:window);
