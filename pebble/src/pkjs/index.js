// Telefoondeel van de Kentekenspotter: haalt de gepubliceerde sheet op, herkent het ingesproken
// kenteken en stuurt de uitkomst naar het horloge. Bewust ES5, zodat het in elke Pebble-app draait.
var CONFIG_URL = 'https://arnoudwokke.github.io/kentekenlovers/pebble.html';
var PEOPLE = ['Soof', 'Arnoud', 'Sarah', 'Nicole'];
var LISTS = ['landen', 'DE', 'PL', 'RO', 'BG'];
var SHEETNAME = { landen: 'Landen', DE: 'Duitsland', PL: 'Polen', RO: 'Roemenië', BG: 'Bulgarije' };
var ST = { INFO: 0, HAS: 1, NEW: 2, OUT: 3, ERR: 4 };
var MAX_AGE = 5 * 60 * 1000;

function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function cfg() { return load('kl-cfg', null); }

/* ---------- sheet ophalen en lezen ---------- */
function parseCSV(t) {
  var out = [], row = [], f = '', q = false;
  for (var i = 0; i < t.length; i++) {
    var c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); out.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); out.push(row); }
  return out;
}
function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
function isTrue(v) { return trim(v).toUpperCase() === 'TRUE'; }
function sheetFrom(t, codeCol, labelCols) {
  var rows = parseCSV(t), hi = -1;
  for (var i = 0; i < rows.length && hi < 0; i++)
    for (var j = 0; j < rows[i].length; j++) if (trim(rows[i][j]) === 'Teamwork') { hi = i; break; }
  if (hi < 0) throw new Error('kopregel niet gevonden');
  var H = rows[hi].map(trim), ci = H.indexOf(codeCol);
  if (ci < 0) throw new Error('kolom ' + codeCol + ' ontbreekt');
  var ps = PEOPLE.filter(function (p) { return H.indexOf(p) >= 0; });
  var li = labelCols.map(function (c) { return H.indexOf(c); }).filter(function (x) { return x >= 0; });
  var list = [];
  rows.slice(hi + 1).forEach(function (r) {
    var code = trim(r[ci]); if (!code) return;
    var label = ''; li.forEach(function (x) { if (!label) label = trim(r[x]); });
    list.push([code, label, ps.filter(function (p) { return isTrue(r[H.indexOf(p)]); })]);
  });
  return { people: ps, rows: list };
}
function buildData(csv) {
  return {
    landen: sheetFrom(csv.Landen, 'Land', ['Kentekencode']),
    DE: sheetFrom(csv.DE, 'Letter op kenteken', ['Oorsprong naam', 'Oorsprong Naam']),
    PL: sheetFrom(csv.PL, 'Letter op kenteken', ['Oorsprong Naam']),
    RO: sheetFrom(csv.RO, 'Letter op kenteken', ['Oorsprong Naam']),
    BG: sheetFrom(csv.BG, 'Letter op kenteken', ['Oorsprong Naam'])
  };
}
function get(url, cb) {
  var x = new XMLHttpRequest();
  x.onload = function () { if (x.status >= 200 && x.status < 300) cb(null, x.responseText); else cb(new Error('HTTP ' + x.status)); };
  x.onerror = function () { cb(new Error('geen verbinding')); };
  x.ontimeout = function () { cb(new Error('time-out')); };
  x.open('GET', url, true); x.timeout = 15000; x.send();
}
var waiting = null;
function refresh(cb) {
  var c = cfg();
  if (!c || !c.live) { cb && cb(new Error('niet ingesteld')); return; }
  if (waiting) { if (cb) waiting.push(cb); return; }
  waiting = cb ? [cb] : [];
  var keys = ['Landen', 'DE', 'PL', 'RO', 'BG'], csv = {}, left = keys.length, failed = null;
  keys.forEach(function (k) {
    get(c.live.base + c.live.gids[k] + '&t=' + Date.now(), function (err, txt) {
      if (err) failed = failed || err; else csv[k] = txt;
      if (--left) return;
      var done = waiting, data = null; waiting = null;
      if (!failed) { try { data = buildData(csv); save('kl-data', { t: Date.now(), d: data }); } catch (e) { failed = e; } }
      done.forEach(function (f) { f(failed, data); });
    });
  });
}
function withData(cb) {
  var cached = load('kl-data', null);
  if (cached && Date.now() - cached.t < MAX_AGE) { cb(null, cached.d, true); return; }
  refresh(function (err, d) {
    if (d) cb(null, d, true);
    else if (cached) cb(null, cached.d, false);
    else cb(err || new Error('geen data'));
  });
}

