/* cycle.js — cycle math: averages, phase detection, predictions, hormones.
   Pure functions over Store's data. Predictions are estimates, never medical. */
(function (global) {
  'use strict';
  var U = global.Util;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Gaps (in days) between consecutive logged period starts, filtered to sane values.
  function gaps() {
    var starts = Store.periods().map(function (p) { return U.fromISO(p.start); });
    var g = [];
    for (var i = 1; i < starts.length; i++) {
      var d = U.daysBetween(starts[i - 1], starts[i]);
      if (d >= 15 && d <= 60) g.push(d);
    }
    return g;
  }

  function avgCycleLength() {
    var s = Store.settings();
    if (s.learn) {
      var g = gaps();
      if (g.length) {
        var recent = g.slice(-6);
        var sum = recent.reduce(function (a, b) { return a + b; }, 0);
        return Math.round(sum / recent.length);
      }
    }
    return s.cycleLength || 28;
  }

  function avgPeriodLength() {
    var s = Store.settings();
    if (s.learn) {
      var lens = Store.periods().filter(function (p) { return p.end; })
        .map(function (p) { return U.daysBetween(U.fromISO(p.start), U.fromISO(p.end)) + 1; })
        .filter(function (n) { return n >= 1 && n <= 12; });
      if (lens.length) {
        var sum = lens.reduce(function (a, b) { return a + b; }, 0);
        return Math.round(sum / lens.length);
      }
    }
    return s.periodLength || 5;
  }

  // The most recent logged period start on or before `date`, as a Date (or null).
  function loggedStartOnOrBefore(date) {
    var starts = Store.periods().map(function (p) { return U.fromISO(p.start); });
    var best = null;
    starts.forEach(function (d) { if (U.daysBetween(d, date) >= 0 && (!best || d > best)) best = d; });
    return best;
  }
  function loggedStartAfter(date) {
    var starts = Store.periods().map(function (p) { return U.fromISO(p.start); });
    var best = null;
    starts.forEach(function (d) { if (U.daysBetween(date, d) > 0 && (!best || d < best)) best = d; });
    return best;
  }
  function anchorStart() {
    // Earliest reference we can project from: latest logged start overall.
    var starts = Store.periods().map(function (p) { return U.fromISO(p.start); });
    if (!starts.length) return null;
    return starts.reduce(function (a, b) { return b > a ? b : a; });
  }

  // The start of the cycle that contains `date`.
  //  • between logged starts → the logged start (real cycle)
  //  • before the first logged start → projected backward
  //  • on/after the last logged start → projected forward by whole cycles,
  //    so future weeks roll into predicted cycles instead of one endless one.
  function cycleStartFor(date, L) {
    var starts = Store.periods().map(function (p) { return U.fromISO(p.start); })
      .sort(function (a, b) { return a - b; });
    if (!starts.length) return null;
    var first = starts[0], last = starts[starts.length - 1];

    if (U.daysBetween(date, first) > 0) {            // date is before the first period
      var back = Math.floor(U.daysBetween(first, date) / L);   // negative
      return { start: U.addDays(first, back * L), predicted: true };
    }
    if (U.daysBetween(last, date) >= 0) {            // date is on/after the last period
      var fwd = Math.floor(U.daysBetween(last, date) / L);
      return { start: U.addDays(last, fwd * L), predicted: fwd >= 1 };
    }
    // date sits between two logged starts — use the one just before it
    var best = first;
    starts.forEach(function (s) { if (U.daysBetween(s, date) >= 0 && s > best) best = s; });
    return { start: best, predicted: false };
  }

  // First predicted-or-logged period start that is >= date.
  function upcomingStart(date) {
    var loggedNext = loggedStartAfter(date);
    var loggedNow = loggedStartOnOrBefore(date);
    if (loggedNow && U.daysBetween(loggedNow, date) === 0) return loggedNow; // date IS a start
    var anchor = anchorStart();
    if (!anchor) return null;
    var L = avgCycleLength();
    var next = anchor;
    while (U.daysBetween(date, next) < 0) next = U.addDays(next, L);
    // prefer an actual logged start if it comes first
    if (loggedNext && (U.daysBetween(date, loggedNext) < U.daysBetween(date, next))) return loggedNext;
    return next;
  }

  function analyze(date) {
    date = U.startOfDay(date);
    var s = Store.settings();
    if (!Store.periods().length) {
      return { hasData: false };
    }
    var L = avgCycleLength();
    var P = avgPeriodLength();
    var cs = cycleStartFor(date, L);
    if (!cs) return { hasData: false };

    // If the next logged start is known, use the real cycle length for this cycle.
    var nextLogged = loggedStartAfter(cs.start);
    var thisLen = L;
    if (nextLogged) {
      var real = U.daysBetween(cs.start, nextLogged);
      if (real >= 15 && real <= 60) thisLen = real;
    }
    var ovDay = clamp(thisLen - 14, P + 2, thisLen - 1);
    var day = U.daysBetween(cs.start, date) + 1;

    var phase;
    if (day <= P) phase = 'menstrual';
    else if (day >= ovDay - 1 && day <= ovDay + 1) phase = 'ovulation';
    else if (day < ovDay - 1) phase = 'follicular';
    else phase = 'luteal';

    var isFertile = day >= ovDay - 5 && day <= ovDay + 1;
    var up = upcomingStart(date);

    return {
      hasData: true,
      date: date,
      cycleStart: cs.start,
      predicted: cs.predicted,
      cycleLength: thisLen,
      periodLength: P,
      cycleDay: day,
      ovulationDay: ovDay,
      phase: phase,
      isMenstruating: day <= P,
      isFertile: isFertile,
      isOvulation: day === ovDay,
      nextStart: up,
      daysUntilNextPeriod: up ? U.daysBetween(date, up) : null
    };
  }

  /* ---------- hormone model (0..1 relative levels) for the wave chart ---------- */
  function gauss(x, mu, sigma) { var d = (x - mu) / sigma; return Math.exp(-0.5 * d * d); }
  function hormones(day, L, ovDay) {
    var t = day;
    // estrogen: dominant follicular peak just before ovulation + softer luteal bump
    var estrogen = 0.12 + 0.9 * gauss(t, ovDay - 1, 3.2) + 0.35 * gauss(t, ovDay + 6, 5);
    // progesterone: near-zero pre-ovulation, broad luteal peak
    var prog = 0.06 + 0.95 * gauss(t, ovDay + 6, 4.5);
    if (t < ovDay) prog *= 0.25;
    // LH: sharp ovulatory surge
    var lh = 0.05 + 0.95 * gauss(t, ovDay, 1.1);
    // FSH: early-follicular rise + tiny ovulatory blip
    var fsh = 0.2 + 0.5 * gauss(t, 2, 3) + 0.4 * gauss(t, ovDay, 1.4);
    // testosterone: gentle mid-cycle lift
    var testo = 0.25 + 0.45 * gauss(t, ovDay, 4);
    return {
      estrogen: clamp(estrogen, 0, 1.35),
      progesterone: clamp(prog, 0, 1.1),
      lh: clamp(lh, 0, 1),
      fsh: clamp(fsh, 0, 1),
      testosterone: clamp(testo, 0, 1)
    };
  }

  global.Cycle = {
    avgCycleLength: avgCycleLength,
    avgPeriodLength: avgPeriodLength,
    analyze: analyze,
    upcomingStart: upcomingStart,
    hormones: hormones
  };
})(window);
