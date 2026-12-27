'use strict';
/* Kontor CRM: alle Daten liegen im localStorage dieses Browsers. */
const KEY = 'kontor-v1';
const STAGES = [['neu', 'Neu', 10], ['qualifiziert', 'Qualifiziert', 25], ['termin', 'Termin', 40],
  ['angebot', 'Angebot', 60], ['verhandlung', 'Verhandlung', 80], ['gewonnen', 'Gewonnen', 100], ['verloren', 'Verloren', 0]];
const STATUS = [['lead', 'Lead'], ['interessent', 'Interessent'], ['kunde', 'Kunde'], ['ehemalig', 'Ehemaliger Kunde']];
const SOURCES = ['Empfehlung', 'Website', 'Veranstaltung', 'Social Media', 'Kaltakquise', 'Sonstiges'].map(x => [x, x]);
const KINDS = [['notiz', 'Notiz'], ['anruf', 'Anruf'], ['email', 'E-Mail'], ['termin', 'Termin']];
const PAGES = [['start', 'Übersicht'], ['kontakte', 'Kontakte'], ['firmen', 'Firmen'], ['deals', 'Deals'],
  ['aufgaben', 'Aufgaben'], ['vorlagen', 'Vorlagen'], ['daten', 'Daten']];
const TYPES = ['contacts', 'companies', 'deals', 'tasks', 'activities', 'templates'];

// [Schlüssel, Bezeichnung, Feldart, Auswahl, Pflicht]
const FORMS = {
  contacts: { one: 'Kontakt', fields: [['first', 'Vorname', 'text', 0, 1], ['last', 'Nachname', 'text'], ['email', 'E-Mail', 'email'],
    ['phone', 'Telefon', 'tel'], ['company', 'Firma', 'ref', 'companies'], ['job', 'Position', 'text'],
    ['status', 'Status', 'select', STATUS], ['source', 'Quelle', 'select', SOURCES], ['note', 'Bemerkung', 'area']] },
  companies: { one: 'Firma', fields: [['name', 'Name', 'text', 0, 1], ['industry', 'Branche', 'text'], ['web', 'Website', 'text'],
    ['phone', 'Telefon', 'tel'], ['city', 'Ort', 'text'], ['size', 'Mitarbeiterzahl', 'number'], ['note', 'Bemerkung', 'area']] },
  deals: { one: 'Deal', fields: [['name', 'Bezeichnung', 'text', 0, 1], ['amount', 'Wert in Euro', 'number'], ['stage', 'Phase', 'select', STAGES],
    ['due', 'Abschluss erwartet am', 'date'], ['contact', 'Kontakt', 'ref', 'contacts'], ['company', 'Firma', 'ref', 'companies']] },
  tasks: { one: 'Aufgabe', fields: [['title', 'Aufgabe', 'text', 0, 1], ['due', 'Fällig am', 'date'], ['contact', 'Kontakt', 'ref', 'contacts']] },
  templates: { one: 'Vorlage', fields: [['name', 'Name der Vorlage', 'text', 0, 1], ['subject', 'Betreff', 'text', 0, 1], ['body', 'Text', 'area', 0, 1]] }
};

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const date = s => /^\d{4}-\d\d-\d\d/.test(s) ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '';
const euro = n => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const label = (list, k) => (list.find(x => x[0] === k) || ['', ''])[1];
const sum = list => list.reduce((a, d) => a + d.amount, 0);
const isOpen = d => d.stage !== 'gewonnen' && d.stage !== 'verloren';
const byId = (type, id) => S[type].find(x => x.id === id);
const nameOf = c => c ? `${c.first} ${c.last}`.trim() : '';

/* ---------- Daten ---------- */
function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !TYPES.every(t => Array.isArray(raw[t]))) throw new Error('Format');
  const out = { sample: !!raw.sample };
  for (const t of TYPES) {
    out[t] = raw[t].filter(x => x && typeof x === 'object').map(x => {
      const o = {};
      for (const [k, v] of Object.entries(x)) if (['string', 'number', 'boolean'].includes(typeof v)) o[k] = v;
      o.id = String(o.id || uid()).replace(/[^\w]/g, '') || uid();
      for (const f of FORMS[t]?.fields || []) if (f[2] !== 'number') o[f[0]] = String(o[f[0]] ?? '');
      return o;
    });
  }
  for (const d of out.deals) { d.amount = Number(d.amount) || 0; if (!label(STAGES, d.stage)) d.stage = 'neu'; d.closed = String(d.closed || ''); }
  for (const c of out.contacts) if (!label(STATUS, c.status)) c.status = 'lead';
  for (const a of out.activities) { a.at = String(a.at || ''); a.contact = String(a.contact || ''); }
  return out;
}

const blank = () => ({ sample: false, contacts: [], companies: [], deals: [], tasks: [], activities: [], templates: samples().templates });

