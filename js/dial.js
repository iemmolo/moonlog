/* dial.js — the moon-ring + timeline, wired as ONE scrubber.
   Turning the ring and dragging the timeline are the same gesture:
   both change the selected day; everything re-renders to that day. */
(function (global) {
  'use strict';
  var U = global.Util;

  var SLOTS_EACH_SIDE = 13;        // moons rendered on each side of "today"
  var ANGLE_PER_DAY = 12.5;        // degrees between adjacent day-moons
  var TICK_EACH_SIDE = 22;         // date labels each side of centre
  var DAY_WIDTH = 46;              // px per day on the timeline

  var el = {};                     // dom refs
  var onSelect = function () {};
  var selected;                    // selected Date (day granularity)
  var size = 0, cx = 0, cy = 0, R = 0, slotSize = 0;
  var slots = [];                  // persistent slot elements
  var dpr = Math.max(1, window.devicePixelRatio || 1);

  function init(refs, cb) {
    el = refs;
    onSelect = cb || onSelect;
    selected = U.today();
    buildSlots();
    layout();
    bindRing();
    bindTimeline();
    window.addEventListener('resize', function () { layout(); renderAll(false); });
    renderAll(false);
  }

  function getSelectedDate() { return selected; }
  function setSelectedDate(d, animate) {
    selected = U.startOfDay(d);
    renderAll(animate !== false);
  }

  /* ---------- slots ---------- */
  function buildSlots() {
    el.ring.innerHTML = '';
    slots = [];
    for (var k = -SLOTS_EACH_SIDE; k <= SLOTS_EACH_SIDE; k++) {
      var s = document.createElement('div');
      s.className = 'moon-slot';
      s.dataset.k = k;
      el.ring.appendChild(s);
      slots.push(s);
    }
  }

  function layout() {
    var box = el.dial.getBoundingClientRect();
    size = Math.min(box.width, box.height);
    cx = box.width / 2; cy = box.height / 2;
    slotSize = Math.max(18, size * 0.072);
    R = size / 2 - slotSize / 2 - 4;

    slots.forEach(function (s) {
      var k = +s.dataset.k;
      var theta = (90 + k * ANGLE_PER_DAY) * Math.PI / 180;   // 90° = bottom
      var x = cx + R * Math.cos(theta);
      var y = cy + R * Math.sin(theta);
      var scale = k === 0 ? 1.28 : 1;
      s.style.width = slotSize + 'px';
      s.style.height = slotSize + 'px';
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.setProperty('--sx', '-50%');
      s.style.setProperty('--sy', '-50%');
      s.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
      // fade the ends so the ring dissolves into the sky
      var fade = 1 - Math.min(1, Math.abs(k) / (SLOTS_EACH_SIDE + 1)) * 0.72;
      s.style.opacity = k === 0 ? 1 : fade.toFixed(2);
    });

    // timeline canvas sizing (hi-dpi)
    var tl = el.timeline.getBoundingClientRect();
    el.chart.width = Math.round(tl.width * dpr);
    el.chart.height = Math.round(tl.height * dpr);
    el.chart.style.width = tl.width + 'px';
    el.chart.style.height = tl.height + 'px';
  }

  function renderSlots() {
    slots.forEach(function (s) {
      var k = +s.dataset.k;
      var d = U.addDays(selected, k);
      var frac = Moon.phaseFraction(d);
      s.innerHTML = Moon.svg(frac, Math.round(slotSize), {
        lit: k === 0 ? '#ffffff' : '#efe9ff'
      });
      s.classList.toggle('is-selected', k === 0);
      // tint the moon's ring by the cycle phase on that day
      var a = Cycle.analyze(d);
      s.dataset.phase = a.hasData ? a.phase : '';
    });
  }

  function renderTicks() {
    var tlw = el.timeline.getBoundingClientRect().width;
    var centerX = tlw / 2;
    el.ticks.innerHTML = '';
    for (var k = -TICK_EACH_SIDE; k <= TICK_EACH_SIDE; k++) {
      var d = U.addDays(selected, k);
      var t = document.createElement('div');
      t.className = 'tick';
      t.style.left = (centerX + k * DAY_WIDTH) + 'px';
      var dow = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
      var dnum = d.getDate();
      var month = (dnum === 1 || k === -TICK_EACH_SIDE)
        ? '<em>' + ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()] + '</em>' : '';
      var a = Cycle.analyze(d);
      var cls = a.hasData ? (' ph-' + a.phase) : '';
      if (a.hasData && a.isMenstruating) cls += ' is-period';
      t.className = 'tick' + cls + (k === 0 ? ' is-center' : '');
      t.innerHTML = '<span class="dow">' + dow + '</span><span class="dnum">' + dnum + '</span>' + month;
      el.ticks.appendChild(t);
    }
  }

  function renderChart() {
    var tl = el.timeline.getBoundingClientRect();
    var ctx = el.chart.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Chart.draw(ctx, tl.width, tl.height, {
      centerDate: selected, centerX: tl.width / 2, dayWidth: DAY_WIDTH
    });
  }

  function clearPreview(animate) {
    var t = animate ? 'transform .32s cubic-bezier(.22,1,.36,1)' : 'none';
    el.ring.style.transition = t;
    el.ticks.style.transition = t;
    el.chart.style.transition = t;
    el.ring.style.transform = 'rotate(0deg)';
    el.ticks.style.transform = 'translateX(0px)';
    el.chart.style.transform = 'translateX(0px)';
  }

  function renderAll(animate) {
    renderSlots();
    renderTicks();
    renderChart();
    clearPreview(animate);
    onSelect(selected, Cycle.analyze(selected), { live: false });
  }

  /* ---------- shared drag machinery ---------- */
  function preview(dayDelta) {
    el.ring.style.transition = 'none';
    el.ticks.style.transition = 'none';
    el.chart.style.transition = 'none';
    el.ring.style.transform = 'rotate(' + (dayDelta * ANGLE_PER_DAY) + 'deg)';
    var px = -dayDelta * DAY_WIDTH;
    el.ticks.style.transform = 'translateX(' + px + 'px)';
    el.chart.style.transform = 'translateX(' + px + 'px)';
    // live readout for the previewed day (no heavy re-render)
    var previewDay = U.addDays(selected, Math.round(dayDelta));
    onSelect(previewDay, Cycle.analyze(previewDay), { live: true });
  }
  function commit(dayDelta) {
    var days = Math.round(dayDelta);
    if (days !== 0) selected = U.addDays(selected, days);
    renderAll(true);
  }

  /* ---------- ring: angular drag ---------- */
  function bindRing() {
    var dragging = false, startAngle = 0, accum = 0;
    function angleAt(ev) {
      var b = el.dial.getBoundingClientRect();
      return Math.atan2(ev.clientY - (b.top + cy), ev.clientX - (b.left + cx)) * 180 / Math.PI;
    }
    el.ring.addEventListener('pointerdown', function (ev) {
      dragging = true; accum = 0; startAngle = angleAt(ev);
      el.ring.setPointerCapture(ev.pointerId);
      el.dial.classList.add('is-dragging');
    });
    el.ring.addEventListener('pointermove', function (ev) {
      if (!dragging) return;
      var a = angleAt(ev);
      var d = a - startAngle;
      while (d > 180) d -= 360; while (d < -180) d += 360;
      startAngle = a; accum += d;
      // turning the ring clockwise (positive angle) pulls future days down
      preview(-accum / ANGLE_PER_DAY);
    });
    function end() {
      if (!dragging) return; dragging = false;
      el.dial.classList.remove('is-dragging');
      commit(-accum / ANGLE_PER_DAY);
    }
    el.ring.addEventListener('pointerup', end);
    el.ring.addEventListener('pointercancel', end);
  }

  /* ---------- timeline: horizontal drag + wheel ---------- */
  function bindTimeline() {
    var dragging = false, startX = 0, moved = 0;
    el.timeline.addEventListener('pointerdown', function (ev) {
      dragging = true; startX = ev.clientX; moved = 0;
      el.timeline.setPointerCapture(ev.pointerId);
      el.dial.classList.add('is-dragging');
    });
    el.timeline.addEventListener('pointermove', function (ev) {
      if (!dragging) return;
      moved = ev.clientX - startX;
      preview(-moved / DAY_WIDTH);
    });
    function end() {
      if (!dragging) return; dragging = false;
      el.dial.classList.remove('is-dragging');
      commit(-moved / DAY_WIDTH);
    }
    el.timeline.addEventListener('pointerup', end);
    el.timeline.addEventListener('pointercancel', end);

    var wheelAccum = 0, wheelTimer = null;
    el.timeline.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      wheelAccum += (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY);
      preview(wheelAccum / DAY_WIDTH);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(function () {
        commit(wheelAccum / DAY_WIDTH); wheelAccum = 0;
      }, 90);
    }, { passive: false });
  }

  global.Dial = {
    init: init,
    setSelectedDate: setSelectedDate,
    getSelectedDate: getSelectedDate,
    refresh: function () { layout(); renderAll(false); }
  };
})(window);
