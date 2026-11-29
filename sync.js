/* Geräte-Synchronisierung über Firebase Firestore (kostenloser Spark-Tarif).
   Prinzip: Ein geheimer Sync-Code verbindet deine Geräte. Der Stand liegt als ein Dokument unter sync/<code>_<app>.
   Neuester Stand gewinnt (Zeitstempel). Ohne Internet läuft alles lokal weiter und wird später abgeglichen. */
(function () {
  'use strict';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var o = null, fs = null, db = null, unsub = null, timer = null, status = { state: 'aus', at: null, err: '' };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function code() { return lsGet('sync_code'); }
  function tsKey() { return 'sync_ts_' + o.app; }
  function localTs() { return +(lsGet(tsKey()) || 0); }
  function setStatus(s, err) { status = { state: s, at: Date.now(), err: err || '' }; if (o && o.onStatus) o.onStatus(status); }
  function newCode() {
    var a = new Uint8Array(24); crypto.getRandomValues(a);
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
    for (var i = 0; i < a.length; i++) s += abc[a[i] % abc.length];
    return s.slice(0, 8) + '-' + s.slice(8, 16) + '-' + s.slice(16, 24);
  }
  function norm(c) { return String(c || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function ref() { return fs.doc(db, 'sync', norm(code()) + '_' + o.app); }
  async function load() {
    if (fs) return true;
    if (!window.SYNC_CONFIG || !window.SYNC_CONFIG.apiKey) { setStatus('nicht eingerichtet'); return false; }
    var appMod = await import(SDK + 'firebase-app.js');
    fs = await import(SDK + 'firebase-firestore.js');
    var app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(window.SYNC_CONFIG);
    db = fs.getFirestore(app);
    return true;
  }
  async function push() {
    if (!code() || !(await load())) return;
    var ts = Date.now();
    try {
      var data = JSON.stringify(o.getState());
      if (data.length > 900000) { setStatus('Fehler', 'Daten zu groß für die Synchronisierung'); return; }
      await fs.setDoc(ref(), { data: data, ts: ts, dev: (navigator.platform || '').slice(0, 30) });
      lsSet(tsKey(), String(ts)); setStatus('synchronisiert');
    } catch (e) { setStatus(navigator.onLine ? 'Fehler' : 'offline', e && e.code || String(e)); }
  }
  /* Sicherung des eigenen Stands, bevor ein fremder Stand übernommen wird.
     'join' = Stand vor dem Code-Eingeben (bleibt bis zum nächsten Verbinden), 'last' = Stand vor der letzten Übernahme. */
  function bkKey(kind) { return 'sync_prev_' + kind + '_' + o.app; }
  function backup(kind, incoming) {
    try {
      var cur = JSON.stringify(o.getState());
      if (incoming && cur === incoming) return;
      lsSet(bkKey(kind), JSON.stringify({ at: Date.now(), data: cur }));
    } catch (e) {}
  }
  function backups() {
    var out = [];
    ['join', 'last'].forEach(function (k) {
      try { var b = JSON.parse(lsGet(bkKey(k)) || 'null'); if (b && b.data) out.push({ kind: k, at: b.at, size: b.data.length }); } catch (e) {}
    });
    return out;
  }
  async function restore(kind) {
    var b = JSON.parse(lsGet(bkKey(kind)) || 'null');
    if (!b || !b.data) throw new Error('Keine Sicherung vorhanden');
    var data = JSON.parse(b.data);
    backup('last');
    o.applyState(data);
    lsSet(tsKey(), String(Date.now()));
    await push();
    return true;
  }
  function apply(remote, kind) {
    if (!remote || !remote.data || !(remote.ts > localTs())) return;
    backup(kind || 'last', remote.data);
    try { o.applyState(JSON.parse(remote.data)); lsSet(tsKey(), String(remote.ts)); setStatus('synchronisiert'); } catch (e) { setStatus('Fehler', 'Daten nicht lesbar'); }
  }
  async function listen() {
    if (unsub) { unsub(); unsub = null; }
    if (!code() || !(await load())) return;
    setStatus('verbinde …');
    unsub = fs.onSnapshot(ref(), function (snap) {
      if (snap.metadata.hasPendingWrites) return;
      if (!snap.exists()) { push(); return; }
      var r = snap.data();
      if (r.ts > localTs()) apply(r);
      else if (r.ts < localTs()) push();
      else setStatus('synchronisiert');
    }, function (e) { setStatus(navigator.onLine ? 'Fehler' : 'offline', e && e.code || String(e)); });
  }

  window.SYNC = {
    /* opts: { app, getState(), applyState(obj), onStatus(status) } */
    init: function (opts) { o = opts; if (code()) listen(); else setStatus('aus'); window.addEventListener('online', function () { if (code()) push(); }); },
    /* nach jedem lokalen Speichern aufrufen */
    changed: function () { if (!o || !code()) return; lsSet(tsKey(), String(Date.now())); clearTimeout(timer); timer = setTimeout(push, 1500); },
    status: function () { return status; },
    code: code,
    configured: function () { return !!(window.SYNC_CONFIG && window.SYNC_CONFIG.apiKey); },
    /* Hauptgerät: neuen Code erzeugen und aktuellen Stand hochladen */
    create: async function () { var c = newCode(); lsSet('sync_code', c); lsSet(tsKey(), String(Date.now())); await push(); listen(); return c; },
    /* weiteres Gerät: Code eingeben, vorhandenen Online-Stand übernehmen */
    join: async function (c) {
      if (norm(c).length < 24) throw new Error('Code zu kurz');
      lsSet('sync_code', c.trim()); lsSet(tsKey(), '0');
      if (!(await load())) throw new Error('nicht eingerichtet');
      var snap = await fs.getDoc(ref());
      if (!snap.exists()) { lsSet('sync_code', null); throw new Error('Unter diesem Code ist noch nichts gespeichert'); }
      apply(snap.data(), 'join'); listen(); return true;
    },
    off: function () { if (unsub) unsub(); unsub = null; lsSet('sync_code', null); setStatus('aus'); },
    now: function () { return push(); },
    /* Sicherungen des eigenen Stands vor Übernahmen: [{kind:'join'|'last', at, size}] */
    backups: function () { return o ? backups() : []; },
    /* Sicherung zurückholen; wird danach auch an die anderen Geräte verteilt */
    restore: restore,
  };
})();