function samples() {
  const month = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return iso(d); };
  const C = (id, first, last, company, job, status, source) => ({ id, first, last, company, job, status, source,
    email: `${first}.${last}@example.com`.toLowerCase(), phone: '', note: '', created: day(-20) });
  const F = (id, name, industry, city, size) => ({ id, name, industry, city, size, web: '', phone: '', note: '' });
  const D = (id, name, amount, stage, due, contact, company, closed = '') => ({ id, name, amount, stage, due, contact, company, closed });
  const T = (id, title, due, contact, done = false) => ({ id, title, due, contact, done });
  const A = (id, contact, kind, text, n) => ({ id, contact, kind, text, at: day(n) + 'T10:15' });
  return normalize({ sample: true,
    companies: [F('f1', 'Tischlerei Brandt', 'Handwerk', 'Hannover', 14), F('f2', 'Nordlicht Optik', 'Einzelhandel', 'Kiel', 9),
      F('f3', 'Weber Haustechnik', 'Handwerk', 'Kassel', 32), F('f4', 'Lindenhof Catering', 'Gastronomie', 'Leipzig', 21)],
    contacts: [C('k1', 'Jonas', 'Brandt', 'f1', 'Inhaber', 'interessent', 'Empfehlung'), C('k2', 'Miriam', 'Olsen', 'f2', 'Geschäftsführung', 'kunde', 'Website'),
      C('k3', 'Stefan', 'Weber', 'f3', 'Inhaber', 'interessent', 'Veranstaltung'), C('k4', 'Aylin', 'Kaya', 'f4', 'Betriebsleitung', 'lead', 'Social Media'),
      C('k5', 'Petra', 'Lorenz', 'f3', 'Buchhaltung', 'lead', 'Empfehlung'), C('k6', 'Tim', 'Reuter', '', 'Selbstständig', 'kunde', 'Website')],
    deals: [D('d1', 'Strategieworkshop', 4800, 'angebot', day(9), 'k1', 'f1'), D('d2', 'Jahresbegleitung', 18000, 'verhandlung', day(16), 'k3', 'f3'),
      D('d3', 'Teamtraining', 3200, 'termin', day(24), 'k4', 'f4'), D('d4', 'Führungskräfteprogramm', 9600, 'qualifiziert', day(40), 'k5', 'f3'),
      D('d5', 'Kennenlernpaket', 900, 'neu', day(-2), 'k4', 'f4'), D('d6', 'Verkaufstraining', 5400, 'gewonnen', month(0), 'k2', 'f2', month(0)),
      D('d7', 'Einzelcoaching', 2400, 'gewonnen', month(1), 'k6', '', month(1)), D('d8', 'Teamworkshop', 3900, 'gewonnen', month(3), 'k2', 'f2', month(3)),
      D('d9', 'Prozessberatung', 7000, 'verloren', month(2), 'k5', 'f3', month(2))],
    tasks: [T('t1', 'Angebot nachfassen', day(-1), 'k1'), T('t2', 'Vertragsentwurf besprechen', day(0), 'k3'),
      T('t3', 'Unterlagen fürs Teamtraining senden', day(3), 'k4'), T('t4', 'Bedarf telefonisch klären', day(6), 'k5'), T('t5', 'Rechnung verschickt', day(-4), 'k2', true)],
    activities: [A('a1', 'k3', 'termin', 'Umfang der Jahresbegleitung besprochen. Entscheidung fällt nach dem nächsten Gespräch.', -2),
      A('a2', 'k1', 'email', 'Angebot zum Strategieworkshop verschickt.', -5), A('a3', 'k4', 'anruf', 'Interesse an einem Training für das Serviceteam.', -6),
      A('a4', 'k2', 'notiz', 'Wünscht im Frühjahr ein Auffrischungstraining.', -9)],
    templates: [{ id: 'v1', name: 'Angebot nachfassen', subject: 'Dein Angebot', body: 'Hallo {vorname},\n\nkonntest Du schon einen Blick auf das Angebot werfen? Wenn Fragen offen sind, klären wir sie gern in einem kurzen Telefonat.\n\nViele Grüße' },
      { id: 'v2', name: 'Termin vorschlagen', subject: 'Termin mit {firma}', body: 'Hallo {vorname},\n\nich möchte gern mehr über Euer Vorhaben erfahren. Welcher Tag passt Dir in der kommenden Woche für ein Gespräch?\n\nViele Grüße' }]
  });
}

let S, undoState = null, toastTimer, storageOk = true;
function load() {
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { storageOk = false; }
  if (!text) return samples();
  try { return normalize(JSON.parse(text)); }
  catch { try { localStorage.setItem(KEY + '-defekt', text); } catch {} return samples(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; }
}
function commit(message, undo = null) {
  save(); render(); undoState = undo;
  toast(storageOk ? message : 'Nicht dauerhaft gespeichert: Der Browser blockiert den Speicher.');
}
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').innerHTML = `<span>${esc(message)}</span>${undoState ? '<button data-act="undo">Rückgängig</button>' : ''}`;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; undoState = null; }, undoState ? 9000 : 3500);
}

/* ---------- Ansichten ---------- */
const ui = { contacts: { q: '', f: '', sort: 'name', dir: 1 }, companies: { q: '', f: '', sort: 'name', dir: 1 } };
const link = (type, id) => {
  const o = byId(type, id);
  return o ? `<a href="#${type === 'contacts' ? 'kontakt' : 'firma'}-${esc(id)}">${esc(type === 'contacts' ? nameOf(o) : o.name)}</a>` : '';
};
const newBtn = (type, text, extra = '') => `<button class="gold" data-act="new" data-type="${type}" ${extra}>${text}</button>`;
const empty = text => `<p class="empty">${text}</p>`;
const head = (title, sub, buttons = '') => `<div class="head"><div><h1>${title}</h1><p class="mute">${sub}</p></div><div class="row">${buttons}</div></div>`;
const options = (list, value) => list.map(o => `<option value="${esc(o[0])}"${o[0] === value ? ' selected' : ''}>${esc(o[1])}</option>`).join('');

