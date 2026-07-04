/* chart.js — the layered "hormone aurora" behind the timeline.
   Draws estrogen / progesterone / LH / testosterone / FSH as glowing
   translucent bands, aligned to the same day→pixel mapping as the timeline. */
(function (global) {
  'use strict';
  var U = global.Util;

  var BANDS = [
    { key: 'estrogen',     color: [255, 92, 168] },  // pink
    { key: 'progesterone', color: [150, 108, 255] },  // violet
    { key: 'lh',           color: [80, 220, 255] },   // cyan
    { key: 'fsh',          color: [95, 230, 160] },   // green
    { key: 'testosterone', color: [255, 186, 90] }    // amber
  ];
  var HMAX = 1.35;

  // opts: { centerDate, centerX, dayWidth }
  function draw(ctx, w, h, opts) {
    ctx.clearRect(0, 0, w, h);
    if (!Store.periods().length) return;

    var centerDate = opts.centerDate, centerX = opts.centerX, dayWidth = opts.dayWidth;
    var baseY = h - 2;
    var top = 6;
    var step = 2;

    // Precompute a hormone sample at each x-pixel.
    var xs = [];
    for (var x = 0; x <= w; x += step) {
      var offset = (x - centerX) / dayWidth;             // days from centre (fractional)
      var near = U.addDays(centerDate, Math.round(offset));
      var a = Cycle.analyze(near);
      if (!a.hasData) { xs.push(null); continue; }
      var fracDay = a.cycleDay + (offset - Math.round(offset));
      xs.push({ x: x, h: Cycle.hormones(fracDay, a.cycleLength, a.ovulationDay) });
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';           // additive glow on dark bg
    BANDS.forEach(function (band) {
      var c = band.color;
      var grad = ctx.createLinearGradient(0, top, 0, baseY);
      grad.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.42)');
      grad.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.02)');

      ctx.beginPath();
      ctx.moveTo(0, baseY);
      var started = false;
      xs.forEach(function (s) {
        if (!s) return;
        var y = baseY - (s.h[band.key] / HMAX) * (baseY - top);
        if (!started) { ctx.lineTo(s.x, y); started = true; } else ctx.lineTo(s.x, y);
      });
      ctx.lineTo(w, baseY);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // bright crest line
      ctx.beginPath();
      var first = true;
      xs.forEach(function (s) {
        if (!s) return;
        var y = baseY - (s.h[band.key] / HMAX) * (baseY - top);
        if (first) { ctx.moveTo(s.x, y); first = false; } else ctx.lineTo(s.x, y);
      });
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    ctx.restore();
  }

  global.Chart = { draw: draw };
})(window);
