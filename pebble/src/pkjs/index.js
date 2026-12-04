// Telefoondeel van de Kentekenspotter: haalt de gepubliceerde sheet op, herkent het ingesproken
// kenteken en stuurt de uitkomst naar het horloge. Bewust ES5, zodat het in elke Pebble-app draait.
var CONFIG_URL = 'https://arnoudwokke.github.io/kentekenlovers/pebble.html';
var PEOPLE = ['Soof', 'Arnoud', 'Sarah', 'Nicole'];
var LISTS = ['landen', 'DE', 'PL', 'RO', 'BG', 'CZ'];
var SHEETNAME = { landen: 'Landen', DE: 'Duitsland', PL: 'Polen', RO: 'Roemenië', BG: 'Bulgarije', CZ: 'Tsjechië' };
var ST = { INFO: 0, HAS: 1, NEW: 2, OUT: 3, ERR: 4 };
var MAX_AGE = 5 * 60 * 1000;

function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function cfg() { return load('kl-cfg', null); }

/* ---------- data ophalen ----------
   De Pebble-app praat niet met Google zelf (dat lukt niet in elke Pebble-app). De data komt uit:
   1. de instellingenpagina (haalt de sheet op in de browser en geeft hem mee), en
   2. een versleuteld bestand dat GitHub Actions elke 10 minuten uit de sheet maakt. */
