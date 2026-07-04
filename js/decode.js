/* decode.js — "Your Daily Decode": short, playful-but-factual blurbs
   keyed to the cycle phase. Deterministic per cycle-day so the text
   doesn't flicker when the view re-renders. All content ships offline. */
(function (global) {
  'use strict';

  var COPY = {
    menstrual: [
      { star: 'Estrogen', line: 'Day one energy. Hormones are at their floor, which is exactly why you may want the blanket, the tea, and none of the small talk. Rest is productive right now.' },
      { star: 'Estrogen', line: 'Your uterus is doing housekeeping and your body is running on low fuel. Iron-rich food and an early night are not indulgent — they are maintenance.' },
      { star: 'Estrogen', line: 'The bleed is winding down and estrogen is beginning its slow climb. You might notice the fog lifting a little. Ease back in, no sprinting.' },
      { star: 'Estrogen', line: 'Late menstrual days: energy is quietly returning. A gentle walk can do more for cramps than the couch. Keep it kind.' }
    ],
    follicular: [
      { star: 'Estrogen', line: 'Meet your hormone guest: Estrogen. It is climbing, and it brings focus, optimism and a longer fuse. A good week to start things, not just finish them.' },
      { star: 'Estrogen', line: 'Follicular phase — the "new project" energy window. Estrogen is boosting mood and verbal recall. Say yes to the ambitious idea.' },
      { star: 'Estrogen', line: 'Skin looks better, sleep comes easier, and your brain feels a size larger. Thank rising estrogen. Ride it while it lasts.' },
      { star: 'FSH', line: 'Behind the scenes, follicles are maturing and estrogen keeps rising. Physically you are trending toward your strongest, most social days.' }
    ],
    ovulation: [
      { star: 'Luteinising Hormone', line: 'Today\'s guest of honour: LH, arriving in a dramatic surge. This is peak-you — highest energy, sharpest mind, most magnetic. If you have a big ask, now.' },
      { star: 'Estrogen & Testosterone', line: 'Ovulation window. Estrogen peaks and a testosterone lift comes along for the ride: confidence, libido and drive all get a bump. Fertile days, if that matters to you.' },
      { star: 'Luteinising Hormone', line: 'The LH surge means an egg is on its way. Expect a small temperature rise soon. Peak fertility — plan accordingly, in whichever direction you like.' }
    ],
    luteal: [
      { star: 'Progesterone', line: 'New hormone guest: Progesterone, the calming one. Early luteal is steady and cosy. Good for deep, heads-down work and tidying loose ends.' },
      { star: 'Progesterone', line: 'Progesterone is rising and it wants warmth, routine and slightly more food. Appetite up is normal, not a failure. Feed the machine.' },
      { star: 'Progesterone', line: 'Mid-luteal plateau. You may feel a touch more inward and less tolerant of nonsense — that is chemistry, not you. Protect your energy.' },
      { star: 'Progesterone', line: 'Late luteal: progesterone is starting to drop and estrogen dips with it. PMS territory. Be generous with sleep, magnesium and self-forgiveness.' },
      { star: 'Progesterone', line: 'The pre-period stretch. Hormones are falling fast, which can crank up sensitivity and cravings. Your period is close — go gentle, it passes.' }
    ]
  };

  // Pick a line for the phase, varied by how far into the phase we are.
  function pick(list, seed) {
    return list[((seed % list.length) + list.length) % list.length];
  }

  function decode(a) {
    if (!a || !a.hasData) {
      return {
        title: 'Welcome',
        star: null,
        body: 'Add your last period start to begin. Everything you log stays on this device — nothing is sent anywhere.'
      };
    }
    var list = COPY[a.phase] || COPY.follicular;
    var entry;
    if (a.phase === 'menstrual') {
      entry = pick(list, a.cycleDay - 1);
    } else if (a.phase === 'luteal') {
      var into = a.cycleDay - (a.ovulationDay + 1);         // days into luteal
      var span = a.cycleLength - (a.ovulationDay + 1);
      var idx = Math.floor((into / Math.max(1, span)) * list.length);
      entry = pick(list, idx);
    } else if (a.phase === 'ovulation') {
      entry = pick(list, a.cycleDay - (a.ovulationDay - 1));
    } else {
      entry = pick(list, a.cycleDay);
    }
    return {
      title: 'Cycle Day ' + a.cycleDay + ' of ' + a.cycleLength,
      star: entry.star,
      body: entry.line
    };
  }

  var PHASE_LABEL = {
    menstrual: 'Menstrual', follicular: 'Follicular',
    ovulation: 'Ovulation', luteal: 'Luteal'
  };

  global.Decode = { decode: decode, PHASE_LABEL: PHASE_LABEL };
})(window);