function taskRow(t) {
  const late = !t.done && t.due && t.due < day(0);
  return `<div class="task${t.done ? ' done' : ''}"><label><input type="checkbox" data-task="${esc(t.id)}" aria-label="${esc(t.title)} erledigt"${t.done ? ' checked' : ''}></label>
    <div><p>${esc(t.title)}</p><small>${t.due ? `<span class="${late ? 'late' : ''}">${late ? 'Überfällig seit' : 'Fällig am'} ${date(t.due)}</span>` : 'Ohne Termin'} ${link('contacts', t.contact)}</small></div>
    <button class="plain" data-act="edit" data-type="tasks" data-id="${esc(t.id)}">Bearbeiten</button></div>`;
}
const sortTasks = list => [...list].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));

function viewStart() {
  const open = S.deals.filter(isOpen), won = S.deals.filter(d => d.stage === 'gewonnen'), lost = S.deals.filter(d => d.stage === 'verloren');
  const stages = STAGES.slice(0, 5).map(s => [...s, sum(open.filter(d => d.stage === s[0]))]);
  const max = Math.max(1, ...stages.map(s => s[3]));
  const months = [5, 4, 3, 2, 1, 0].map(n => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n);
    return [d.toLocaleDateString('de-DE', { month: 'short' }), sum(won.filter(x => x.closed.slice(0, 7) === iso(d).slice(0, 7)))];
  });
  const mMax = Math.max(1, ...months.map(m => m[1]));
  const forecast = open.reduce((a, d) => a + d.amount * STAGES.find(s => s[0] === d.stage)[2] / 100, 0);
  const due = sortTasks(S.tasks.filter(t => !t.done)).slice(0, 5);
  const acts = [...S.activities].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  const sources = SOURCES.map(([s]) => [s, S.contacts.filter(c => c.source === s).length]).filter(s => s[1]).sort((a, b) => b[1] - a[1]);
  return `<div class="hero"><div><h1>${euro(sum(open))} in offenen Deals</h1><p>${open.length} offene Deals nach Phase</p>
    <div class="bars">${stages.map(s => `<a class="bar" href="#deals"><span>${s[1]}</span><span><i style="width:${s[3] / max * 100}%"></i></span><span>${euro(s[3])}</span></a>`).join('')}</div></div></div>
  <div class="wrap"><div class="kpis">
    <div><strong>${euro(forecast)}</strong><small>Prognose, gewichtet nach Phase</small></div>
    <div><strong>${euro(months[5][1])}</strong><small>gewonnen in diesem Monat</small></div>
    <div><strong>${won.length + lost.length ? Math.round(won.length / (won.length + lost.length) * 100) + ' %' : 'Noch offen'}</strong><small>Abschlussquote (${won.length} von ${won.length + lost.length})</small></div>
    <div><strong>${S.contacts.length}</strong><small>Kontakte, davon ${S.contacts.filter(c => c.status === 'kunde').length} Kunden</small></div></div>
  <div class="cols">
    <section><h2>Nächste Aufgaben</h2>${due.map(taskRow).join('') || empty('Keine offenen Aufgaben.')}<p><a href="#aufgaben">Alle Aufgaben</a></p></section>
    <section><h2>Gewonnene Deals, letzte sechs Monate</h2><div class="months">${months.map(m => `<div>${m[1] ? euro(m[1]) : ''}<i style="height:${m[1] / mMax * 140}px"></i>${m[0]}</div>`).join('')}</div></section>
    <section><h2>Letzte Aktivitäten</h2>${acts.map(a => `<div class="act"><small>${label(KINDS, a.kind) || 'Verlauf'}, ${date(a.at)}, ${link('contacts', a.contact)}</small><p>${esc(a.text)}</p></div>`).join('') || empty('Noch keine Aktivitäten.')}</section>
    <section><h2>Woher Deine Kontakte kommen</h2>${sources.map(s => `<div class="item"><span>${esc(s[0])}</span><strong>${s[1]}</strong></div>`).join('') || empty('Noch keine Kontakte.')}</section>
  </div></div>`;
}