var DATA_URL = 'https://raw.githubusercontent.com/arnoudwokke/kentekenlovers/data/pebble.json';
function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
function unpack(c) { // compact formaat: {t, s:{k:{p:[mensen], r:"code\tnaam\tbits\n..."}}}
  var d = {};
  for (var k in c.s) {
    var sh = c.s[k], rows = [];
    sh.r.split('\n').forEach(function (line) {
      if (!line) return; var f = line.split('\t'), m = parseInt(f[2], 10) || 0;
      rows.push([f[0], f[1] || '', sh.p.filter(function (p, i) { return m & (1 << i); }), f[3] ? f[3].split(';') : []]);
    });
    d[k] = { people: sh.p, rows: rows };
  }
  return d;
}
function rotl(v, c) { return (v << c) | (v >>> (32 - c)); }
function qr(x, a, b, c, d) {
  x[a] = (x[a] + x[b]) | 0; x[d] = rotl(x[d] ^ x[a], 16); x[c] = (x[c] + x[d]) | 0; x[b] = rotl(x[b] ^ x[c], 12);
  x[a] = (x[a] + x[b]) | 0; x[d] = rotl(x[d] ^ x[a], 8); x[c] = (x[c] + x[d]) | 0; x[b] = rotl(x[b] ^ x[c], 7);
}
function u32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) | 0; }
function chacha20(key, nonce, data) { // nonce = 4 bytes teller (LE) + 12 bytes, zoals Python cryptography
  var st = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574], i, j, out = new Array(data.length);
  for (i = 0; i < 8; i++) st.push(u32(key, i * 4));
  for (i = 0; i < 4; i++) st.push(u32(nonce, i * 4));
  for (var pos = 0; pos < data.length; pos += 64) {
    var x = st.slice();
    for (i = 0; i < 10; i++) { qr(x, 0, 4, 8, 12); qr(x, 1, 5, 9, 13); qr(x, 2, 6, 10, 14); qr(x, 3, 7, 11, 15); qr(x, 0, 5, 10, 15); qr(x, 1, 6, 11, 12); qr(x, 2, 7, 8, 13); qr(x, 3, 4, 9, 14); }
    for (i = 0; i < 16; i++) {
      var w = (x[i] + st[i]) | 0;
      for (j = 0; j < 4; j++) { var n = pos + i * 4 + j; if (n < data.length) out[n] = data[n] ^ ((w >>> (8 * j)) & 255); }
    }
    st[12] = (st[12] + 1) | 0;
  }
  return out;
}
var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unb64(s) {
  var out = [], buf = 0, bits = 0; s = s.replace(/[^A-Za-z0-9+\/]/g, '');
  for (var i = 0; i < s.length; i++) { buf = (buf << 6) | B64.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); } }
  return out;
}
function utf8(b) {
  var s = '', i = 0;
  while (i < b.length) {
    var c = b[i++];
    if (c < 128) s += String.fromCharCode(c);
    else if (c < 224) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
    else if (c < 240) { s += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63)); }
    else { var cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); cp -= 0x10000; s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023)); }
  }
  return s;
}
function hexBytes(h) { var o = []; for (var i = 0; i < h.length; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; }
function decryptFile(txt, keyHex) {
  var f = JSON.parse(txt);
  return JSON.parse(utf8(chacha20(hexBytes(keyHex), unb64(f.n), unb64(f.c))));
}
function storeCompact(c) { save('kl-data', { t: c.t, got: Date.now(), d: unpack(c) }); }
var busy = false;
function refresh(cb) {
  var c = cfg(); cb = cb || function () {};
  if (!c || !c.key || busy) { cb(); return; }
  busy = true;
  var x = new XMLHttpRequest();
  x.onload = function () {
    busy = false;
    try { if (x.status !== 200) throw new Error('HTTP ' + x.status); var d = decryptFile(x.responseText, c.key); var old = load('kl-data', null); if (!old || d.t >= old.t) storeCompact(d); else { old.got = Date.now(); save('kl-data', old); } }
    catch (e) { console.log('data niet bijgewerkt: ' + e.message); }
    cb();
  };
  x.onerror = x.ontimeout = function () { busy = false; cb(); };
  x.open('GET', DATA_URL + '?t=' + Date.now(), true); x.timeout = 10000; x.send();
}
function withData(cb) {
  var cached = load('kl-data', null);
  if (cached) { cb(null, cached.d, cached.t); if (Date.now() - (cached.got || 0) > MAX_AGE) refresh(); return; }
  refresh(function () { var d = load('kl-data', null); if (d) cb(null, d.d, d.t); else cb(new Error('nog geen data')); });
}
function hhmm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

/* ---------- ingesproken tekst naar code ---------- */
var SPOKEN = {a:'A',aa:'A',ah:'A',b:'B',be:'B',bee:'B',c:'C',ce:'C',cee:'C',se:'C',d:'D',de:'D',dee:'D',e:'E',ee:'E',f:'F',ef:'F',eff:'F',g:'G',ge:'G',gee:'G',h:'H',ha:'H',haa:'H',i:'I',ie:'I',j:'J',je:'J',jee:'J',k:'K',ka:'K',kaa:'K',l:'L',el:'L',ell:'L',m:'M',em:'M',n:'N',en:'N',o:'O',oo:'O',p:'P',pe:'P',pee:'P',q:'Q',ku:'Q',kuu:'Q',r:'R',er:'R',err:'R',s:'S',es:'S',ess:'S',t:'T',te:'T',tee:'T',u:'U',uu:'U',v:'V',ve:'V',vee:'V',w:'W',we:'W',wee:'W',x:'X',iks:'X',y:'Y',ij:'Y',ei:'Y',z:'Z',zet:'Z',zed:'Z',
  alfa:'A',alpha:'A',anton:'A',bernard:'B',bernhard:'B',cornelis:'C',dirk:'D',eduard:'E',ferdinand:'F',frederik:'F',gerard:'G',hendrik:'H',izaak:'I',isaak:'I',jan:'J',johan:'J',karel:'K',lodewijk:'L',maria:'M',marie:'M',nico:'N',otto:'O',pieter:'P',quinten:'Q',quintus:'Q',rudolf:'R',simon:'S',teunis:'T',theodoor:'T',utrecht:'U',victor:'V',willem:'W',xantippe:'X',ypsilon:'Y',ijmuiden:'Y',zaandam:'Z',zacharias:'Z',bravo:'B',charlie:'C',delta:'D',echo:'E',foxtrot:'F',golf:'G',hotel:'H',india:'I',juliet:'J',juliett:'J',kilo:'K',lima:'L',mike:'M',november:'N',oscar:'O',papa:'P',quebec:'Q',romeo:'R',sierra:'S',tango:'T',uniform:'U',victor:'V',whiskey:'W',whisky:'W',xray:'X',yankee:'Y',zulu:'Z'};
// "Otto met puntjes", "o met twee puntjes", "u umlaut", "a trema" -> ö / ü / ä
var UML = { A: 'ä', O: 'ö', U: 'ü' };
function umlauts(t) {
  return String(t).toLowerCase().replace(/([a-zäöü]+)[\s,]*(?:met\s+(?:twee\s+)?(?:puntjes|puntje|stipjes|stippen|stipje)(?:\s+erop)?|umlaut|trema)(?![a-z])/g, function (m, w) {
    var L = SPOKEN[w] || (w.length === 1 ? w.toUpperCase() : ''); return UML[L] || m;
  });
}
// beginletters van woorden: "Willem Bernhard Frederik" -> WBF (losse letters tellen ook mee)
function initials(t) {
  var toks = umlauts(t).replace(/[^a-zäöüëéèïij\s\-]/g, ' ').split(/[\s\-]+/).filter(Boolean), out = '';
  if (!toks.length || toks.length > 4 || (toks.length === 1 && !SPOKEN[toks[0]])) return null;
  for (var i = 0; i < toks.length; i++) { var w = toks[i]; out += SPOKEN[w] || (w.indexOf('ij') === 0 ? 'Y' : w[0].toUpperCase()); }
  return out;
}
function plain(s) { s = String(s || '').toLowerCase().replace(/^\s+|\s+$/g, ''); try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {} return s; }
function normQ(s) { return String(s || '').toUpperCase().replace(/[\s\-·.]/g, ''); }
function spokenToCode(t) {
  var s = umlauts(t).replace(/griekse\s+(ij|y)/g, 'y').replace(/x-ray/g, 'xray');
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
  var code = spokenToCode(text), lq = trim(text).toLowerCase(), q = code || trim(text);
  function find(test) {
    var hits = [];
    lists.forEach(function (k) { var sh = data[k]; if (!sh) return; sh.rows.forEach(function (r) { if (test(r)) hits.push({ k: k, r: r, ps: sh.people }); }); });
    return hits;
  }
  // volgorde: gespelde code, dan plaatsnaam, dan beginletters van de woorden
  var exact = code ? find(function (r) { return normQ(r[0]) === code; }) : [];
  var pq = plain(lq);
  if (!exact.length && lq.length >= 3) exact = find(function (r) { return plain(r[1]) === pq || (r[3] || []).some(function (a) { return plain(a) === pq; }); });
  if (!exact.length) { var ini = initials(text); if (ini) { exact = find(function (r) { return normQ(r[0]) === ini; }); if (exact.length || !code) q = ini; } }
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
// haal kentekens weg die inmiddels in de sheet zijn afgevinkt
function pruneTodo() {
  var d = load('kl-data', null); if (!d) return;
  var t = load('kl-todo', []), keep = t.filter(function (x) {
    var sh = d.d[x.k]; if (!sh) return true;
    for (var i = 0; i < sh.rows.length; i++) if (sh.rows[i][0] === x.code) return sh.rows[i][2].indexOf(x.who) < 0;
    return true;
  });
  if (keep.length !== t.length) save('kl-todo', keep);
}
function todoReply(c) {
  var who = (c && c.who) || 'Arnoud';
  pruneTodo();
  var t = load('kl-todo', []).filter(function (x) { return x.who === who; });
  if (!t.length) return { big: 'Lijstje', sub: 'Nog niets af te vinken voor ' + who + '.', status: ST.INFO };
  return { big: t.length + ' af te vinken', sub: t.slice(0, 12).map(function (x) { return x.code + ' ' + (x.k === 'landen' ? '' : SHEETNAME[x.k]); }).join(', ') + (t.length > 12 ? ' …' : '') + '\nOnderste knop lang indrukken = leegmaken', status: ST.INFO };
}

/* ---------- berichten ---------- */
function reply(o) {
  Pebble.sendAppMessage({ Big: String(o.big).slice(0, 38), Sub: String(o.sub).slice(0, 198), Status: o.status },
    null, function () { setTimeout(function () { Pebble.sendAppMessage({ Big: String(o.big).slice(0, 38), Sub: String(o.sub).slice(0, 198), Status: o.status }); }, 500); });
}
Pebble.addEventListener('ready', function () {
  Pebble.sendAppMessage({ Ready: 1 });
  if (cfg()) refresh();
});
Pebble.addEventListener('appmessage', function (e) {
  var text = e.payload.Query; if (text == null) return;
  var c = cfg();
  if (text === '__LIJST__') { reply(todoReply(c)); return; }
  if (text === '__LEEG__') {
    var who = (c && c.who) || 'Arnoud';
    save('kl-todo', load('kl-todo', []).filter(function (x) { return x.who !== who; }));
    reply({ big: 'Leeg', sub: 'Het lijstje van ' + who + ' is leeggemaakt.', status: ST.INFO }); return;
  }
  if (!c || (!c.key && !load('kl-data', null))) { reply({ big: 'Instellen', sub: 'Open de instellingen van Kentekenspotter in de Pebble-app op je telefoon en log in.', status: ST.ERR }); return; }
  withData(function (err, data, t) {
    if (err) { reply({ big: 'Geen data', sub: 'Open de instellingen in de Pebble-app en druk op Opslaan om de sheet op te halen.', status: ST.ERR }); return; }
    var o = lookup(text, data, c);
    if (Date.now() - t > 60 * 60 * 1000) o.sub += '\n(sheet van ' + hhmm(t) + ')';
    reply(o);
  });
});
Pebble.addEventListener('showConfiguration', function () {
  var c = cfg() || {};
  pruneTodo();
  var d = load('kl-data', null);
  Pebble.openURL(CONFIG_URL + '#' + encodeURIComponent(JSON.stringify({ who: c.who || 'Arnoud', scope: c.scope || '', ok: !!c.key, t: d ? d.t : 0, todo: load('kl-todo', []).slice(0, 50) })));
});
Pebble.addEventListener('webviewclosed', function (e) {
  if (!e || !e.response) return;
  try {
    var r = JSON.parse(decodeURIComponent(e.response)), c = cfg() || {};
    if (r.key) c.key = r.key;
    delete c.live;
    if (r.who) c.who = r.who;
    if (r.scope !== undefined) c.scope = r.scope;
    if (r.clearTodo) save('kl-todo', []);
    save('kl-cfg', c);
    if (r.data) storeCompact(r.data);
    if (r.key && !r.data) refresh();
  } catch (err) { console.log('instellingen niet gelezen: ' + err); }
});