/* ---------- ingesproken tekst naar code ---------- */
var SPOKEN = {a:'A',aa:'A',ah:'A',b:'B',be:'B',bee:'B',c:'C',ce:'C',cee:'C',se:'C',d:'D',de:'D',dee:'D',e:'E',ee:'E',f:'F',ef:'F',eff:'F',g:'G',ge:'G',gee:'G',h:'H',ha:'H',haa:'H',i:'I',ie:'I',j:'J',je:'J',jee:'J',k:'K',ka:'K',kaa:'K',l:'L',el:'L',ell:'L',m:'M',em:'M',n:'N',en:'N',o:'O',oo:'O',p:'P',pe:'P',pee:'P',q:'Q',ku:'Q',kuu:'Q',r:'R',er:'R',err:'R',s:'S',es:'S',ess:'S',t:'T',te:'T',tee:'T',u:'U',uu:'U',v:'V',ve:'V',vee:'V',w:'W',we:'W',wee:'W',x:'X',iks:'X',y:'Y',ij:'Y',ei:'Y',z:'Z',zet:'Z',zed:'Z',
  alfa:'A',alpha:'A',bravo:'B',charlie:'C',delta:'D',echo:'E',foxtrot:'F',golf:'G',hotel:'H',india:'I',juliet:'J',juliett:'J',kilo:'K',lima:'L',mike:'M',november:'N',oscar:'O',papa:'P',quebec:'Q',romeo:'R',sierra:'S',tango:'T',uniform:'U',victor:'V',whiskey:'W',whisky:'W',xray:'X',yankee:'Y',zulu:'Z'};
function normQ(s) { return String(s || '').toUpperCase().replace(/[\s\-·.]/g, ''); }
function spokenToCode(t) {
  var s = String(t).toLowerCase().replace(/griekse\s+(ij|y)/g, 'y').replace(/x-ray/g, 'xray')
    .replace(/([aou])\s*(umlaut|trema)/g, function (m, v) { return { a: 'ä', o: 'ö', u: 'ü' }[v]; });
  var toks = s.split(/[\s,.\-]+/).filter(Boolean), out = '';
  for (var i = 0; i < toks.length; i++) {
    var w = toks[i];
    if (SPOKEN[w]) out += SPOKEN[w];
    else if (/^[a-zäöü]{1,3}$/.test(w) && toks.length === 1) out += w.toUpperCase();
    else if (/^[äöü]$/.test(w)) out += w.toUpperCase();
    else return null;
  }
  return out || null;
}

/* ---------- opzoeken ---------- */
function lookup(text, data, c) {
  var who = c.who || 'Arnoud', lists = c.scope ? [c.scope] : LISTS;
  var code = spokenToCode(text), q = code || trim(text), nq = normQ(q), lq = trim(text).toLowerCase();
  var exact = [];
  lists.forEach(function (k) {
    var sh = data[k]; if (!sh) return;
    sh.rows.forEach(function (r) {
      if (normQ(r[0]) === nq || (lq.length >= 3 && r[1].toLowerCase() === lq)) exact.push({ k: k, r: r, ps: sh.people });
    });
  });
  if (!exact.length) return { big: 'Onbekend', sub: '"' + q + '" staat niet in ' + (c.scope ? SHEETNAME[c.scope] : 'de lijsten') + '.\nGehoord: "' + text + '"', status: ST.INFO };
  if (exact.length > 1) {
    var anyNew = false, lines = exact.map(function (e) {
      var st = e.ps.indexOf(who) < 0 ? 'doet niet mee' : e.r[2].indexOf(who) >= 0 ? 'al gezien' : 'NIEUW';
      if (st === 'NIEUW') anyNew = true;
      return SHEETNAME[e.k] + ': ' + st;
    });
    return { big: normQ(exact[0].r[0]), sub: lines.join('\n') + (anyNew ? '\nKies een land in de instellingen om te bewaren.' : ''), status: anyNew ? ST.NEW : ST.HAS };
  }
  var e = exact[0], r = e.r, place = r[0] + ' ' + r[1] + ' · ' + SHEETNAME[e.k];
  var others = e.ps.filter(function (p) { return p !== who && r[2].indexOf(p) >= 0; });
  var also = others.length ? '\nOok: ' + others.join(', ') : '\nVerder nog niemand';
  if (e.ps.indexOf(who) < 0) return { big: r[0], sub: place + '\n' + who + ' doet hier niet mee' + also, status: ST.OUT };
  if (r[2].indexOf(who) >= 0) return { big: 'Al gezien', sub: place + also, status: ST.HAS };
  var saved = addTodo(e.k, r, who);
  return { big: 'NIEUW!', sub: place + '\n' + (saved ? 'Bewaard om af te vinken' : 'Stond al op je lijstje') + also, status: ST.NEW };
}

