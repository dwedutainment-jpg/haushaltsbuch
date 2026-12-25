'use strict';
const $=s=>document.querySelector(s),KEY='haushaltsbuch-v1';
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const eur=c=>(c/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const plain=c=>(c/100).toFixed(2).replace('.',',');
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
const mname=k=>`${MON[+k.slice(5)-1]} ${k.slice(0,4)}`;
const dshort=d=>`${+d.slice(8)}. ${MON[+d.slice(5,7)-1]}`;
const step=(k,n)=>{const d=new Date(+k.slice(0,4),+k.slice(5)-1+n,1);return iso(d).slice(0,7)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
function cents(s){ // "1.234,50" oder "23.50" oder "23"
  s=String(s).replace(/[€\s]/g,'');
  if(!/^-?\d[\d.,]*$/.test(s))return NaN;
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  return Math.round(Number(s)*100);
}

/* Daten */
const INC=['Rückzahlung','Übrig vom Vormonat','Bargeld gefunden','Geschenk','Sonstige Einnahme'];
const incs=()=>S.inc&&S.inc.length?S.inc:INC;
let S=null,view='home',mk,yk,draft=null;
function valid(o){
  const A=Array.isArray,I=Number.isInteger,D=/^\d{4}-\d\d-\d\d$/,M=/^\d{4}-\d\d$/;
  return o&&o.app==='haushaltsbuch'&&o.v===1&&M.test(o.start)&&A(o.cats)&&o.cats.length&&o.cats.every(c=>typeof c==='string')
   &&A(o.items)&&o.items.every(i=>i&&D.test(i.d)&&I(i.a)&&typeof i.c==='string'&&(i.t==='a'||i.t==='e'))
   &&A(o.fixed)&&o.fixed.every(f=>f&&typeof f.n==='string'&&(f.t==='a'||f.t==='e')&&f.v&&Object.values(f.v).every(v=>A(v)&&v.length===12&&v.every(I)))
   &&A(o.save)&&o.save.every(s=>s&&M.test(s.m)&&I(s.a))&&A(o.closed)&&(o.inc===undefined||A(o.inc)&&o.inc.every(c=>typeof c==='string'));
}
function load(){try{const o=JSON.parse(localStorage.getItem(KEY));S=valid(o)?o:null}catch{S=null}}
function store(){try{localStorage.setItem(KEY,JSON.stringify(S));return true}catch{toast('Speichern hat nicht geklappt. Bitte gleich eine Sicherung schicken.');return false}}
function change(fn,msg,undo){
  const old=JSON.stringify(S);fn();$('#toast').hidden=true;
  if(!store()){S=JSON.parse(old);draw();return false}
  draw();if(msg)toast(msg,undo&&(()=>{S=JSON.parse(old);store();draw()}));return true;
}
const cur=()=>{const k=today().slice(0,7);return k<S.start?S.start:k};
function fixVal(f,k){
  const y=k.slice(0,4),m=+k.slice(5)-1;
  if(f.v[y])return f.v[y][m];
  if(f.bis&&k>f.bis)return 0;
  const ly=Object.keys(f.v).filter(x=>x<y).sort().pop();if(!ly)return 0;
  const v=f.v[ly];return v[9]&&v[10]&&v[11]?v[11]:v[m]; // laufender Monatsposten: letzter Stand gilt weiter
}
function calc(k){
  const it=S.items.filter(i=>i.d.startsWith(k));
  const inc=sum(S.fixed.filter(f=>f.t==='e'),f=>fixVal(f,k))+sum(it.filter(i=>i.t==='e'),i=>i.a);
  const fix=sum(S.fixed.filter(f=>f.t==='a'),f=>fixVal(f,k));
  const out=sum(it.filter(i=>i.t==='a'),i=>i.a);
  return{it,inc,fix,out,av:inc-fix,rest:inc-fix-out};
}

/* Sprache verstehen */
const ONE={null:0,ein:1,eins:1,eine:1,einen:1,zwei:2,zwo:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12,dreizehn:13,vierzehn:14,fünfzehn:15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19};
const TEN={zwanzig:20,dreißig:30,dreissig:30,vierzig:40,fünfzig:50,sechzig:60,siebzig:70,achtzig:80,neunzig:90};
function word(w){
  if(w in ONE)return ONE[w];if(w in TEN)return TEN[w];
  let m=w.match(/^(.*?)tausend(.*)$/);if(m){const a=m[1]?word(m[1]):1,b=m[2]?word(m[2].replace(/^und/,'')):0;return a==null||b==null?null:a*1000+b}
  m=w.match(/^(.*?)hundert(.*)$/);if(m){const a=m[1]?word(m[1]):1,b=m[2]?word(m[2].replace(/^und/,'')):0;return a==null||b==null?null:a*100+b}
  for(const t in TEN)if(w.endsWith('und'+t)){const a=ONE[w.slice(0,-t.length-3)];return a>0&&a<10?TEN[t]+a:null}
  return null;
}
const KW=[[/\b(hund\w*|tierarzt|tierärzt\w*|fressnapf|leckerli\w*|napf)/,/hund/],
 [/\b(apotheke\w*|arzt\w*|zahnarzt\w*|medikament\w*|tablette\w*|rezept\w*|physio\w*|brille\w*|optiker\w*|massage\w*)/,/gesund/],
 [/\b(dm|rossmann|müller|drogerie\w*|friseur\w*|frisör\w*|shampoo|creme\w*|kosmetik\w*|parf\w*|nagel\w*)/,/drogerie|kosmetik/],
 [/\b(tank\w*|benzin|diesel|aral|shell|esso|jet|total|park\w*|werkstatt|reifen\w*|auto\w*|waschanlage|tüv)/,/auto/],
 [/\b(rewe|aldi|edeka|lidl|penny|netto|kaufland|norma|akzenta|bäcker\w*|brot|brötchen|metzger\w*|fleischer\w*|supermarkt|markt|lebensmittel|einkauf|obst|gemüse|getränke\w*|denns|alnatura|kuchen|milch)/,/lebensmittel/],
 [/\b(h&m|c&a|p&c|schuh\w*|hose\w*|kleid\w*|bluse\w*|pullover|jacke\w*|mantel|zara|deichmann|peek|bekleidung)/,/bekleid/],
 [/\b(ikea|obi|bauhaus|hornbach|toom|hagebau\w*|möbel\w*|lampe\w*|blumen\w*|garten\w*|putz\w*|haushalt\w*|handwerker\w*|action|tedi)/,/haushalt/],
 [/\b(kino|restaurant\w*|café|cafe|essen gehen|geschenk\w*|theater|konzert\w*|reise\w*|hotel\w*|urlaub\w*|buch|bücher\w*|zeitschrift\w*|bahn|eis|ausflug\w*|spende\w*)/,/freizeit|geschenk|reise/]];
function guess(note){
  const n=note.trim().toLowerCase();if(!n)return'';
  for(let i=S.items.length-1;i>=0;i--){const x=S.items[i];if(x.t==='a'&&(x.n||'').toLowerCase()===n&&S.cats.includes(x.c))return x.c}
  const direct=S.cats.find(c=>n===c.toLowerCase());if(direct)return direct;
  for(const[r,c]of KW)if(new RegExp(r.source.replace(/^\\b/,'(?<![\\wäöüß])'),'i').test(n)){const f=S.cats.find(x=>c.test(x.toLowerCase()));if(f)return f}
  return'';
}
const KI=[[/übrig|vormonat|(alten|letzten|vorigen) monat/i,/vormonat|übrig/i],[/krankenkasse|versicherung|rückzahl|rückerstatt|erstatt|gutschrift|zurück|rückgabe|finanzamt/i,/rückzahl|erstatt/i],[/geschenk|geburtstag|weihnacht/i,/geschenk/i],[/gefunden|(?<![\wäöüß])(bar|bargeld|kasse|portemonnaie)(?![\wäöüß])/i,/bar|gefunden/i]];
function guessInc(text,note){
  const n=note.trim().toLowerCase();
  if(n)for(let i=S.items.length-1;i>=0;i--){const x=S.items[i];if(x.t==='e'&&(x.n||'').toLowerCase()===n&&incs().includes(x.c))return x.c}
  for(const[q,c]of KI)if(q.test(text)){const f=incs().find(x=>c.test(x));if(f)return f}
  return'';
}
function parse(text){
  let s=' '+text.replace(/[\n\u00a0\u202f]+/g,' ').trim()+' ',d=null;
  const now=new Date(),back=n=>{const x=new Date(now);x.setDate(x.getDate()-n);return iso(x)};
  const cut=(re,f)=>{const m=s.match(re);if(m){const r=f(m);if(r){d=r;s=s.replace(m[0],' ')}}};
  cut(/\svorgestern(?=[\s,.])/i,()=>back(2));
  if(!d)cut(/\sgestern(?=[\s,.])/i,()=>back(1));
  if(!d)cut(/\sheute(?=[\s,.])/i,()=>back(0));
  const mk=(da,mo,y)=>{if(mo<1||mo>12||da<1||da>31)return null;const own=!!y;y=y?(y<100?2000+y:y):now.getFullYear();let x=new Date(y,mo-1,da);if(!own&&x-now>31*864e5)x=new Date(--y,mo-1,da);if(x.getMonth()!==mo-1)return null;return iso(x)};
  if(!d)cut(/\s(?:am |vom )?(\d{1,2})\. ?(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(?: (\d{4}))?(?=[\s,.])/i,m=>mk(+m[1],MON.findIndex(x=>x.toLowerCase()===m[2].toLowerCase())+1,+m[3]||0));
  if(!d)cut(/\s(?:am |vom )?(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?=[\s,])/i,m=>mk(+m[1],+m[2],+m[3]||0));
  if(!d)cut(/\s(?:am |vom )(\d{1,2})\.(?=[\s,])/i,m=>{const p=+m[1]>now.getDate()?new Date(now.getFullYear(),now.getMonth()-1,1):now;return mk(+m[1],p.getMonth()+1,p.getFullYear())});
  if(!d)cut(/\s(?:am )(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag)(?=[\s,.])/i,m=>{const w=['sonntag','montag','dienstag','mittwoch','donnerstag','freitag','samstag'].indexOf(m[1].toLowerCase());return back((now.getDay()-w+7)%7||7)});
  // Zahlwörter nur rund um Euro und Cent umwandeln, damit "zwei Brote" stehen bleibt
  s=s.replace(/([a-zäöüß]+)(?=\s*(?:euro|€|cent)(?![a-zäöüß]))/gi,w=>{const n=word(w.toLowerCase());return n==null?w:String(n)});
  s=s.replace(/((?:euro|€)\s*(?:und\s+)?)([a-zäöüß]+)(?=[\s,.])/gi,(m,a,w)=>{const n=word(w.toLowerCase());return n==null||n<1||n>99||/^eine?n?$/i.test(w)?m:a+n});
  const N='\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?',hits=[];
  s=s.replace(new RegExp(`(?<![\\d.,])(${N})\\s*(?:euro|€)(?:\\s*(?:und\\s+)?(?:(\\d{1,2})\\s*cent(?![a-zäöüß])|(\\d{2})(?![\\d.,])(?!\\s*(?:euro|€))))?`,'gi'),(m,a,c1,c2)=>{const c=c1||c2;
    const whole=!/[,]\d|\.\d{1,2}$/.test(a);
    if(c&&!whole){hits.push(cents(a));return' '+c+' '}
    hits.push(cents(a)+(c?+c:0));return' '});
  s=s.replace(/(?<![\d.,])€\s*(\d+(?:[.,]\d{1,2})?)/g,(m,a)=>{hits.push(cents(a));return' '});
  s=s.replace(/(?<![\d.,])(\d{1,2})\s*cent(?![a-zäöüß])/gi,(m,a)=>{hits.push(+a);return' '});
  if(!hits.length){
    let all=[...s.matchAll(new RegExp(`(?<![\\d.,])(${N})(?![\\d])`,'g'))];
    const dec=all.filter(m=>/[.,]\d{1,2}$/.test(m[1]));if(dec.length)all=dec;
    if(all.length){hits.push(...all.map(m=>cents(m[1])));for(const m of all)s=s.replace(m[1],' ')}
  }
  const t=/(?<![\wäöüß])(bekommen|erhalten|einnahme|eingenommen|gefunden|übrig|erstattet|\w*erstattung|rückzahlung|rückgabe|gutschrift|zurück\w*)(?![\wäöüß])/i.test(s)?'e':'a';
  let n=s.replace(/(?<![\wäöüß])(ich habe|habe ich|ich|habe|hab|ausgegeben|bezahlt|gekauft|bekommen|erhalten|einnahme|ausgabe|euro|cent)(?![\wäöüß])/gi,' ').replace(/€/g,' ').replace(/\s+/g,' ').replace(/\s+([,.])/g,'$1').replace(/^[\s,.\-:]+|[\s,.\-:]+$/g,'');
  let p;do{p=n;n=n.replace(/^(bei der|bei dem|beim|bei|für|im|in der|in|an der|und|von|vom|auf)\s+/i,'').replace(/\s+(für|bei|und|im|in|von|am)$/i,'')}while(p!==n);
  n=n.replace(/^(für|bei|und|am)$/i,'');if(n)n=n[0].toUpperCase()+n.slice(1);
  return{a:hits.length?hits[0]:null,many:hits.length>1,d,n,t,c:t==='a'?guess(n):guessInc(text,n)};
}

/* Anzeige */
let tt,undoFn;
function toast(m,u){const t=$('#toast');(D.open?D:document.body).append(t);t.firstElementChild.textContent=m;undoFn=u;t.lastElementChild.hidden=!u;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,u?8000:5000)}
$('#toast button').onclick=()=>{$('#toast').hidden=true;undoFn&&undoFn()};
const rowH=i=>`<li><button class="row" data-act="edit" data-id="${esc(i.id)}"><span><b>${esc(i.n||i.c)}</b><small>${esc(i.n?i.c+', ':i.t==='e'?'Einnahme, ':'')}${dshort(i.d)}</small></span><span class="r ${i.t==='e'?'plus':''}">${i.t==='e'?'+ ':''}${eur(i.a)}</span></button></li>`;
const line=(a,b,c='')=>`<li><div class="row"><span>${a}</span><span class="r ${c}">${b}</span></div></li>`;
const empty=t=>`<p class="mut">${t}</p>`;
const col=n=>n<0?'neg':'';
function draw(){
  $('#v-start').hidden=!!S;$('#bot').hidden=!S;$('#t-av').hidden=!S;
  for(const v of['home','month','year','set'])$('#v-'+v).hidden=!S||view!==v;
  if(!S){$('#t-mon').textContent='Haushaltsbuch';
    $('#ios').hidden=!(isIOS&&!navigator.standalone);return}
  document.querySelectorAll('nav button').forEach(b=>b.dataset.v===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  const k=cur(),c=calc(k);mk=mk||k;yk=yk||k.slice(0,4);
  $('#t-mon').textContent=mname(k);$('#t-sum').textContent=eur(c.av);
  $('#t-how').textContent=`Einnahmen ${eur(c.inc)} minus Fixkosten ${eur(c.fix)}`;
  $('#r-sum').textContent=eur(c.rest);$('#r-sum').className=col(c.rest);
  ({home:drawHome,month:drawMonth,year:drawYear,set:drawSet})[view]();
}
const backupDue=()=>{
  if(!S.items.length)return false;const l=S.backup||S.since||today();
  return S.weekly?(new Date(today())-new Date(l))/864e5>=7:l.slice(0,7)<today().slice(0,7);
};
const to=()=>S.to?` an ${S.to}`:'';
function drawHome(){
  let h='';
  if(today().slice(0,7)<S.start)h+=`<div class="box"><p>Das Haushaltsbuch startet am <b>1. ${mname(S.start)}</b>. Du kannst schon ausprobieren. Bitte lösche Probeeinträge danach wieder.</p></div>`;
  for(const s of S.save.filter(s=>!s.ok))h+=`<div class="box"><p>Bitte jetzt <b>${eur(s.a)}</b> auf Dein Sparbuch überweisen (Rest vom ${esc(mname(s.m))}).</p><button class="btn" data-act="saved" data-m="${esc(s.m)}">Ist überwiesen</button></div>`;
  if(backupDue())h+=`<div class="box"><p><b>Zeit für die Sicherung</b></p><button class="btn" data-act="backup">Sicherung${esc(to())} schicken</button></div>`;
  const y=cur().slice(0,4);
  if((S.checked||S.start.slice(0,4))<y)h+=`<div class="box"><p><b>Neues Jahr ${y}:</b> Bitte die Fixkosten prüfen. Die App rechnet mit den Beträgen vom letzten Jahr weiter.</p><button class="btn sec" data-act="checkfix">Fixkosten ansehen</button></div>`;
  $('#notes').innerHTML=h;
  const r=S.items.slice(-4).reverse();
  $('#recent').innerHTML=r.map(rowH).join('')||'<li class="mut">Noch nichts eingetragen.</li>';
}
const chips=(name,opts,val)=>`<div class="chips" data-chips="${name}">${opts.map(([v,l])=>`<button type="button" data-val="${esc(v)}" aria-pressed="${v===val}">${esc(l)}</button>`).join('')}</div>`;
function formHtml(x){return`<label>Betrag in Euro<input name="a" inputmode="decimal" autocomplete="off" value="${x.a==null?'':plain(x.a)}" placeholder="0,00"></label>
 <div class="lab">Art</div>${chips('t',[['a','Ausgabe'],['e','Einnahme']],x.t)}
 <div data-inc ${x.t==='e'?'':'hidden'}><div class="lab">Woher kommt das Geld?</div>${chips('i',incs().map(c=>[c,c]),x.t==='e'?(x.c==='Einnahme'?incs().at(-1):x.c):'')}${x.t==='e'&&x.c&&x.c!=='Einnahme'&&!incs().includes(x.c)?`<p class="mut">Bisher: ${esc(x.c)}</p>`:''}</div>
 <div data-cats ${x.t==='e'?'hidden':''}><div class="lab">Kategorie</div>${chips('c',(x.t==='a'&&x.c&&!S.cats.includes(x.c)?[...S.cats,x.c]:S.cats).map(c=>[c,c]),x.t==='a'?x.c:'')}</div>
 <label>Notiz<input name="n" autocomplete="off" maxlength="120" value="${esc(x.n)}"></label>
 <label>Datum<input name="d" type="date" value="${x.d}"></label>`}
function bindChips(root,on){root.querySelectorAll('[data-chips]').forEach(b=>b.onclick=e=>{const t=e.target.closest('button');if(!t)return;b.querySelectorAll('button').forEach(q=>q.setAttribute('aria-pressed',q===t));if(b.dataset.chips==='t'){root.querySelector('[data-cats]').hidden=t.dataset.val==='e';const n=root.querySelector('[data-inc]');if(n)n.hidden=t.dataset.val!=='e'}on&&on(b.dataset.chips)})}
function readForm(root){
  const q=n=>root.querySelector(`[name=${n}]`),pick=n=>root.querySelector(`[data-chips=${n}] [aria-pressed=true]`)?.dataset.val||'';
  const a=cents(q('a').value),t=pick('t'),c=pick(t==='e'?'i':'c'),d=q('d').value;
  if(!(a>0)){toast('Bitte einen Betrag eingeben.');q('a').focus();return}
  if(!c){toast(t==='e'?'Bitte antippen, woher das Geld kommt.':'Bitte eine Kategorie antippen.');return}
  if(!/^\d{4}-\d\d-\d\d$/.test(d)){toast('Bitte ein Datum wählen.');return}
  if(d.slice(0,7)<S.start){toast(`Das Haushaltsbuch beginnt erst im ${mname(S.start)}.`);return}
  return{a,t,c,d,n:q('n').value.trim()};
}
const baseDate=()=>{const t=today();return t.slice(0,7)<S.start?S.start+'-01':t};
let touched={};
function showForm(p){
  $('#toast').hidden=true;
  const x={a:p.a,t:p.t||'a',c:p.c||'',n:p.n||'',d:p.d&&p.d.slice(0,7)>=S.start?p.d:baseDate()};
  const f=$('#form');
  if(!f.hidden){const now=n=>f.querySelector(`[name=${n}]`).value,pk=n=>f.querySelector(`[data-chips=${n}] [aria-pressed=true]`)?.dataset.val||'';
    if(touched.a)x.a=cents(now('a'))||null;if(touched.n)x.n=now('n');if(touched.d)x.d=now('d');if(touched.t&&x.t!==pk('t')){x.t=pk('t');x.c=x.t==='e'?guessInc(x.n,x.n):guess(x.n)}if(x.t==='a'&&touched.c)x.c=pk('c');if(x.t==='e'&&touched.i)x.c=pk('i')}
  f.innerHTML=formHtml(x)+'<button class="btn">Speichern</button><button class="btn sec" type="button" data-act="cancel">Abbrechen</button>';
  f.hidden=false;$('#hand').hidden=true;
  bindChips(f,n=>touched[n]=1);f.querySelectorAll('input').forEach(i=>i.oninput=()=>touched[i.name]=1);
}
function resetForm(){stopMic();clearTimeout(pt);touched={};$('#say').value='';$('#form').hidden=true;$('#form').innerHTML='';$('#hand').hidden=false;$('#hint').textContent=''}
let pt;
function onSay(){clearTimeout(pt);pt=setTimeout(()=>{const v=$('#say').value;if(!v.trim()){if(!Object.keys(touched).length)resetForm();return}
  const p=parse(v);showForm(p);
  $('#hint').textContent=p.many?'Ich habe mehrere Beträge gehört. Bitte jeden Einkauf einzeln eintragen und den Betrag prüfen.':p.a==null?'Ich habe keinen Betrag verstanden. Bitte unten eintragen.':!p.c?(p.t==='e'?'Bitte noch antippen, woher das Geld kommt.':'Bitte noch die Kategorie antippen.'):'Bitte prüfen und speichern.'},500)}
$('#say').oninput=onSay;
$('#hand').onclick=()=>{showForm({});$('#form [name=a]').focus()};
$('#form').onsubmit=e=>{e.preventDefault();const x=readForm($('#form'));if(!x)return;
  if(change(()=>S.items.push({id:uid(),...x}),`${eur(x.a)} gespeichert`,true)){resetForm();document.activeElement?.blur();scrollTo({top:0})}};

/* Mikrofon */
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const SR=!isIOS&&(window.SpeechRecognition||window.webkitSpeechRecognition);let rec=null;
function stopMic(){if(rec){const r=rec;rec=null;r.onresult=null;try{r.stop()}catch{}}$('#mic').classList.remove('on')}
const kbHint='Tippe jetzt auf das kleine Mikrofon auf der Tastatur und sprich.';
$('#mic').onclick=()=>{
  if(rec){rec.stop();return}
  if(!SR){$('#say').focus();$('#hint').textContent=kbHint;return}
  const r=rec=new SR();r.lang='de-DE';r.interimResults=true;
  r.onresult=e=>{$('#say').value=[...e.results].map(x=>x[0].transcript).join(' ').trim();onSay()};
  r.onerror=e=>{if(rec!==r)return;if(e.error==='no-speech')$('#hint').textContent='Ich habe nichts gehört. Bitte noch einmal versuchen.';else if(e.error!=='aborted'){$('#say').focus();$('#hint').textContent=kbHint}};
  r.onend=()=>{if(rec===r)rec=null;$('#mic').classList.remove('on')};
  try{r.start();$('#mic').classList.add('on');$('#hint').textContent='Ich höre zu …'}catch{rec=null;$('#say').focus();$('#hint').textContent=kbHint}
};

/* Monat und Jahr */
const navH=(t,a)=>`<div class="nav"><button data-act="${a}" data-n="-1" aria-label="Zurück">‹</button><b>${t}</b><button data-act="${a}" data-n="1" aria-label="Weiter">›</button></div>`;
const catList=(it,t='a')=>{const o={};for(const i of it)if(i.t===t)o[i.c]=(o[i.c]||0)+i.a;return Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([c,a])=>line(esc(c),eur(a))).join('')};
function drawMonth(){
  const c=calc(mk),sv=S.save.find(s=>s.m===mk),fx=t=>S.fixed.filter(f=>f.t===t&&fixVal(f,mk)).map(f=>`<li><button class="row" data-act="fixm" data-id="${esc(f.id)}"><span>${esc(f.n)}</span><span class="r">${eur(fixVal(f,mk))}</span></button></li>`).join('');
  $('#v-month').innerHTML=navH(mname(mk),'mnav')+`<ul class="list">${line('Einnahmen',eur(c.inc))}${line('Fixkosten','− '+eur(c.fix))}${line('<b>Zur Verfügung</b>',eur(c.av),col(c.av))}${line('Einkäufe','− '+eur(c.out))}${line('<b>Restbudget</b>',eur(c.rest),col(c.rest))}${sv?line('Davon aufs Sparbuch',eur(sv.a)):''}</ul>
  <h2>Einkäufe nach Kategorie</h2><ul class="list">${catList(c.it)}</ul>${c.out?'':empty('Noch keine Einkäufe.')}
  ${c.it.some(i=>i.t==='e')?`<h2>Zusätzliche Einnahmen</h2><ul class="list">${catList(c.it,'e')}</ul>`:''}
  <h2>Alle Einträge</h2><button class="btn" data-act="neu">Neuer Eintrag</button><p class="mut">Zum Ändern einen Eintrag antippen.</p><ul class="list">${[...c.it].sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:0).map(rowH).join('')}</ul>${c.it.length?'':empty('Noch keine Einträge.')}
  <h2>Feste Einnahmen</h2><p class="mut">Zum Ändern antippen.</p><ul class="list">${fx('e')}</ul><h2>Fixkosten</h2><p class="mut">Zum Ändern antippen.</p><ul class="list">${fx('a')}</ul><button class="btn sec" data-act="fixnew">Neuen Posten anlegen</button>`;
}
let ySel=null;
function yearChart(ks,cs){
  const W=343,H=230,L=46,T=12,B=200,c0=cur(),sw=(W-L)/12,bw=Math.min(18,sw-6);
  const max=Math.max(100000,...cs.map(c=>Math.max(c.inc,c.fix+c.out))),st=[50000,100000,200000,500000,1000000,2000000].find(s=>max/s<=4)||5000000,top=Math.max(max*1.04,Math.ceil(max/st-.5)*st);
  const Y=v=>B-(B-T)*v/top;let g='';
  for(let v=0;v<=top;v+=st)g+=`<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5dad7"/><text x="${L-6}" y="${Y(v)+5}" text-anchor="end">${(v/100).toLocaleString('de-DE')}</text>`;
  const cap=(x,y,h,f)=>{const r=Math.min(4,h);return h<=0?'':`<path fill="${f}" d="M${x} ${y+h}V${y+r}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}V${y+h}z"/>`};
  ks.forEach((k,i)=>{
    const c=cs[i],m=+k.slice(5)-1,x0=L+m*sw,x=x0+(sw-bw)/2,out=c.fix+c.out,r=c.inc-out,on=k===ySel;
    const hr=r>0?Y(out)-Y(c.inc):0,hb=B-Y(out);
    g+=`<g role="button" tabindex="0" data-act="ysel" data-k="${k}" aria-pressed="${on}" aria-label="${mname(k)}${k>c0?', geplant':''}: Einnahmen ${eur(c.inc)}, Ausgaben ${eur(out)}, Rest ${eur(r)}">
    <rect x="${x0}" y="0" width="${sw}" height="${H}" rx="6" fill="${on?'#e7f3ec':'transparent'}"/>
    <g opacity="${k>c0?.42:1}">${hr>3?`<rect x="${x}" y="${Y(out)}" width="${bw}" height="${hb}" fill="#eb6834"/>`+cap(x,Y(c.inc),hr-2,'#17693a'):cap(x,Y(out),hb,'#eb6834')}</g>
    <line x1="${x-2}" x2="${x+bw+2}" y1="${Y(c.inc)}" y2="${Y(c.inc)}" stroke="#000" stroke-width="3"/>
    <text x="${x0+sw/2}" y="${B+20}" text-anchor="middle" ${on?'font-weight="700"':''}>${MON[m][0]}</text></g>`});
  const s=ks.indexOf(ySel),c=cs[s],o=c.fix+c.out;
  return`<div class="box" id="y-box" aria-live="polite"><p><b>${mname(ySel)}</b>${ySel>c0?' (geplant, nur Fixkosten)':''}</p>
   <div class="kv"><span><i class="k1"></i>Einnahmen</span><b>${eur(c.inc)}</b></div><div class="kv"><span><i class="k2"></i>Ausgaben</span><b>${eur(o)}</b></div><div class="kv"><span><i class="k3"></i>Rest</span><b class="${col(c.inc-o)}">${eur(c.inc-o)}</b></div></div>
  <svg id="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Einnahmen, Ausgaben und Rest ${yk} je Monat">${g}</svg>
  <p class="mut">Tippe auf einen Monat, um die Zahlen zu sehen.${ks.some(k=>k>c0)?' Blasse Monate sind geplant: Dort sind erst die Fixkosten abgezogen.':''}</p>`;
}
function drawYear(){
  const c0=cur(),ks=MON.map((_,i)=>`${yk}-${pad(i+1)}`).filter(k=>k>=S.start),cs=ks.map(calc),sv=S.save.filter(s=>s.m.startsWith(yk)),now=cs.filter((_,i)=>ks[i]<=c0);
  if(!ks.includes(ySel))ySel=ks.includes(c0)?c0:ks[0];
  $('#v-year').innerHTML=navH(yk,'ynav')+yearChart(ks,cs)+(now.length?`<h2>Bis jetzt</h2><ul class="list">${line('Einnahmen',eur(sum(now,c=>c.inc)))}${line('Fixkosten',eur(sum(now,c=>c.fix)))}${line('Einkäufe',eur(sum(now,c=>c.out)))}${line('<b>Rest</b>',eur(sum(now,c=>c.rest)),col(sum(now,c=>c.rest)))}${line('Davon gespart',eur(sum(sv.filter(s=>s.ok),s=>s.a)))}</ul>`:'')+`
  <h2>Monat für Monat</h2><ul class="list">${ks.map((k,i)=>`<li><button class="row" data-act="gomonth" data-k="${k}"><span><b>${MON[+k.slice(5)-1]}</b>${k>c0?' (geplant)':''}<small>Einnahmen ${eur(cs[i].inc)}<br>Ausgaben ${eur(cs[i].fix+cs[i].out)}</small></span><span class="r ${col(cs[i].rest)}">${eur(cs[i].rest)}<small>Rest</small></span></button></li>`).join('')}</ul>
  ${now.length?`<h2>Einkäufe nach Kategorie</h2><ul class="list">${catList(now.flatMap(c=>c.it))}</ul>${sum(now,c=>c.out)?'':empty('Noch keine Einkäufe.')}
  ${now.some(c=>c.it.some(i=>i.t==='e'))?`<h2>Zusätzliche Einnahmen</h2><ul class="list">${catList(now.flatMap(c=>c.it),'e')}</ul>`:''}
  <h2>Sparbuch</h2><ul class="list">${sv.map(s=>`<li><button class="row" data-act="editsave" data-m="${s.m}"><span><b>Rest vom ${mname(s.m)}</b><small>${s.ok?'überwiesen':'noch nicht überwiesen'}</small></span><span class="r">${eur(s.a)}</span></button></li>`).join('')}</ul>${sv.length?'':empty('Noch nichts gespart.')}`:''}`;
}

/* Mehr */
function drawSet(){
  const k=cur(),fl=t=>S.fixed.filter(f=>f.t===t).map(f=>{const v=fixVal(f,k);return`<li><button class="row" data-act="fix" data-id="${esc(f.id)}"><span><b>${esc(f.n)}</b><small>${v?'':'in diesem Monat nichts'}${f.bis?(v?'':', ')+'bis '+mname(f.bis):''}</small></span><span class="r">${v?eur(v):'–'}</span></button></li>`}).join('');
  $('#v-set').innerHTML=`<h2 style="margin-top:0">Sicherung</h2><p class="mut">${S.backup?`Zuletzt am ${dshort(S.backup)} ${S.backup.slice(0,4)}.`:'Bisher keine Sicherung verschickt.'}</p>
  <button class="btn" data-act="backup">Sicherung${esc(to())} schicken</button><button class="btn sec" data-act="load">Sicherung laden</button>
  <label>Sicherung geht an<input id="s-to" maxlength="40" value="${esc(S.to||'')}" placeholder="Name"></label>
  <div class="lab">Erinnern</div>${chips('w',[['0','Jeden Monat'],['1','Jede Woche']],S.weekly?'1':'0')}
  <h2>Feste Einnahmen</h2><ul class="list">${fl('e')}</ul><h2>Fixkosten</h2><p class="mut">Zum Ändern antippen. Beträge für ${mname(k)}.</p><ul class="list">${fl('a')}</ul>
  <button class="btn sec" data-act="fixnew">Neuen Posten anlegen</button>
  <h2>Kategorien für Ausgaben</h2><ul class="list">${S.cats.map((c,i)=>`<li><button class="row" data-act="cat" data-i="${i}"><span>${esc(c)}</span><span>Ändern</span></button></li>`).join('')}</ul><button class="btn sec" data-act="cat" data-i="-1">Neue Kategorie</button>
  <h2>Kategorien für Einnahmen</h2><ul class="list">${incs().map((c,i)=>`<li><button class="row" data-act="cat" data-l="e" data-i="${i}"><span>${esc(c)}</span><span>Ändern</span></button></li>`).join('')}</ul><button class="btn sec" data-act="cat" data-l="e" data-i="-1">Neue Einnahme-Kategorie</button>`;
  $('#s-to').onchange=e=>change(()=>S.to=e.target.value.trim());
  $('#v-set [data-chips=w]').onclick=e=>{const b=e.target.closest('button');if(b)change(()=>S.weekly=b.dataset.val==='1')};
}
const D=$('#dlg');
function dialog(h){document.body.append($('#toast'));$('#toast').hidden=true;D.innerHTML=h;if(!D.open)D.showModal();D.scrollTop=0}
D.addEventListener('close',()=>document.body.append($('#toast')));
const closeBtn='<button class="btn sec" data-act="close">Abbrechen</button>';
function askYes(q,yes,fn){dialog(`<h2>${q}</h2><button class="btn" id="d-y">${yes}</button>${closeBtn}`);$('#d-y').onclick=()=>{D.close();fn()}}
function editItem(id){
  const i=S.items.find(x=>x.id===id);if(!i)return;
  dialog(`<h2>Eintrag ändern</h2>${formHtml(i)}<button class="btn" id="d-s">Speichern</button><button class="btn del" id="d-d">Löschen</button>${closeBtn}`);bindChips(D);
  $('#d-s').onclick=()=>{const x=readForm(D);if(x){D.close();change(()=>Object.assign(i,x),'Geändert',true)}};
  $('#d-d').onclick=()=>{D.close();change(()=>S.items=S.items.filter(x=>x!==i),'Gelöscht',true)};
}
function editFix(id,k=cur()){
  const f=S.fixed.find(x=>x.id===id)||{n:'',t:'a',v:{}},y=k.slice(0,4),vals=MON.map((_,i)=>fixVal(f,`${y}-${pad(i+1)}`));
  const c=vals[+k.slice(5)-1];
  dialog(`<h2>${id?'Posten ändern':'Neuer Posten'}</h2><label>Name<input id="f-n" maxlength="60" value="${esc(f.n)}"></label>${id?'':'<div class="lab">Art</div>'+chips('t',[['a','Fixkosten'],['e','Einnahme']],'a')+'<div data-cats></div>'}
  <h2 style="margin-top:20px">Jeden Monat gleich</h2><label>Betrag in Euro<input id="f-a" inputmode="decimal" value="${c?plain(c):''}"></label><label>Gilt ab<select id="f-m">${MON.map((m,i)=>`<option value="${i}" ${i===+k.slice(5)-1?'selected':''}>${m} ${y}</option>`).join('')}</select></label><button class="btn sec" id="f-go">In die Monate eintragen</button>
  <h2 style="margin-top:20px">Beträge ${y}</h2><p class="mut">Leer heißt: in dem Monat nichts.</p><div class="m12">${MON.map((m,i)=>`<label>${m}<input data-m="${i}" inputmode="decimal" value="${vals[i]?plain(vals[i]):''}"></label>`).join('')}</div>
  <label>Läuft bis (leer = unbefristet)<input id="f-b" type="month" value="${f.bis||''}"></label>
  <button class="btn" id="f-s">Speichern</button>${id?'<button class="btn del" id="f-d">Posten löschen</button>':''}${closeBtn}`);
  bindChips(D);const ins=[...D.querySelectorAll('[data-m]')];
  $('#f-go').onclick=()=>{const a=cents($('#f-a').value||'0');if(!(a>=0))return toast('Bitte einen Betrag eingeben.');ins.forEach((x,i)=>{if(i>=+$('#f-m').value)x.value=a?plain(a):''})};
  $('#f-s').onclick=()=>{
    const n=$('#f-n').value.trim(),v=ins.map(x=>x.value.trim()?cents(x.value):0),b=$('#f-b').value;
    if(!n)return toast('Bitte einen Namen eingeben.');if(v.some(x=>!(x>=0)))return toast('Ein Betrag ist nicht lesbar.');
    if(b&&!/^\d{4}-\d\d$/.test(b))return toast('„Läuft bis“ bitte so eingeben: 2028-02');
    const t=id?f.t:D.querySelector('[data-chips=t] [aria-pressed=true]').dataset.val;
    if(b)v.forEach((_,i)=>{if(`${y}-${pad(i+1)}`>b)v[i]=0});
    D.close();change(()=>{f.n=n;f.t=t;f.v[y]=v;if(b)f.bis=b;else delete f.bis;if(!id){f.id=uid();S.fixed.push(f)}},'Gespeichert',true)};
  if(id)$('#f-d').onclick=()=>askYes(`„${esc(f.n)}“ löschen? Auch vergangene Monate werden dann ohne diesen Posten gerechnet. Endet er nur, trage besser „Läuft bis“ ein.`,'Trotzdem löschen',()=>change(()=>S.fixed=S.fixed.filter(x=>x!==f),'Gelöscht',true));
}
function editFixMonth(id,k){
  const f=S.fixed.find(x=>x.id===id);if(!f)return;
  const y=k.slice(0,4),m=+k.slice(5)-1,year=n=>MON.map((_,i)=>fixVal(f,`${n}-${pad(i+1)}`));
  dialog(`<h2>${esc(f.n)}</h2><label>Betrag in Euro<input id="g-a" inputmode="decimal" value="${plain(fixVal(f,k))}"></label><p class="mut">0 heißt: in dem Monat nichts.</p>
  <button class="btn" id="g-1">Nur für ${mname(k)}</button><button class="btn" id="g-2">Ab ${mname(k)} dauerhaft</button><button class="btn sec" id="g-3">Alle Monate ansehen</button>${closeBtn}`);
  const go=all=>{
    const a=cents($('#g-a').value);if(!(a>=0))return toast('Bitte einen Betrag eingeben.');
    D.close();change(()=>{
      const n=String(+y+1),v=year(y),next=year(n);
      if(all){v.forEach((x,i)=>{if(i===m||(i>m&&x))v[i]=a});for(const z in f.v)if(z>y)f.v[z]=f.v[z].map(x=>x?a:0)}
      else{v[m]=a;if(m>8&&!f.v[n])f.v[n]=next} // einmalige Änderung am Jahresende soll nicht ins neue Jahr wirken
      f.v[y]=v},all?`Gilt ab ${mname(k)}`:`Nur für ${mname(k)} geändert`,true)};
  $('#g-1').onclick=()=>go(false);$('#g-2').onclick=()=>go(true);$('#g-3').onclick=()=>editFix(id,k);
}
function editCat(i,l){
  const ty=l==='e'?'e':'a',L=ty==='e'?[...incs()]:[...S.cats],put=()=>{if(ty==='e')S.inc=L;else S.cats=L},o=L[i];dialog(`<h2>${o?'Kategorie ändern':'Neue Kategorie'}</h2><label>Name<input id="c-n" maxlength="40" value="${esc(o||'')}"></label><button class="btn" id="c-s">Speichern</button>${o&&L.length>1?'<button class="btn del" id="c-d">Entfernen</button>':''}${closeBtn}`);
  $('#c-s').onclick=()=>{const n=$('#c-n').value.trim();if(!n)return;if(L.some((c,j)=>j!==i&&c.toLowerCase()===n.toLowerCase()))return toast('Diese Kategorie gibt es schon.');D.close();resetForm();change(()=>{if(o){L[i]=n;S.items.forEach(x=>{if(x.t===ty&&x.c===o)x.c=n})}else L.push(n);put()},'Gespeichert',true)};
  if($('#c-d'))$('#c-d').onclick=()=>{D.close();resetForm();change(()=>{L.splice(i,1);put()},'Entfernt. Alte Einträge bleiben erhalten.',true)};
}

/* Monatsende */
function closing(){
  if(!S||D.open)return;let k=S.start;const c=today().slice(0,7);
  while(k<c&&S.closed.includes(k))k=step(k,1);
  if(k>=c)return;
  const r=calc(k).rest,done=a=>{D.close();change(()=>{S.closed.push(k);if(a)S.save.push({m:k,a,ok:false})});setTimeout(closing,0)};
  const later='<button class="btn sec" data-act="close">Später fragen</button>';
  if(r<=0){dialog(`<h2>${mname(k)} ist vorbei</h2><p>${r<0?`Du hast <b class="neg">${eur(-r)}</b> mehr ausgegeben, als da war.`:'Es ist genau nichts übrig geblieben.'} Der neue Monat fängt frisch an.</p><button class="btn" id="k-n">In Ordnung</button>`);$('#k-n').onclick=()=>done(0);return}
  dialog(`<h2>${mname(k)} ist vorbei</h2><p>Es sind <b>${eur(r)}</b> übrig. Möchtest Du das Restbudget auf Dein Sparbuch überweisen?</p>
  <button class="btn" id="k-y">Ja, alles</button><button class="btn sec" id="k-o">Anderer Betrag</button><div id="k-b" hidden><label>Betrag in Euro<input id="k-a" inputmode="decimal"></label><button class="btn" id="k-s">Diesen Betrag nehmen</button></div><button class="btn sec" id="k-n">Nein</button>${later}`);
  $('#k-y').onclick=()=>done(r);$('#k-n').onclick=()=>done(0);$('#k-o').onclick=()=>{$('#k-b').hidden=false;$('#k-a').focus()};
  $('#k-s').onclick=()=>{const a=cents($('#k-a').value);if(!(a>0&&a<=r))return toast(`Bitte einen Betrag bis ${eur(r)} eingeben.`);done(a)};
}
function editSave(m){
  const s=S.save.find(x=>x.m===m);if(!s)return;
  dialog(`<h2>Sparbuch, ${mname(m)}</h2><label>Betrag in Euro<input id="k-a" inputmode="decimal" value="${plain(s.a)}"></label><button class="btn" id="k-s">Speichern</button><button class="btn del" id="k-d">Löschen</button>${closeBtn}`);
  $('#k-s').onclick=()=>{const a=cents($('#k-a').value);if(!(a>0))return toast('Bitte einen Betrag eingeben.');D.close();change(()=>s.a=a,'Geändert',true)};
  $('#k-d').onclick=()=>{D.close();change(()=>S.save=S.save.filter(x=>x!==s),'Gelöscht',true)};
}

/* Sicherung */
function csv(){
  const q=s=>{s=String(s);if(/^[=+\-@\t]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'},n=c=>plain(c),L=[];
  L.push(['Datum','Art','Kategorie','Wofür','Betrag'].map(q).join(';'));
  for(const i of [...S.items].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0))L.push([q(i.d.split('-').reverse().join('.')),q(i.t==='e'?'Einnahme':'Ausgabe'),q(i.c),q(i.n||''),n(i.a)].join(';'));
  L.push('',['Monat','Einnahmen','Fixkosten','Zur Verfügung','Einkäufe','Restbudget','Sparbuch'].map(q).join(';'));
  for(let k=S.start;k<=cur();k=step(k,1)){const c=calc(k);L.push([q(mname(k)),n(c.inc),n(c.fix),n(c.av),n(c.out),n(c.rest),n(S.save.find(s=>s.m===k)?.a||0)].join(';'))}
  return'\ufeff'+L.join('\r\n');
}
async function backup(){
  const t=today(),fs=[new File([JSON.stringify({...S,backup:t})],`Haushaltsbuch-Sicherung-${t}.txt`,{type:'text/plain'}),new File([csv()],`Haushaltsbuch-Liste-${t}.csv`,{type:'text/csv'})];
  const ok=()=>change(()=>S.backup=t,'Sicherung ist fertig.');
  let use=navigator.canShare?.({files:fs})?fs:navigator.canShare?.({files:[fs[0]]})?[fs[0]]:null;
  if(use)try{await navigator.share({files:use,title:'Haushaltsbuch Sicherung'});return ok()}catch(e){if(e.name==='AbortError')return toast('Die Sicherung wurde nicht verschickt.')}
  for(const f of fs){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);await new Promise(r=>setTimeout(r,400))}
  askYes('Die beiden Dateien liegen jetzt bei den Downloads. Bitte verschicke sie per WhatsApp oder Mail.','Ist verschickt',ok);
}
$('#file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;let o;try{o=JSON.parse((await f.text()).replace(/^\ufeff/,''))}catch{}
  if(!valid(o))return toast('Das ist keine Haushaltsbuch-Datei. Bitte die Datei mit der Endung .txt nehmen.');
  const go=()=>{const old=S;S=o;S.since=S.since||today();if(!store()){S=old;return}resetForm();mk=yk=null;view='home';draw();toast('Geladen.');navigator.storage?.persist?.();closing()};
  S?askYes(`Alles in der App durch diese Datei ersetzen? Sie enthält ${o.items.length} Einträge, in der App sind es ${S.items.length}.`,'Ja, ersetzen',go):go();
};

/* Klicks */
const act={load:()=>$('#file').click(),backup,cancel:resetForm,close:()=>D.close(),edit:d=>editItem(d.id),fix:d=>editFix(d.id),fixm:d=>editFixMonth(d.id,mk),fixnew:()=>editFix(),cat:d=>editCat(+d.i,d.l),editsave:d=>editSave(d.m),
 saved:d=>change(()=>S.save.find(s=>s.m===d.m).ok=true,'Super, als gespart vermerkt.',true),
 checkfix:()=>{view='set';change(()=>S.checked=cur().slice(0,4));scrollTo(0,0)},
 mnav:d=>{const n=step(mk,+d.n);if(n>=S.start){mk=n;draw()}},ynav:d=>{const n=String(+yk+ +d.n);if(n>=S.start.slice(0,4)){yk=n;draw()}},
 ysel:d=>{ySel=d.k;drawYear();$(`#chart [data-k="${d.k}"]`).focus({preventScroll:true})},
 neu:()=>{const k=mk;view='home';resetForm();draw();if(k!==today().slice(0,7))touched.d=1;showForm({d:k===today().slice(0,7)?today():k+'-01'});scrollTo(0,0);$('#form [name=a]').focus()},
 gomonth:d=>{mk=d.k;view='month';draw();scrollTo(0,0)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b){e.preventDefault();act[b.dataset.act](b.dataset)}});
document.addEventListener('keydown',e=>{const g=e.target.closest?.('#chart [data-k]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();act.ysel(g.dataset)}});
document.querySelector('nav').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.v;if(view==='month')mk=cur();if(view==='year')yk=cur().slice(0,4);draw();scrollTo(0,0)}};
const kb=()=>document.body.classList.toggle('kb',!!window.visualViewport&&innerHeight-visualViewport.height>150);
window.visualViewport?.addEventListener('resize',kb);
let day=today();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&day!==today()){day=today();draw();closing()}});
window.addEventListener('storage',e=>{if(e.key===KEY){load();draw()}});
load();draw();closing();
if('serviceWorker'in navigator&&location.protocol==='https:'||location.hostname==='localhost'){
  const sw=navigator.serviceWorker;
  if(sw){
    const had=!!sw.controller;let fresh=false;
    const swap=()=>{if(fresh&&$('#form').hidden&&!D.open&&!$('#say').value)location.reload()}; // nie mitten in einer Eingabe
    sw.addEventListener('controllerchange',()=>{if(had){fresh=true;swap()}});
    sw.register('sw.js',{updateViaCache:'none'}).then(g=>document.addEventListener('visibilitychange',()=>{if(!document.hidden){swap();g.update().catch(()=>{})}})).catch(()=>{});
  }
}
