#!/usr/bin/env python3
"""בונה את villa/pdf.js מתוך app/villa.html, כדי שה-PDF באתר ובאפליקציה יישאר זהה.  הרצה מתיקיית admin: python3 tools/make-villa-pdf.py [נתיב ל-villa.html]"""
import re,sys,pathlib
s=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '../app/villa.html').read_text(encoding='utf-8')
def line(p):
    m=re.search(r'^'+re.escape(p)+r'.*$',s,re.M); assert m,p; return m.group(0)
def block(a,b): i=s.index(a); return s[i:s.index(b,i)]
out="/* נוצר מתוך app/villa.html (tools/make-villa-pdf.py): אותו PDF כמו באפליקציית הווילות. לא לערוך ידנית */\nconst Villa=(()=>{\n"
out+='\n'.join([line(x) for x in('const lrm=','const dd=','const rtm=','const fdt=','const PH=[','const PH_SRK=','const hasNo=','const full=','const FAR=','const km=')]+[block('const locTxt=','\n\n/* ===== מסכים'),line('const rows=w=>'),line('const ld='),block('async function mkPDF(w){','let pdf={')])
out+="return{lrm,dd,fdt,rtm,PH,phOf,isSrk,full,locTxt,locBad,rows,mkPDF}})();\n"
pathlib.Path('villa/pdf.js').write_text(out,encoding='utf-8'); print('villa/pdf.js',len(out))