/* ---------- lijstje "nog af te vinken" ---------- */
function addTodo(k, r, who) {
  var t = load('kl-todo', []);
  for (var i = 0; i < t.length; i++) if (t[i].k === k && t[i].code === r[0] && t[i].who === who) return false;
  var item = { k: k, code: r[0], naam: r[1], who: who, at: Date.now() };
  t.unshift(item); save('kl-todo', t);
  return true;
}
function todoReply(c) {
  var who = (c && c.who) || 'Arnoud';
  var t = load('kl-todo', []).filter(function (x) { return x.who === who; });
  if (!t.length) return { big: 'Lijstje', sub: 'Nog niets af te vinken voor ' + who + '.', status: ST.INFO };
  return { big: t.length + ' af te vinken', sub: t.slice(0, 12).map(function (x) { return x.code + ' ' + (x.k === 'landen' ? '' : SHEETNAME[x.k]); }).join(', ') + (t.length > 12 ? ' …' : ''), status: ST.INFO };
}

/* ---------- berichten ---------- */
function reply(o) {
  Pebble.sendAppMessage({ Big: String(o.big).slice(0, 38), Sub: String(o.sub).slice(0, 198), Status: o.status },
    null, function () { setTimeout(function () { Pebble.sendAppMessage({ Big: String(o.big).slice(0, 38), Sub: String(o.sub).slice(0, 198), Status: o.status }); }, 500); });
}
Pebble.addEventListener('ready', function () {
  Pebble.sendAppMessage({ Ready: 1 });
  if (cfg()) withData(function () {});
});
Pebble.addEventListener('appmessage', function (e) {
  var text = e.payload.Query; if (text == null) return;
  var c = cfg();
  if (text === '__LIJST__') { reply(todoReply(c)); return; }
  if (!c || !c.live) { reply({ big: 'Instellen', sub: 'Open de instellingen van Kentekenspotter in de Pebble-app op je telefoon en log in.', status: ST.ERR }); return; }
  withData(function (err, data, fresh) {
    if (err) { reply({ big: 'Geen data', sub: 'De sheet is niet bereikbaar (' + err.message + ').', status: ST.ERR }); return; }
    var o = lookup(text, data, c);
    if (!fresh) o.sub += '\n(opgeslagen versie)';
    reply(o);
  });
});
Pebble.addEventListener('showConfiguration', function () {
  var c = cfg() || {};
  Pebble.openURL(CONFIG_URL + '#' + encodeURIComponent(JSON.stringify({ who: c.who || 'Arnoud', scope: c.scope || '', ok: !!c.live, todo: load('kl-todo', []).slice(0, 50) })));
});
Pebble.addEventListener('webviewclosed', function (e) {
  if (!e || !e.response) return;
  try {
    var r = JSON.parse(decodeURIComponent(e.response)), c = cfg() || {};
    if (r.live) c.live = r.live;
    if (r.who) c.who = r.who;
    if (r.scope !== undefined) c.scope = r.scope;
    if (r.clearTodo) save('kl-todo', []);
    save('kl-cfg', c);
    if (r.live) { localStorage.removeItem('kl-data'); refresh(function () {}); }
  } catch (err) { console.log('instellingen niet gelezen: ' + err); }
});