const LISTS = {
  contacts: { title: 'Kontakte', cols: [['name', 'Name'], ['company', 'Firma'], ['email', 'E-Mail'], ['status', 'Status'], ['source', 'Quelle']],
    val: (c, k) => k === 'name' ? nameOf(c) : k === 'company' ? byId('companies', c.company)?.name || '' : k === 'status' ? label(STATUS, c.status) : c[k],
    cell: (c, k, v) => k === 'name' ? link('contacts', c.id) : k === 'company' ? link('companies', c.company) : k === 'status' ? `<span class="tag ${c.status}">${v}</span>` : esc(v),
    filter: () => STATUS, filterKey: 'status', all: 'Jeder Status' },
  companies: { title: 'Firmen', cols: [['name', 'Name'], ['industry', 'Branche'], ['city', 'Ort'], ['people', 'Kontakte'], ['open', 'Offene Deals']],
    val: (f, k) => k === 'people' ? S.contacts.filter(c => c.company === f.id).length : k === 'open' ? sum(S.deals.filter(d => d.company === f.id && isOpen(d))) : f[k],
    cell: (f, k, v) => k === 'name' ? link('companies', f.id) : k === 'open' ? euro(v) : esc(v),
    filter: () => [...new Set(S.companies.map(f => f.industry).filter(Boolean))].sort().map(x => [x, x]), filterKey: 'industry', all: 'Jede Branche' }
};
function listRows(type) {
  const L = LISTS[type], u = ui[type], q = u.q.trim().toLowerCase();
  return S[type].filter(o => (!u.f || o[L.filterKey] === u.f) &&
    (!q || [...L.cols.map(c => L.val(o, c[0])), o.phone, o.note, o.job].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => { const x = L.val(a, u.sort), y = L.val(b, u.sort); return u.dir * (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'de')); });
}
function listTable(type) {
  const L = LISTS[type], u = ui[type], rows = listRows(type);
  if (!rows.length) return empty(S[type].length ? 'Kein Treffer. Ändere die Suche oder den Filter.' : 'Noch nichts angelegt.');
  return `<table><thead><tr>${L.cols.map(c => `<th aria-sort="${u.sort === c[0] ? (u.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-act="sort" data-type="${type}" data-key="${c[0]}">${c[1]}${u.sort === c[0] ? (u.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
    <tbody>${rows.map(o => `<tr>${L.cols.map(c => `<td data-l="${c[1]}"><span>${L.cell(o, c[0], L.val(o, c[0]))}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function viewList(type) {
  const L = LISTS[type], u = ui[type], filters = L.filter();
  if (!filters.some(f => f[0] === u.f)) u.f = '';
  return `<div class="wrap">${head(L.title, `${S[type].length} insgesamt`, (type === 'contacts' ? '<button data-act="csvin">CSV importieren</button><button data-act="csvout">CSV exportieren</button>' : '') + newBtn(type, FORMS[type].one + ' anlegen'))}
    <div class="tools"><input type="search" id="q" data-type="${type}" value="${esc(u.q)}" placeholder="Suchen" aria-label="${L.title} durchsuchen">
    <select id="f" data-type="${type}" aria-label="Filter"><option value="">${L.all}</option>${options(filters, u.f)}</select></div><div id="list">${listTable(type)}</div></div>`;
}

const dealItem = d => `<div class="item"><button class="plain" data-act="edit" data-type="deals" data-id="${esc(d.id)}" style="white-space:normal;text-align:left;padding:0">${esc(d.name)}</button><span class="mute">${euro(d.amount)}<br>${label(STAGES, d.stage)}</span></div>`;
function facts(type, o) {
  return `<dl>${FORMS[type].fields.filter(f => o[f[0]]).map(f => {
    const v = o[f[0]]; let h = esc(f[2] === 'select' ? label(f[3], v) : v);
    if (f[2] === 'ref') h = link(f[3], v);
    if (f[2] === 'email') h = `<a href="mailto:${esc(encodeURIComponent(v).replace('%40', '@'))}">${h}</a>`;
    if (f[2] === 'tel') h = `<a href="tel:${esc(v.replace(/[^\d+]/g, ''))}">${h}</a>`;
    if (f[0] === 'web') h = `<a href="${esc(/^https?:\/\//i.test(v) ? v : 'https://' + v)}" target="_blank" rel="noopener">${h}</a>`;
    return h ? `<div><dt>${f[1]}</dt><dd>${h}</dd></div>` : '';
  }).join('')}</dl>`;
}
function viewContact(c) {
  const deals = S.deals.filter(d => d.contact === c.id), tasks = sortTasks(S.tasks.filter(t => t.contact === c.id && !t.done));
  const acts = S.activities.filter(a => a.contact === c.id).sort((a, b) => b.at.localeCompare(a.at));
  return `<div class="wrap"><p><a href="#kontakte">Alle Kontakte</a></p>${head(esc(nameOf(c)), `<span class="tag ${c.status}">${label(STATUS, c.status)}</span>`,
    `<button data-act="mail" data-id="${esc(c.id)}">E-Mail aus Vorlage</button><button data-act="edit" data-type="contacts" data-id="${esc(c.id)}">Bearbeiten</button>`)}
  <div class="detail"><aside>${facts('contacts', c)}
    <section><h2>Deals</h2>${deals.map(dealItem).join('')}<button data-act="new" data-type="deals" data-contact="${esc(c.id)}">Deal anlegen</button></section>
    <section><h2>Offene Aufgaben</h2>${tasks.map(taskRow).join('')}<button style="margin-top:8px" data-act="new" data-type="tasks" data-contact="${esc(c.id)}">Aufgabe anlegen</button></section></aside>
  <section><h2 style="margin-bottom:12px">Verlauf</h2><form class="log" id="logform" data-id="${esc(c.id)}"><textarea id="logtext" required aria-label="Was ist passiert?" placeholder="Was ist passiert?"></textarea>
    <div class="row"><select id="logkind" aria-label="Art">${options(KINDS, 'notiz')}</select><button class="gold">Eintragen</button></div></form>
    ${acts.map(a => `<div class="act"><div class="row"><small>${label(KINDS, a.kind) || 'Verlauf'}, ${date(a.at)}, ${esc(a.at.slice(11, 16))} Uhr</small><button class="plain" data-act="del" data-type="activities" data-id="${esc(a.id)}">Löschen</button></div><p>${esc(a.text)}</p></div>`).join('') || empty('Noch kein Eintrag.')}</section></div></div>`;
}
function viewCompany(f) {
  const people = S.contacts.filter(c => c.company === f.id), deals = S.deals.filter(d => d.company === f.id);
  return `<div class="wrap"><p><a href="#firmen">Alle Firmen</a></p>${head(esc(f.name), `${euro(sum(deals.filter(d => d.stage === 'gewonnen')))} gewonnen, ${euro(sum(deals.filter(isOpen)))} offen`,
    `<button data-act="edit" data-type="companies" data-id="${esc(f.id)}">Bearbeiten</button>`)}
  <div class="detail"><aside>${facts('companies', f)}</aside><div class="cols"><section><h2>Kontakte</h2>${people.map(c => `<div class="item">${link('contacts', c.id)}<span class="mute">${esc(c.job)}</span></div>`).join('')}<button data-act="new" data-type="contacts" data-company="${esc(f.id)}">Kontakt anlegen</button></section>
  <section><h2>Deals</h2>${deals.map(dealItem).join('')}<button data-act="new" data-type="deals" data-company="${esc(f.id)}">Deal anlegen</button></section></div></div></div>`;
}
function viewDeals() {
  return `<div class="wrap">${head('Deals', 'Ziehe eine Karte in die nächste Phase oder wähle die Phase auf der Karte.', newBtn('deals', 'Deal anlegen'))}
  <div class="board">${STAGES.map(([k, n]) => {
    const list = S.deals.filter(d => d.stage === k).sort((a, b) => k === 'gewonnen' || k === 'verloren' ? b.closed.localeCompare(a.closed) : (a.due || '9999').localeCompare(b.due || '9999'));
    return `<section class="lane" data-stage="${k}"><header><h2>${n}</h2><small>${list.length} ${list.length === 1 ? 'Deal' : 'Deals'}, ${euro(sum(list))}</small></header>${list.map(d => `<article class="deal" draggable="true" data-id="${esc(d.id)}">
      <button class="open" data-act="edit" data-type="deals" data-id="${esc(d.id)}">${esc(d.name)}</button><strong>${euro(d.amount)}</strong><p>${link('contacts', d.contact) || link('companies', d.company)}</p>
      ${isOpen(d) ? (d.due ? `<p class="${d.due < day(0) ? 'late' : ''}">Abschluss ${date(d.due)}</p>` : '') : `<p>Abgeschlossen ${date(d.closed)}</p>`}
      <select data-move="${esc(d.id)}" aria-label="Phase von ${esc(d.name)}">${options(STAGES, k)}</select></article>`).join('')}</section>`;
  }).join('')}</div></div>`;
}
function viewTasks() {
  const now = day(0), open = sortTasks(S.tasks.filter(t => !t.done));
  const groups = [['Überfällig', open.filter(t => t.due && t.due < now)], ['Heute', open.filter(t => t.due === now)],
    ['Später', open.filter(t => !t.due || t.due > now)], ['Erledigt', sortTasks(S.tasks.filter(t => t.done)).reverse()]].filter(g => g[1].length);
  return `<div class="wrap">${head('Aufgaben', `${open.length} offen`, newBtn('tasks', 'Aufgabe anlegen'))}${groups.map(g => `<section class="group"><h2>${g[0]}</h2>${g[1].map(taskRow).join('')}</section>`).join('') || empty('Noch keine Aufgaben.')}</div>`;
}
function viewTemplates() {
  return `<div class="wrap">${head('E-Mail-Vorlagen', 'Platzhalter: {vorname}, {nachname} und {firma}. Einsetzen kannst Du eine Vorlage direkt beim Kontakt.', newBtn('templates', 'Vorlage anlegen'))}
  ${S.templates.map(t => `<article class="tpl"><h2>${esc(t.name)}</h2><small>Betreff: ${esc(t.subject)}</small><p>${esc(t.body)}</p><button data-act="edit" data-type="templates" data-id="${esc(t.id)}">Bearbeiten</button></article>`).join('') || empty('Noch keine Vorlagen.')}</div>`;
}
function viewData() {
  return `<div class="wrap">${head('Daten', 'Alles liegt nur in diesem Browser auf diesem Gerät. Sichere es regelmäßig als Datei.')}
  <div class="cols"><section><h2>Sicherung</h2><p>Die Datei enthält alle Kontakte, Firmen, Deals, Aufgaben, Aktivitäten und Vorlagen. Beim Einlesen ersetzt sie den aktuellen Stand.</p><br><div class="row"><button class="gold" data-act="backup">Sicherung speichern</button><button data-act="restore">Sicherung einlesen</button></div></section>
  <section><h2>Neu beginnen</h2><p>Leert das CRM. Die E-Mail-Vorlagen werden auf die beiden mitgelieferten zurückgesetzt.</p><br><div class="row"><button class="danger" data-act="clear">Alle Daten löschen</button><button data-act="demo">Beispieldaten laden</button></div></section>
  <section><h2>Kontakte aus einer CSV-Datei</h2><p>Erkannt werden die Spalten Vorname, Nachname, E-Mail, Telefon, Firma, Position, Status, Quelle und Bemerkung. Kontakte mit bereits vorhandener E-Mail-Adresse werden übersprungen.</p><br><button data-act="csvin">CSV importieren</button></section></div></div>`;
}

function render() {
  const hash = location.hash.slice(1), m = /^(kontakt|firma)-(\w+)$/.exec(hash);
  let page = PAGES.some(p => p[0] === hash) ? hash : 'start', html;
  if (m) {
    const o = byId(m[1] === 'kontakt' ? 'contacts' : 'companies', m[2]);
    page = m[1] === 'kontakt' ? 'kontakte' : 'firmen';
    if (o) html = m[1] === 'kontakt' ? viewContact(o) : viewCompany(o);
  }
  html ??= { start: viewStart, kontakte: () => viewList('contacts'), firmen: () => viewList('companies'), deals: viewDeals, aufgaben: viewTasks, vorlagen: viewTemplates, daten: viewData }[page]();
  const late = S.tasks.filter(t => !t.done && t.due && t.due <= day(0)).length;
  $('nav').innerHTML = PAGES.map(p => `<a href="#${p[0]}"${p[0] === page ? ' aria-current="page"' : ''}>${p[1]}${p[0] === 'aufgaben' && late ? `<b aria-label="${late} fällig">${late}</b>` : ''}</a>`).join('');
  const draft = $('logtext')?.value, draftId = $('logform')?.dataset.id, scroll = document.querySelector('.board')?.scrollLeft;
  $('main').innerHTML = (S.sample ? '<div class="note"><span>Du siehst erfundene Beispieldaten.</span><button class="plain" data-act="clear">Leeren und selbst beginnen</button></div>' : '') + html;
  if (draft && $('logform')?.dataset.id === draftId) $('logtext').value = draft;
  if (scroll && document.querySelector('.board')) document.querySelector('.board').scrollLeft = scroll;
}

/* ---------- Dialoge ---------- */
function openForm(type, id, preset = {}) {
  const F = FORMS[type], o = id ? byId(type, id) : { status: 'lead', stage: 'neu', source: 'Empfehlung', ...preset };
  if (!o) return;
  const field = ([k, l, kind, opt, req]) => {
    const a = `id="in-${k}" name="${k}"${req ? ' required' : ''}`, v = o[k] ?? '';
    let h;
    if (kind === 'area') h = `<textarea ${a} rows="${type === 'templates' ? 8 : 3}">${esc(v)}</textarea>`;
    else if (kind === 'select') h = `<select ${a}>${options(opt.some(x => x[0] === v) ? opt : [[v, v || 'Keine Angabe'], ...opt], v)}</select>`;
    else if (kind === 'ref') h = `<select ${a}><option value="">Keine Zuordnung</option>${options(S[opt].map(x => [x.id, opt === 'contacts' ? nameOf(x) : x.name]).sort((x, y) => x[1].localeCompare(y[1], 'de')), v)}</select>`;
    else h = `<input ${a} type="${kind}" value="${esc(v)}"${kind === 'number' ? ` min="0" step="${k === 'amount' ? '0.01' : '1'}"` : ''}>`;
    return `<label class="${kind === 'area' || k === 'title' ? 'wide' : ''}">${l}${req ? ' (Pflicht)' : ''}${h}</label>`;
  };
  $('dlg').innerHTML = `<form id="editform" data-type="${type}" data-id="${esc(id || '')}"><h2 id="dlgtitle">${F.one} ${id ? 'bearbeiten' : 'anlegen'}</h2><div class="fields">${F.fields.map(field).join('')}</div>
    <div class="row"><button class="gold">Speichern</button><button type="button" data-act="close">Abbrechen</button>${id ? `<button type="button" class="plain danger" data-act="del" data-type="${type}" data-id="${esc(id)}">Löschen</button>` : ''}</div></form>`;
  $('dlg').showModal();
}
function setStage(d, stage) {
  const old = d.stage;
  if (old === stage) return;
  d.stage = stage;
  d.closed = isOpen(d) ? '' : day(0);
  const c = byId('contacts', d.contact);
  if (!c) return;
  if (stage === 'gewonnen') c.status = 'kunde';
  if (old) S.activities.push({ id: uid(), contact: c.id, kind: 'system', at: stamp(), text: `Deal „${d.name}“: ${label(STAGES, old)} → ${label(STAGES, stage)}` });
}
const stamp = () => { const d = new Date(); return `${iso(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function saveForm(form) {
  const { type, id } = form.dataset, v = Object.fromEntries(new FormData(form));
  for (const f of FORMS[type].fields) {
    v[f[0]] = v[f[0]].trim();
    if (f[4] && !v[f[0]]) { $('in-' + f[0]).value = ''; form.reportValidity(); return; }
    if (f[2] === 'number') v[f[0]] = f[0] === 'amount' || v[f[0]] ? Number(v[f[0]]) || 0 : '';
  }
  let o = id && byId(type, id);
  if (!o) { o = { id: uid(), created: day(0) }; if (type === 'deals') Object.assign(o, { stage: '', closed: '' }); if (type === 'tasks') o.done = false; S[type].push(o); }
  const stage = v.stage; delete v.stage;
  if (type === 'deals' && !v.company && !id) v.company = byId('contacts', v.contact)?.company || '';
  Object.assign(o, v);
  if (type === 'deals') setStage(o, stage);
  $('dlg').close();
  commit(`${FORMS[type].one} gespeichert`);
}
function remove(type, id) {
  const before = JSON.stringify(S);
  S[type] = S[type].filter(x => x.id !== id);
  if (type === 'contacts') {
    S.activities = S.activities.filter(a => a.contact !== id);
    for (const x of [...S.deals, ...S.tasks]) if (x.contact === id) x.contact = '';
  }
  if (type === 'companies') for (const x of [...S.deals, ...S.contacts]) if (x.company === id) x.company = '';
  if ($('dlg').open) $('dlg').close();
  commit(`${FORMS[type]?.one || 'Eintrag'} gelöscht`, before);
}
function replaceAll(data, message) { const before = JSON.stringify(S); S = data; commit(message, before); }

function fillTemplate(text, c) {
  const values = { vorname: c.first, nachname: c.last, firma: byId('companies', c.company)?.name || '' };
  return text.replace(/\{(vorname|nachname|firma)\}/g, (_, k) => values[k]);
}
function openMail(id) {
  const c = byId('contacts', id);
  $('dlg').innerHTML = `<form id="mailform" data-id="${esc(id)}"><h2 id="dlgtitle">E-Mail an ${esc(nameOf(c))}</h2><div class="fields">
    <label class="wide">Vorlage<select id="mailtpl"><option value="">Ohne Vorlage</option>${options(S.templates.map(t => [t.id, t.name]), '')}</select></label>
    <label class="wide">Betreff<input id="mailsubject" required></label><label class="wide">Text<textarea id="mailbody" rows="9" required></textarea></label></div>
    <p class="mute">${c.email ? 'Öffnet Dein E-Mail-Programm. Der Versand passiert dort.' : 'Bei diesem Kontakt fehlt die E-Mail-Adresse. Du kannst sie im E-Mail-Programm ergänzen.'}</p><br>
    <div class="row"><button class="gold">Öffnen und im Verlauf vermerken</button><button type="button" data-act="close">Abbrechen</button></div></form>`;
  $('dlg').showModal();
}

/* ---------- Dateien ---------- */
function download(name, text, mime) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const CSV = [['first', 'Vorname'], ['last', 'Nachname'], ['email', 'E-Mail'], ['phone', 'Telefon'], ['company', 'Firma'], ['job', 'Position'], ['status', 'Status'], ['source', 'Quelle'], ['note', 'Bemerkung']];
function csvExport() {
  // Ein Hochkomma verhindert, dass Excel einen Eintrag als Formel ausführt; Telefonnummern bleiben unverändert.
  const cell = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v) && !/^\+[\d\s()/-]+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const rows = listRows('contacts').map(c => CSV.map(([k]) => cell(k === 'company' || k === 'status' ? LISTS.contacts.val(c, k) : c[k])).join(';'));
  download(`kontakte-${day(0)}.csv`, '\ufeff' + [CSV.map(c => c[1]).join(';'), ...rows].join('\r\n'), 'text/csv');
  toast(`${rows.length} Kontakte exportiert`);
}
function parseCsv(text) {
  text = text.replace(/^\ufeff/, '');
  const first = text.split(/\r?\n/, 1)[0], sep = [';', ',', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"' && !cell) quoted = true;
    else if (ch === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (ch !== '\r') cell += ch;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(x => x.trim()));
}
function csvImport(text) {
  const [header, ...rows] = parseCsv(text), clean = s => s.toLowerCase().replace(/[^a-zäöü]/g, '');
  const alias = { first: ['vorname', 'firstname'], last: ['nachname', 'name', 'lastname'], email: ['email', 'emailadresse', 'mail'], phone: ['telefon', 'telefonnummer', 'phone', 'phonenumber'],
    company: ['firma', 'unternehmen', 'company', 'companyname', 'unternehmensname'], job: ['position', 'jobtitle', 'jobbezeichnung'], status: ['status'], source: ['quelle'], note: ['bemerkung', 'notiz'] };
  const at = Object.fromEntries(CSV.map(([k]) => [k, (header || []).findIndex(h => alias[k].includes(clean(h)))]));
  if (at.first < 0 && at.last < 0 && at.email < 0) return toast('Keine passenden Spalten gefunden. Die erste Zeile muss Vorname, Nachname oder E-Mail enthalten.');
  const before = JSON.stringify(S), known = new Set(S.contacts.map(c => c.email.toLowerCase()).filter(Boolean));
  let added = 0, skipped = 0;
  for (const r of rows) {
    const v = Object.fromEntries(CSV.map(([k]) => [k, (r[at[k]] || '').trim().replace(/^'(?=[=+\-@])/, '')]));
    if (!v.first && !v.last && !v.email || v.email && known.has(v.email.toLowerCase())) { skipped++; continue; }
    if (v.email) known.add(v.email.toLowerCase());
    if (!v.first && !v.last) v.first = v.email;
    if (v.company) {
      let f = S.companies.find(x => x.name.toLowerCase() === v.company.toLowerCase());
      if (!f) { f = { id: uid(), name: v.company, industry: '', web: '', phone: '', city: '', size: '', note: '' }; S.companies.push(f); }
      v.company = f.id;
    }
    v.status = (STATUS.find(s => s[1].toLowerCase() === v.status.toLowerCase()) || STATUS[0])[0];
    v.source = (SOURCES.find(s => s[0].toLowerCase() === v.source.toLowerCase()) || ['Sonstiges'])[0];
    S.contacts.push({ id: uid(), created: day(0), ...v }); added++;
  }
  commit(`${added} importiert, ${skipped} übersprungen`, added ? before : null);
}
async function readText(file) {
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

/* ---------- Ereignisse ---------- */
const ACTIONS = {
  new: d => openForm(d.type, '', { contact: d.contact, company: d.company }),
  edit: d => openForm(d.type, d.id),
  del: d => remove(d.type, d.id),
  mail: d => openMail(d.id),
  close: () => $('dlg').close(),
  undo: () => { S = normalize(JSON.parse(undoState)); commit('Wiederhergestellt'); },
  sort: d => { const u = ui[d.type]; u.dir = u.sort === d.key ? -u.dir : 1; u.sort = d.key; $('list').innerHTML = listTable(d.type); document.querySelector(`[data-key="${d.key}"]`)?.focus(); },
  csvin: () => $('csvfile').click(),
  csvout: csvExport,
  backup: () => { download(`kontor-sicherung-${day(0)}.json`, JSON.stringify(S, null, 1), 'application/json'); toast('Sicherung erstellt'); },
  restore: () => $('jsonfile').click(),
  clear: () => replaceAll(blank(), 'Alle Daten gelöscht'),
  demo: () => replaceAll(samples(), 'Beispieldaten geladen')
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) ACTIONS[b.dataset.act](b.dataset); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'editform') saveForm(f);
  if (f.id === 'logform' && $('logtext').value.trim()) {
    S.activities.push({ id: uid(), contact: f.dataset.id, kind: $('logkind').value, text: $('logtext').value.trim(), at: stamp() });
    $('logtext').value = ''; commit('Eingetragen');
  }
  if (f.id === 'mailform') {
    const c = byId('contacts', f.dataset.id), subject = $('mailsubject').value, body = $('mailbody').value;
    S.activities.push({ id: uid(), contact: c.id, kind: 'email', text: `E-Mail vorbereitet: ${subject}\n\n${body}`, at: stamp() });
    $('dlg').close(); commit('Im Verlauf vermerkt');
    location.href = `mailto:${encodeURIComponent(c.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
  }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { const t = e.target.dataset.type; ui[t].q = e.target.value; $('list').innerHTML = listTable(t); } });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'f') { ui[t.dataset.type].f = t.value; $('list').innerHTML = listTable(t.dataset.type); }
  if (t.dataset.task) { const x = byId('tasks', t.dataset.task); x.done = t.checked; commit(x.done ? 'Erledigt' : 'Wieder offen'); }
  if (t.dataset.move) moveDeal(t.dataset.move, t.value);
  if (t.id === 'mailtpl') { const c = byId('contacts', $('mailform').dataset.id), v = byId('templates', t.value); $('mailsubject').value = v ? fillTemplate(v.subject, c) : ''; $('mailbody').value = v ? fillTemplate(v.body, c) : ''; }
  if (t.type === 'file' && t.files[0]) {
    const text = await readText(t.files[0]), id = t.id; t.value = '';
    if (id === 'csvfile') csvImport(text);
    else { let data; try { data = normalize(JSON.parse(text)); } catch { return toast('Das ist keine gültige Kontor-Sicherung. Es wurde nichts geändert.'); } replaceAll(data, 'Sicherung eingelesen'); }
  }
});
function moveDeal(id, stage) {
  const d = byId('deals', id);
  if (!d || d.stage === stage) return;
  const before = JSON.stringify(S); setStage(d, stage); commit(`${d.name}: ${label(STAGES, stage)}`, before);
}
let dragged = null;
const lanes = target => { document.querySelectorAll('.lane').forEach(l => l.classList.toggle('over', l === target)); };
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.deal'); if (!c) return; dragged = c.dataset.id; c.classList.add('drag'); e.dataTransfer.setData('text/plain', dragged); });
document.addEventListener('dragover', e => { const l = dragged && e.target.closest('.lane'); lanes(l || null); if (l) e.preventDefault(); });
document.addEventListener('drop', e => { const l = dragged && e.target.closest('.lane'); if (!l) return; e.preventDefault(); const id = dragged; dragged = null; lanes(null); moveDeal(id, l.dataset.stage); });
document.addEventListener('dragend', () => { dragged = null; lanes(null); document.querySelector('.drag')?.classList.remove('drag'); });
addEventListener('hashchange', () => { render(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); });
// Änderungen aus einem zweiten Tab übernehmen, damit sie nicht überschrieben werden.
addEventListener('storage', e => { if (e.key === KEY || e.key === null) { S = load(); undoState = null; $('toast').hidden = true; render(); } });

S = load();
render();
