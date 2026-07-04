/* app.js — glue: renders the hub/decode, wires navigation, logging,
   calendar, insights, settings, encrypted backup, onboarding, reminders. */
(function () {
  'use strict';
  var U = window.Util;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var FLOW = ['Spotting', 'Light', 'Medium', 'Heavy'];
  var MOOD = ['Calm', 'Happy', 'Energetic', 'Confident', 'Irritable', 'Anxious', 'Sad', 'Sensitive', 'Foggy'];
  var SYMPTOMS = ['Cramps', 'Headache', 'Bloating', 'Tender breasts', 'Backache', 'Fatigue', 'Nausea', 'Acne', 'Cravings', 'Insomnia', 'Dizziness'];
  var INTIMACY = ['None', 'Protected', 'Unprotected', 'Solo'];
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  function isPeriodStart(date) {
    return Store.periods().some(function (p) { return U.daysBetween(U.fromISO(p.start), date) === 0; });
  }

  /* ---------------- hero: hub + phase pills + decode ---------------- */
  function renderPhasePills(a) {
    var pills = [
      ['menstrual', 'Menstrual'], ['follicular', 'Follicular'],
      ['ovulation', 'Ovulation'], ['luteal', 'Luteal']
    ];
    $('#phasePills').innerHTML = pills.map(function (p) {
      var on = a.hasData && a.phase === p[0];
      return '<span class="pill ph-' + p[0] + (on ? ' is-on' : '') + '">' + p[1] + '</span>';
    }).join('');
  }

  function renderHub(date, a) {
    var sub = '', label = 'PERIOD IN', value = '—', unit = '';
    if (!a.hasData) {
      label = 'WELCOME'; value = '☾'; unit = ''; sub = 'tap add period';
    } else if (a.isMenstruating && !a.predicted) {
      label = 'ON YOUR PERIOD'; value = a.cycleDay; unit = a.cycleDay === 1 ? 'day' : 'days';
    } else {
      var d = a.daysUntilNextPeriod;
      if (d === 0) { label = 'PERIOD'; value = 'due'; unit = 'today'; }
      else { label = 'PERIOD IN'; value = d; unit = d === 1 ? 'day' : 'days'; }
      if (a.isOvulation) sub = 'ovulation day';
      else if (a.isFertile) sub = 'fertile window';
      else if (a.phase === 'luteal' && d <= 3) sub = 'PMS window';
      else if (a.isMenstruating && a.predicted) sub = 'period predicted';
    }
    $('#hubSub').textContent = sub;
    $('#hubSub').style.visibility = sub ? 'visible' : 'hidden';
    $('#hubLabel').textContent = label;
    $('#hubValue').textContent = value;
    $('#hubUnit').textContent = unit;
    $('#hubAction').textContent = isPeriodStart(date) ? 'Remove period' : 'Add period';
    $('#dial').dataset.phase = a.hasData ? a.phase : 'none';
  }

  function renderDecode(a) {
    var d = Decode.decode(a);
    var star = $('#decodeStar');
    if (d.star) { star.hidden = false; star.textContent = '✦ ' + d.star; }
    else star.hidden = true;
    $('#decodeTitle').textContent = d.title;
    $('#decodeBody').textContent = d.body;
  }

  function onSelect(date, a) {
    renderHub(date, a);
    renderPhasePills(a);
    renderDecode(a);
  }

  /* ---------------- navigation / overlays ---------------- */
  function openOverlay(id) { var o = $(id); o.classList.add('is-open'); o.setAttribute('aria-hidden', 'false'); }
  function closeOverlay(el) { el.classList.remove('is-open'); el.setAttribute('aria-hidden', 'true'); }
  function closeAll() { $$('.view-overlay, .sheet').forEach(closeOverlay); }

  function setTab(tab) {
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.tab === tab); });
  }

  function handleTab(tab) {
    if (tab === 'home') { closeAll(); setTab('home'); return; }
    if (tab === 'log') { openLog(Dial.getSelectedDate()); return; }
    if (tab === 'calendar') { closeAll(); setTab('calendar'); renderCalendar(); openOverlay('#viewCalendar'); return; }
    if (tab === 'insights') { closeAll(); setTab('insights'); renderInsights(); openOverlay('#viewInsights'); return; }
    if (tab === 'settings') { closeAll(); setTab('settings'); renderSettings(); openOverlay('#viewSettings'); return; }
  }

  /* ---------------- log sheet ---------------- */
  var logDate;
  function chipRow(container, items, selected, multi) {
    container.innerHTML = '';
    items.forEach(function (label) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = label;
      var on = multi ? (selected || []).indexOf(label) >= 0 : selected === label;
      if (on) b.classList.add('on');
      b.addEventListener('click', function () {
        if (multi) { b.classList.toggle('on'); }
        else {
          var wasOn = b.classList.contains('on');
          $$('.chip', container).forEach(function (c) { c.classList.remove('on'); });
          if (!wasOn) b.classList.add('on');
        }
      });
      container.appendChild(b);
    });
  }
  function chipValues(container, multi) {
    var on = $$('.chip.on', container).map(function (c) { return c.textContent; });
    return multi ? on : (on[0] || null);
  }

  function openLog(date) {
    logDate = U.startOfDay(date);
    var log = Store.logFor(U.toISO(logDate)) || {};
    var isToday = U.daysBetween(U.today(), logDate) === 0;
    $('#logDateLabel').textContent = isToday ? 'Today · ' + fmtDate(logDate) : fmtDate(logDate);
    chipRow($('#logFlow'), FLOW, log.flow, false);
    chipRow($('#logMood'), MOOD, log.mood, true);
    chipRow($('#logSymptoms'), SYMPTOMS, log.symptoms, true);
    chipRow($('#logIntimacy'), INTIMACY, log.intimacy, false);
    $('#logNote').value = log.note || '';
    $('#logPeriodToggle').textContent = isPeriodStart(logDate) ? 'Remove period start' : 'Mark period start';
    openOverlay('#sheetLog');
  }
  function saveLog() {
    Store.setLog(U.toISO(logDate), {
      flow: chipValues($('#logFlow'), false),
      mood: chipValues($('#logMood'), true),
      symptoms: chipValues($('#logSymptoms'), true),
      intimacy: chipValues($('#logIntimacy'), false),
      note: $('#logNote').value.trim()
    });
    closeAll(); setTab('home');
    Dial.refresh();
  }

  /* ---------------- add / remove period ---------------- */
  function togglePeriod(date) {
    var iso = U.toISO(date);
    if (isPeriodStart(date)) {
      Store.removePeriodStart(iso);
    } else {
      var end = U.toISO(U.addDays(date, Math.max(0, Cycle.avgPeriodLength() - 1)));
      Store.addPeriodStart(iso, end);
    }
    Dial.refresh();
  }

  /* ---------------- calendar ---------------- */
  var calMonth;
  function renderCalendar() {
    if (!calMonth) calMonth = new Date(U.today().getFullYear(), U.today().getMonth(), 1);
    $('#calTitle').textContent = MONTHS[calMonth.getMonth()] + ' ' + calMonth.getFullYear();
    $('#calDow').innerHTML = ['S','M','T','W','T','F','S'].map(function (d) { return '<span>' + d + '</span>'; }).join('');
    var grid = $('#calGrid'); grid.innerHTML = '';
    var first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
    var startPad = first.getDay();
    var start = U.addDays(first, -startPad);
    for (var i = 0; i < 42; i++) {
      var d = U.addDays(start, i);
      var a = Cycle.analyze(d);
      var cell = document.createElement('button');
      cell.className = 'cal-cell';
      if (d.getMonth() !== calMonth.getMonth()) cell.classList.add('dim');
      if (U.daysBetween(U.today(), d) === 0) cell.classList.add('is-today');
      if (a.hasData) {
        if (a.isMenstruating) cell.classList.add(a.predicted ? 'predicted' : 'period');
        else if (a.isOvulation) cell.classList.add('ovul');
        else if (a.isFertile) cell.classList.add('fertile');
      }
      if (Store.logFor(U.toISO(d))) cell.classList.add('has-log');
      cell.innerHTML = '<span>' + d.getDate() + '</span>';
      (function (dd) {
        cell.addEventListener('click', function () {
          closeAll(); setTab('home'); Dial.setSelectedDate(dd, true);
        });
      })(d);
      grid.appendChild(cell);
    }
  }

  /* ---------------- insights ---------------- */
  function renderInsights() {
    var body = $('#insightsBody');
    var periods = Store.periods();
    if (!periods.length) { body.innerHTML = '<p class="muted">Log a period to unlock insights.</p>'; return; }
    var L = Cycle.avgCycleLength(), P = Cycle.avgPeriodLength();
    var up = Cycle.upcomingStart(U.today());
    var a = Cycle.analyze(U.today());
    var ov = a.hasData ? U.addDays(a.cycleStart, a.ovulationDay - 1) : null;

    var html = '<div class="stat-grid">';
    html += stat(L + '<small>days</small>', 'Avg cycle');
    html += stat(P + '<small>days</small>', 'Avg period');
    html += stat(up ? fmtShort(up) : '—', 'Next period');
    html += stat(ov ? fmtShort(ov) : '—', 'Est. ovulation');
    html += '</div>';

    // recent cycles
    var starts = periods.map(function (p) { return U.fromISO(p.start); });
    html += '<h3 class="section-h">Recent cycles</h3><ul class="cycle-list">';
    for (var i = starts.length - 1; i >= 1; i--) {
      var gap = U.daysBetween(starts[i - 1], starts[i]);
      html += '<li><span>' + fmtShort(starts[i - 1]) + ' → ' + fmtShort(starts[i]) + '</span><b>' + gap + ' days</b></li>';
    }
    if (starts.length === 1) html += '<li class="muted">Log one more period to see cycle lengths.</li>';
    html += '</ul>';
    html += '<p class="muted tiny">Predictions are estimates from your own history and typical cycle patterns. Not medical or contraceptive advice.</p>';
    body.innerHTML = html;
  }
  function stat(v, label) { return '<div class="stat"><div class="stat-v">' + v + '</div><div class="stat-l">' + label + '</div></div>'; }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    var s = Store.settings();
    var notif = ('Notification' in window) ? Notification.permission : 'unsupported';
    var body = $('#settingsBody');
    body.innerHTML = '' +
      '<h3 class="section-h">Cycle</h3>' +
      '<div class="row2">' +
        setNum('setCycle', 'Typical cycle length', s.cycleLength, 18, 45) +
        setNum('setPeriod', 'Typical period length', s.periodLength, 1, 12) +
      '</div>' +
      toggle('setLearn', 'Refine from my logged data', s.learn) +
      '<h3 class="section-h">Reminders</h3>' +
      '<p class="muted tiny">Reminders show when you open the app around the predicted date. A fully background alarm isn\'t possible in a private, server-less app — that\'s the privacy trade-off.</p>' +
      toggle('setRemind', 'Remind me before my period', s.remindPeriod) +
      setNum('setRemindDays', 'Days before', s.remindDaysBefore, 0, 7) +
      '<button class="btn ghost block" id="setNotif">' +
        (notif === 'granted' ? 'Notifications enabled ✓' : notif === 'unsupported' ? 'Notifications not supported' : 'Enable notifications') +
      '</button>' +
      '<h3 class="section-h">Data</h3>' +
      '<button class="btn ghost block" id="setBackup">Backup &amp; privacy…</button>' +
      '<button class="btn danger block" id="setWipe">Erase all data</button>' +
      '<span class="wipe-confirm" id="wipeConfirm" hidden>Tap again to permanently erase everything.</span>' +
      '<p class="muted tiny">v1 · offline · data stored only on this device.</p>';

    $('#setCycle').addEventListener('change', function () { Store.updateSettings({ cycleLength: clampInt(this.value, 18, 45) }); Dial.refresh(); });
    $('#setPeriod').addEventListener('change', function () { Store.updateSettings({ periodLength: clampInt(this.value, 1, 12) }); Dial.refresh(); });
    $('#setRemindDays').addEventListener('change', function () { Store.updateSettings({ remindDaysBefore: clampInt(this.value, 0, 7) }); });
    $('#setLearn').addEventListener('change', function () { Store.updateSettings({ learn: this.checked }); Dial.refresh(); });
    $('#setRemind').addEventListener('change', function () { Store.updateSettings({ remindPeriod: this.checked }); });
    $('#setNotif').addEventListener('click', function () {
      if (!('Notification' in window)) return;
      Notification.requestPermission().then(function () { renderSettings(); checkReminders(); });
    });
    $('#setBackup').addEventListener('click', function () { openOverlay('#sheetBackup'); });

    var wipeArmed = false;
    $('#setWipe').addEventListener('click', function () {
      if (!wipeArmed) { wipeArmed = true; $('#wipeConfirm').hidden = false; this.textContent = 'Confirm erase'; return; }
      Store.wipe(); location.reload();
    });
  }
  function setNum(id, label, val, min, max) {
    return '<div class="field"><label>' + label + '</label><input id="' + id + '" type="number" min="' + min + '" max="' + max + '" value="' + val + '" /></div>';
  }
  function toggle(id, label, on) {
    return '<label class="switch"><span>' + label + '</span><input id="' + id + '" type="checkbox" ' + (on ? 'checked' : '') + '/><i></i></label>';
  }
  function clampInt(v, lo, hi) { v = parseInt(v, 10) || lo; return Math.max(lo, Math.min(hi, v)); }

  /* ---------------- backup ---------------- */
  function setupBackup() {
    $('#bkExport').addEventListener('click', function () {
      var pass = $('#bkPass').value;
      if (pass.length < 6) { bkStatus('Use a passphrase of at least 6 characters.', true); return; }
      Store.exportEncrypted(pass).then(function (text) {
        var blob = new Blob([text], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'moonlog-' + U.toISO(U.today()) + '.moonlog';
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        bkStatus('Encrypted backup saved. Keep your passphrase safe — it can\'t be recovered.', false);
      }).catch(function (e) { bkStatus('Export failed: ' + e.message, true); });
    });
    $('#bkImport').addEventListener('click', function () { $('#bkFile').click(); });
    $('#bkFile').addEventListener('change', function () {
      var file = this.files[0]; if (!file) return;
      var pass = $('#bkPass').value;
      if (!pass) { bkStatus('Enter the passphrase for this backup first.', true); this.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        Store.importEncrypted(reader.result, pass).then(function () {
          bkStatus('Backup restored.', false);
          Dial.refresh();
          setTimeout(function () { closeAll(); setTab('home'); }, 700);
        }).catch(function () { bkStatus('Could not decrypt — wrong passphrase or file.', true); });
      };
      reader.readAsText(file);
      this.value = '';
    });
  }
  function bkStatus(msg, err) { var s = $('#bkStatus'); s.textContent = msg; s.className = 'muted small' + (err ? ' err' : ' ok'); }

  /* ---------------- onboarding ---------------- */
  function maybeOnboard() {
    if (Store.settings().onboarded) return false;
    $('#obMoon').innerHTML = Moon.svg(0.18, 92, { lit: '#fff' });
    $('#obLastStart').value = U.toISO(U.today());
    $('#obCycle').value = Store.settings().cycleLength;
    $('#obPeriod').value = Store.settings().periodLength;
    openOverlay('#onboard');
    $('#obStart').onclick = function () {
      var cycle = clampInt($('#obCycle').value, 18, 45);
      var period = clampInt($('#obPeriod').value, 1, 12);
      Store.updateSettings({ cycleLength: cycle, periodLength: period, onboarded: true });
      var last = $('#obLastStart').value;
      if (last) Store.addPeriodStart(last, U.toISO(U.addDays(U.fromISO(last), period - 1)));
      closeOverlay($('#onboard'));
      Dial.setSelectedDate(U.today(), true);
    };
    return true;
  }

  /* ---------------- reminders (best-effort, on open) ---------------- */
  function checkReminders() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var s = Store.settings();
    if (!s.remindPeriod) return;
    var up = Cycle.upcomingStart(U.today());
    if (!up) return;
    var left = U.daysBetween(U.today(), up);
    var todayISO = U.toISO(U.today());
    if (left >= 0 && left <= (s.remindDaysBefore || 0) && s.lastNotified !== todayISO) {
      try {
        new Notification('moonlog', {
          body: left === 0 ? 'Your period may start today.' : 'Your period is expected in ' + left + ' day' + (left === 1 ? '' : 's') + '.',
          icon: 'icons/icon-192.png'
        });
        Store.updateSettings({ lastNotified: todayISO });
      } catch (e) { /* notifications require a user gesture on some platforms */ }
    }
  }

  /* ---------------- starfield ---------------- */
  function stars() {
    var c = $('#stars'), ctx = c.getContext('2d');
    var dpr = Math.max(1, window.devicePixelRatio || 1), pts = [];
    function size() {
      c.width = innerWidth * dpr; c.height = innerHeight * dpr;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      pts = [];
      var n = Math.round(innerWidth * innerHeight / 5200);
      for (var i = 0; i < n; i++) pts.push({
        x: Math.random() * c.width, y: Math.random() * c.height,
        r: (Math.random() * 1.1 + 0.2) * dpr, a: Math.random(), s: Math.random() * 0.02 + 0.004
      });
    }
    function frame() {
      ctx.clearRect(0, 0, c.width, c.height);
      pts.forEach(function (p) {
        p.a += p.s; var alpha = 0.35 + Math.abs(Math.sin(p.a)) * 0.55;
        ctx.globalAlpha = alpha; ctx.fillStyle = '#dfe0ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      });
      requestAnimationFrame(frame);
    }
    size(); frame();
    window.addEventListener('resize', size);
  }

  /* ---------------- misc format ---------------- */
  function fmtDate(d) { return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function fmtShort(d) { return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }

  /* ---------------- boot ---------------- */
  function boot() {
    stars();
    Dial.init({
      dial: $('#dial'), ring: $('#ring'), timeline: $('#timeline'),
      chart: $('#chart'), ticks: $('#ticks')
    }, onSelect);

    // tabs
    $$('.tab').forEach(function (t) { t.addEventListener('click', function () { handleTab(t.dataset.tab); }); });
    // close buttons
    $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { closeAll(); setTab('home'); }); });
    // backdrop close
    $$('.sheet, .view-overlay').forEach(function (o) {
      o.addEventListener('click', function (e) { if (e.target === o) { closeAll(); setTab('home'); } });
    });

    $('#hubAction').addEventListener('click', function () { togglePeriod(Dial.getSelectedDate()); });
    $('#btnToday').addEventListener('click', function () { Dial.setSelectedDate(U.today(), true); });
    $('#btnBackup').addEventListener('click', function () { openOverlay('#sheetBackup'); });
    $('#logSave').addEventListener('click', saveLog);
    $('#logPeriodToggle').addEventListener('click', function () { togglePeriod(logDate); openLog(logDate); });
    $('#calPrev').addEventListener('click', function () { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
    $('#calNext').addEventListener('click', function () { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });
    setupBackup();

    Store.subscribe(function () { /* keep hero in sync after any data change */
      onSelect(Dial.getSelectedDate(), Cycle.analyze(Dial.getSelectedDate()));
    });

    maybeOnboard();
    checkReminders();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('SW failed', e); });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
