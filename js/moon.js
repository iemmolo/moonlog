/* moon.js — real lunar-phase math + SVG moon rendering.
   Everything here is pure; no state, no storage. */
(function (global) {
  'use strict';

  var SYNODIC = 29.530588853;               // mean length of a lunar month (days)
  var REF_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon (ms)

  // Fraction 0..1 through the lunar cycle for a given Date.
  // 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter.
  function phaseFraction(date) {
    var days = (date.getTime() - REF_NEW_MOON) / 86400000;
    var f = (days / SYNODIC) % 1;
    return f < 0 ? f + 1 : f;
  }

  // Illuminated fraction of the disc, 0 (new) .. 1 (full).
  function illumination(fraction) {
    return (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  }

  var PHASE_NAMES = [
    'New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous',
    'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'
  ];
  function phaseName(fraction) {
    // 8 buckets centred on the canonical phases.
    var i = Math.floor(((fraction + 1 / 16) % 1) * 8) % 8;
    return PHASE_NAMES[i];
  }

  // Build an <svg> string for a moon at the given lunar fraction.
  // lit = colour of the sunlit limb, dark = shadowed side.
  function svg(fraction, size, opts) {
    opts = opts || {};
    var lit = opts.lit || '#f6f1ff';
    var dark = opts.dark || '#2a2350';
    var rim = opts.rim || 'rgba(255,255,255,0.12)';
    var R = size / 2;
    var cx = R, cy = R;
    var p = ((fraction % 1) + 1) % 1;

    var cosv = Math.cos(2 * Math.PI * p);
    var rx = R * Math.abs(cosv);
    var outerSweep, innerSweep;
    if (p <= 0.5) {                 // waxing → lit limb on the right
      outerSweep = 1;
      innerSweep = cosv > 0 ? 1 : 0;
    } else {                        // waning → lit limb on the left
      outerSweep = 0;
      innerSweep = cosv > 0 ? 0 : 1;
    }

    var top = (cy - R), bot = (cy + R);
    var d = 'M' + cx + ' ' + top +
            ' A' + R + ' ' + R + ' 0 0 ' + outerSweep + ' ' + cx + ' ' + bot +
            ' A' + rx + ' ' + R + ' 0 0 ' + innerSweep + ' ' + cx + ' ' + top + ' Z';

    var gid = 'mg' + Math.random().toString(36).slice(2, 7);
    return '' +
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true">' +
        '<defs>' +
          '<radialGradient id="' + gid + '" cx="38%" cy="34%" r="72%">' +
            '<stop offset="0%" stop-color="' + lit + '"/>' +
            '<stop offset="78%" stop-color="' + lit + '"/>' +
            '<stop offset="100%" stop-color="' + shade(lit) + '"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (R - 0.5) + '" fill="' + dark + '"/>' +
        '<path d="' + d + '" fill="url(#' + gid + ')"/>' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + (R - 0.5) + '" fill="none" stroke="' + rim + '" stroke-width="1"/>' +
      '</svg>';
  }

  // Slightly darken a hex colour for the disc's outer falloff.
  function shade(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    var n = parseInt(m[1], 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r * 0.72); g = Math.round(g * 0.72); b = Math.round(b * 0.78);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  global.Moon = {
    phaseFraction: phaseFraction,
    illumination: illumination,
    phaseName: phaseName,
    svg: svg
  };
})(window);
