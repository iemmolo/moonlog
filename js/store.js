/* store.js — local-only persistence + encrypted backup.
   Nothing here ever touches a network. Data lives in localStorage;
   backups are AES-GCM encrypted files the user saves themselves. */
(function (global) {
  'use strict';

  var KEY = 'moonlog.v1';

  /* ---------- date helpers (local time, day-granularity) ---------- */
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function today() { return startOfDay(new Date()); }
  function toISO(d) {
    d = startOfDay(d);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function fromISO(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function addDays(d, n) { var x = startOfDay(d); x.setDate(x.getDate() + n); return x; }
  function daysBetween(a, b) {
    return Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
  }

  var Util = {
    startOfDay: startOfDay, today: today, toISO: toISO,
    fromISO: fromISO, addDays: addDays, daysBetween: daysBetween
  };

  /* ---------- default state ---------- */
  function defaults() {
    return {
      version: 1,
      settings: {
        cycleLength: 28,          // her typical cycle length
        periodLength: 5,          // her typical bleed length
        learn: true,              // refine predictions from logged data
        remindPeriod: true,
        remindDaysBefore: 2,
        remindLog: false,
        onboarded: false
      },
      periods: [],                // [{ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD'|null }]
      logs: {}                    // { 'YYYY-MM-DD': { flow, symptoms:[], mood:[], note, intimacy } }
    };
  }

  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      var parsed = JSON.parse(raw);
      var base = defaults();
      // shallow-merge so new setting keys appear for old saves
      parsed.settings = Object.assign(base.settings, parsed.settings || {});
      parsed.periods = parsed.periods || [];
      parsed.logs = parsed.logs || {};
      return parsed;
    } catch (e) {
      console.warn('[store] load failed, starting fresh', e);
      return defaults();
    }
  }

  var subs = [];
  function save() {
    localStorage.setItem(KEY, JSON.stringify(state));
    subs.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
  }
  function subscribe(fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }

  /* ---------- reads ---------- */
  function get() { return state; }
  function settings() { return state.settings; }
  function periods() {
    return state.periods.slice().sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  }
  function logFor(iso) { return state.logs[iso] || null; }

  /* ---------- writes ---------- */
  function updateSettings(patch) { Object.assign(state.settings, patch); save(); }

  // Toggle a period start on a given date. If a period already starts within
  // a couple days, treat as edit/removal; otherwise add a new one.
  function addPeriodStart(dateISO, endISO) {
    var existing = state.periods.find(function (p) {
      return Math.abs(daysBetween(fromISO(p.start), fromISO(dateISO))) <= 1;
    });
    if (existing) {
      existing.start = dateISO;
      if (endISO !== undefined) existing.end = endISO;
    } else {
      state.periods.push({ start: dateISO, end: endISO || null });
    }
    save();
  }
  function removePeriodStart(dateISO) {
    state.periods = state.periods.filter(function (p) {
      return Math.abs(daysBetween(fromISO(p.start), fromISO(dateISO))) > 1;
    });
    save();
  }

  function setLog(iso, patch) {
    var cur = state.logs[iso] || { flow: null, symptoms: [], mood: [], note: '', intimacy: null };
    var next = Object.assign(cur, patch);
    var empty = !next.flow && (!next.symptoms || !next.symptoms.length) &&
                (!next.mood || !next.mood.length) && !next.note && !next.intimacy;
    if (empty) { delete state.logs[iso]; } else { state.logs[iso] = next; }
    save();
  }

  function replaceAll(newState) {
    var base = defaults();
    newState = newState || base;
    state.settings = Object.assign(base.settings, newState.settings || {});
    state.periods = newState.periods || [];
    state.logs = newState.logs || {};
    save();
  }

  function wipe() { state = defaults(); save(); }

  /* ---------- encrypted backup (AES-GCM, PBKDF2 key) ---------- */
  function b64(buf) {
    var bytes = new Uint8Array(buf), s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    var s = atob(str), bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return bytes;
  }
  function deriveKey(pass, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: 210000, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  function exportEncrypted(pass) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var enc = new TextEncoder();
    var payload = enc.encode(JSON.stringify({ settings: state.settings, periods: state.periods, logs: state.logs }));
    return deriveKey(pass, salt).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, payload);
    }).then(function (ct) {
      return JSON.stringify({
        app: 'moonlog', v: 1, kdf: 'PBKDF2-210000-SHA256', cipher: 'AES-GCM',
        salt: b64(salt), iv: b64(iv), data: b64(ct), exported: new Date().toISOString()
      }, null, 2);
    });
  }

  function importEncrypted(fileText, pass) {
    var obj = JSON.parse(fileText);
    if (obj.app !== 'moonlog') throw new Error('Not a Moonlog backup file.');
    var salt = unb64(obj.salt), iv = unb64(obj.iv), data = unb64(obj.data);
    return deriveKey(pass, salt).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, data);
    }).then(function (buf) {
      var text = new TextDecoder().decode(buf);
      replaceAll(JSON.parse(text));
      return true;
    });
  }

  global.Util = Util;
  global.Store = {
    get: get, settings: settings, periods: periods, logFor: logFor,
    subscribe: subscribe, updateSettings: updateSettings,
    addPeriodStart: addPeriodStart, removePeriodStart: removePeriodStart,
    setLog: setLog, replaceAll: replaceAll, wipe: wipe,
    exportEncrypted: exportEncrypted, importEncrypted: importEncrypted
  };
})(window);
