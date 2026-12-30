/* Everything is synthesized. Nothing plays before the first press. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  var PADS = [
    [0, 7, 16],
    [-3, 4, 12],
    [-7, 5, 9],
    [-5, 2, 11]
  ];
  var context = null;
  var master = null;
  var effects = null;
  var music = null;
  var noise = null;
  var soundOn = true;
  var musicOn = true;
  var held = false;
  var beat = 0;
  var nextBeat = 0;
  var lastTap = 0;

  function pitch(steps) {
    return 220 * Math.pow(2, steps / 12);
  }

  function start() {
    if (!context) {
      var Maker = window.AudioContext || window.webkitAudioContext;
      if (!Maker) return;
      try {
        context = new Maker();
      } catch (error) {
        context = null;
        return;
      }
      master = context.createGain();
      master.gain.value = 0;
      var limiter = context.createDynamicsCompressor();
      master.connect(limiter);
      limiter.connect(context.destination);
      effects = context.createGain();
      effects.gain.value = 0.55;
      effects.connect(master);
      music = context.createGain();
      music.gain.value = 0;
      music.connect(master);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      var data = noise.getChannelData(0);
      for (var i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    apply();
  }

  function apply() {
    if (!context) return;
    var audible = soundOn && !held;
    if (audible && context.state === "suspended") context.resume().catch(function () {});
    if (!audible && context.state === "running") context.suspend().catch(function () {});
    master.gain.setTargetAtTime(audible ? 0.8 : 0, context.currentTime, 0.03);
    music.gain.setTargetAtTime(musicOn ? 0.3 : 0, context.currentTime, 0.4);
  }

  function ready() {
    return context && soundOn && !held && context.state === "running";
  }

  function tone(frequency, options) {
    var at = context.currentTime + (options.delay || 0);
    var osc = context.createOscillator();
    var gain = context.createGain();
    osc.type = options.type || "sine";
    osc.frequency.setValueAtTime(frequency, at);
    if (options.slide) osc.frequency.exponentialRampToValueAtTime(options.slide, at + options.length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(options.level, at + (options.attack || 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + options.length);
    osc.connect(gain);
    gain.connect(options.bus || effects);
    osc.start(at);
    osc.stop(at + options.length + 0.05);
  }

  function hiss(options) {
    var at = context.currentTime + (options.delay || 0);
    var source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    var filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = options.q || 1;
    filter.frequency.setValueAtTime(options.from, at);
    filter.frequency.exponentialRampToValueAtTime(options.to, at + options.length);
    var gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(options.level, at + (options.attack || 0.01));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + options.length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(effects);
    source.start(at, Math.random() * 0.5);
    source.stop(at + options.length + 0.05);
  }

  /* A struck glazed cup: a fundamental with two uneven partials. */
  function ceramic(frequency, level, delay) {
    tone(frequency, { level: level, length: 0.5, delay: delay });
    tone(frequency * 2.76, { level: level * 0.45, length: 0.22, delay: delay });
    tone(frequency * 5.4, { level: level * 0.2, length: 0.09, delay: delay });
  }

  function chord(steps, gap, level) {
    steps.forEach(function (step, index) {
      ceramic(pitch(step), level, index * gap);
    });
  }

  var sounds = {
    tap: function (heat) {
      var now = context.currentTime;
      if (now - lastTap < 0.035) return;
      lastTap = now;
      var step = SCALE[Math.min(SCALE.length - 1, Math.floor(heat * (SCALE.length - 1)))];
      tone(pitch(step - 12), { type: "triangle", level: 0.26, length: 0.16, slide: pitch(step - 13) });
      tone(pitch(step + 12), { level: 0.08 + heat * 0.06, length: 0.12 });
    },
    place: function (type) {
      ceramic(pitch(SCALE[(type || 0) % SCALE.length] + 12), 0.24);
      hiss({ from: 900, to: 300, length: 0.12, level: 0.12 });
    },
    level: function (count) {
      ceramic(pitch(14), 0.16);
      ceramic(pitch(count > 1 ? 21 : 19), 0.16, 0.06);
    },
    double: function () {
      chord([12, 16, 19, 24], 0.055, 0.17);
    },
    remove: function () {
      tone(330, { type: "triangle", level: 0.2, length: 0.2, slide: 150 });
    },
    move: function () {
      ceramic(pitch(9), 0.15);
    },
    select: function () {
      tone(pitch(12), { level: 0.09, length: 0.07 });
    },
    deny: function () {
      tone(130, { type: "square", level: 0.06, length: 0.1 });
      tone(116, { type: "square", level: 0.06, length: 0.12, delay: 0.08 });
    },
    ring: function () {
      hiss({ from: 180, to: 2400, length: 1, level: 0.3, attack: 0.3 });
      tone(55, { level: 0.5, length: 1.2, slide: 82 });
      chord([0, 7, 12, 16, 19, 24], 0.09, 0.16);
    },
    flare: function () {
      tone(pitch(24), { level: 0.08, length: 0.5, attack: 0.1 });
      tone(pitch(31), { level: 0.06, length: 0.6, attack: 0.1, delay: 0.15 });
    },
    burst: function () {
      hiss({ from: 3000, to: 400, length: 0.6, level: 0.3 });
      chord([7, 12, 16, 19, 23, 26], 0.045, 0.17);
    },
    medal: function () {
      chord([12, 19, 16, 24], 0.09, 0.14);
    },
    refire: function () {
      hiss({ from: 120, to: 5000, length: 1.4, level: 0.42, attack: 1 });
      tone(40, { type: "triangle", level: 0.6, length: 2.4, slide: 30, delay: 1.2 });
      hiss({ from: 2600, to: 90, length: 1.9, level: 0.5, delay: 1.2 });
      [0, 7, 12, 16, 19].forEach(function (step, index) {
        ceramic(pitch(step + 12), 0.16, 1.5 + index * 0.12);
      });
    }
  };

  function play(name, value) {
    if (ready() && sounds[name]) sounds[name](value);
  }

  /* Schedules one slow chord and a few sparse notes at a time. */
  function tick() {
    if (!ready() || !musicOn || context.currentTime < nextBeat) return;
    var pad = PADS[beat % PADS.length];
    nextBeat = context.currentTime + 7.5;
    beat += 1;
    pad.forEach(function (step, index) {
      tone(pitch(step - 12), { type: "triangle", level: 0.2, length: 10, attack: 3, bus: music, delay: index * 0.2 });
      tone(pitch(step - 12) * 1.004, { level: 0.14, length: 10, attack: 3.4, bus: music });
    });
    for (var i = 0; i < 4; i += 1) {
      if (Math.random() < 0.65) {
        var note = pad[Math.floor(Math.random() * pad.length)] + 12 * (1 + Math.round(Math.random()));
        tone(pitch(note), { level: 0.14, length: 1.8, attack: 0.01, bus: music, delay: 1 + i * 1.5 + Math.random() * 0.2 });
      }
    }
  }

  SK.Audio = {
    start: start,
    play: play,
    tick: tick,
    setSound: function (value) {
      soundOn = value;
      apply();
    },
    setMusic: function (value) {
      musicOn = value;
      apply();
    },
    hold: function (value) {
      held = value;
      apply();
    },
    state: function () {
      return { started: Boolean(context), state: context ? context.state : "none", held: held, sound: soundOn };
    }
  };
})();
