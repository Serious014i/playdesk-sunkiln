/* Rules only: no DOM, no clock reads. main.js passes the time in. */
(function (root) {
  "use strict";

  var SK = (root.SK = root.SK || {});
  var BN = SK.BN;
  var TUNE = SK.TUNE;
  var MODULES = SK.MODULES;
  var TYPE = {};
  MODULES.forEach(function (module, index) {
    TYPE[module.id] = index;
  });

  var DIRECTIONS = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1]
  ];

  /* Cell 0 is the star. Rings follow in order, so "open" is a prefix of the list. */
  var CELLS = [];
  var LOOKUP = {};

  function addCell(q, r) {
    var ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    LOOKUP[q + "," + r] = CELLS.length;
    CELLS.push({ index: CELLS.length, q: q, r: r, ring: ring, near: [], lines: [] });
  }

  addCell(0, 0);
  for (var ring = 1; ring <= SK.MAX_RING; ring += 1) {
    var q = 0;
    var r = -ring;
    for (var side = 0; side < 6; side += 1) {
      for (var step = 0; step < ring; step += 1) {
        addCell(q, r);
        q += DIRECTIONS[side][0];
        r += DIRECTIONS[side][1];
      }
    }
  }

  function linkCells() {
    CELLS.forEach(function (cell) {
      DIRECTIONS.forEach(function (dir) {
        var next = LOOKUP[cell.q + dir[0] + "," + (cell.r + dir[1])];
        if (next !== undefined) cell.near.push(next);
        for (var far = 1; far <= SK.MAX_RING * 2; far += 1) {
          var hit = LOOKUP[cell.q + dir[0] * far + "," + (cell.r + dir[1] * far)];
          if (hit === undefined) break;
          cell.lines.push(hit);
        }
      });
    });
  }

  function openCount(ringCount) {
    return 1 + 3 * ringCount * (ringCount + 1);
  }

  function zeros(count) {
    return new Array(count).fill(0);
  }

  function newState() {
    return {
      version: 1,
      energy: BN.ZERO,
      runEarned: BN.ZERO,
      allEarned: BN.ZERO,
      peak: BN.ZERO,
      runPeak: BN.ZERO,
      board: new Array(CELLS.length).fill(-1),
      levels: zeros(MODULES.length),
      star: 0,
      ring: 1,
      glaze: BN.ZERO,
      glazeTotal: BN.ZERO,
      nodes: {},
      ever: 0,
      refires: 0,
      achievements: {},
      taps: 0,
      flares: 0,
      runTime: 0,
      playTime: 0,
      fastest: 0,
      heatFull: false,
      cameBack: false,
      blueprint: null,
      history: { step: 1, points: [] },
      settings: { sound: true, music: true, calm: false, scientific: false, plan: true, tuner: true },
      stormWait: 0,
      savedAt: 0
    };
  }

  function levelPower(level) {
    var doubles = Math.floor(level / TUNE.levelDouble);
    return BN.from(2)
      .pow(doubles)
      .mul(1 + TUNE.levelLinear * level);
  }

  function Game(state) {
    this.state = state || newState();
    this.heat = 0;
    this.heatIdle = 0;
    this.flare = null;
    this.flareIn = 25;
    this.boosts = [];
    this.storm = 0;
    this.stokerClock = 0;
    this.autoClock = 0;
    this.historyClock = 0;
    this.medalClock = 0;
    this.revision = 0;
    this.random = Math.random;
    this.dirty = true;
    this.own = zeros(CELLS.length);
    this.lit = zeros(CELLS.length);
    this.power = zeros(CELLS.length);
    this.counts = zeros(MODULES.length);
    this.units = MODULES.map(function () {
      return BN.ZERO;
    });
    this.typeOutput = MODULES.map(function () {
      return BN.ZERO;
    });
    this.rate = BN.ZERO;
    this.baseRate = BN.ZERO;
    this.refresh();
  }

  Game.prototype.has = function (node) {
    return this.state.nodes[node] === true;
  };

  Game.prototype.open = function () {
    return openCount(this.state.ring);
  };

  Game.prototype.globalPower = function () {
    var state = this.state;
    var medals = Object.keys(state.achievements).length;
    return state.glazeTotal
      .mul(TUNE.glazeBonus)
      .add(1)
      .mul(1 + medals * TUNE.achievementBonus)
      .mul(BN.from(2).pow(state.ever));
  };

  Game.prototype.boosterValue = function (type) {
    var spec = MODULES[type];
    return spec.boost + spec.boostStep * this.state.levels[type];
  };

  /* Fills own[] (rule bonus), lit[] (Lens and Prism) and power[] (their product). */
  Game.prototype.survey = function (board) {
    var open = this.open();
    var resonance = this.has("resonance") ? 1.3 : 1;
    var starBonus = this.has("twin") ? 2 : TUNE.starAdjacent;
    var lens = this.boosterValue(TYPE.lens) * resonance;
    var prism = this.boosterValue(TYPE.prism) * resonance;
    var chimes = 0;
    var i;
    for (i = 1; i < open; i += 1) if (board[i] === TYPE.chime) chimes += 1;

    var sums = zeros(MODULES.length);
    for (i = 1; i < open; i += 1) {
      this.own[i] = 0;
      this.lit[i] = 0;
      this.power[i] = 0;
      var type = board[i];
      if (type < 0 || !MODULES[type].output) continue;
      var cell = CELLS[i];
      var spec = MODULES[type];
      var matches = 0;
      var lit = 0;
      var kinds = 0;
      var j;
      for (j = 0; j < cell.near.length; j += 1) {
        var near = cell.near[j];
        if (near === 0 || near >= open) continue;
        var other = board[near];
        if (other === TYPE.lens) lit += lens;
        if (type === TYPE.wick) matches += other === type ? 1 : 0;
        else if (type === TYPE.bloom) matches += other < 0 ? 1 : 0;
        else if (type === TYPE.crown) matches += other === TYPE.lens || other === TYPE.prism ? 1 : 0;
        else if (type === TYPE.chime) matches += other === type ? 1 : 0;
        else if (type === TYPE.loom && other >= 0 && other !== type) kinds |= 1 << other;
      }
      if (type === TYPE.loom) {
        while (kinds) {
          matches += kinds & 1;
          kinds >>= 1;
        }
      } else if (type === TYPE.drifter) {
        matches = cell.ring - 1;
      } else if (type === TYPE.chime) {
        matches = matches > 0 ? 0 : chimes - 1;
      }
      for (j = 0; j < cell.lines.length; j += 1) {
        if (cell.lines[j] < open && board[cell.lines[j]] === TYPE.prism) lit += prism;
      }
      this.own[i] = matches * spec.bonus * resonance + (cell.ring === 1 ? starBonus : 0);
      this.lit[i] = lit;
      this.power[i] = (1 + this.own[i]) * (1 + lit);
      sums[type] += this.power[i];
    }
    return sums;
  };

  Game.prototype.boostAt = function (index) {
    for (var i = 0; i < this.boosts.length; i += 1) {
      if (this.boosts[i].cells.indexOf(index) >= 0) return TUNE.flareBoost;
    }
    return 1;
  };

  Game.prototype.refresh = function () {
    var state = this.state;
    var global = this.globalPower();
    var open = this.open();
    var i;
    this.counts.fill(0);
    for (i = 1; i < open; i += 1) if (state.board[i] >= 0) this.counts[state.board[i]] += 1;
    for (i = 0; i < MODULES.length; i += 1) {
      this.units[i] = MODULES[i].output
        ? levelPower(state.levels[i]).mul(MODULES[i].output).mul(global)
        : BN.ZERO;
    }
    this.global = global;
    var sums = this.survey(state.board);
    var boosted = sums.slice();
    if (this.boosts.length) {
      for (i = 1; i < open; i += 1) {
        if (this.power[i] > 0) boosted[state.board[i]] += this.power[i] * (this.boostAt(i) - 1);
      }
    }
    var starRate = global.mul(TUNE.starIdle * (1 + state.star));
    var base = starRate;
    var live = starRate;
    for (i = 0; i < MODULES.length; i += 1) {
      base = base.add(this.units[i].mul(sums[i]));
      this.typeOutput[i] = this.units[i].mul(boosted[i]);
      live = live.add(this.typeOutput[i]);
    }
    this.starOutput = starRate;
    this.baseRate = base;
    this.rate = this.storm > 0 ? live.mul(TUNE.stormBoost) : live;
    this.dirty = false;
    this.revision += 1;
  };

  Game.prototype.cellOutput = function (index) {
    var type = this.state.board[index];
    if (type < 0) return BN.ZERO;
    var value = this.units[type].mul(this.power[index] * this.boostAt(index));
    return this.storm > 0 ? value.mul(TUNE.stormBoost) : value;
  };

  /* Output of an arbitrary board without boosts, used for previews and simulation. */
  Game.prototype.outputOf = function (board) {
    var sums = this.survey(board);
    var total = this.starOutput;
    for (var i = 0; i < MODULES.length; i += 1) total = total.add(this.units[i].mul(sums[i]));
    return total;
  };

  /* Gain for each open empty cell if this type were placed there. */
  Game.prototype.previewAll = function (type) {
    var open = this.open();
    var board = this.state.board.slice();
    var gains = {};
    var before = this.baseRate;
    for (var i = 1; i < open; i += 1) {
      if (board[i] >= 0) continue;
      board[i] = type;
      var after = this.outputOf(board);
      gains[i] = { up: after.sub(before), down: before.sub(after) };
      board[i] = -1;
    }
    this.survey(this.state.board);
    return gains;
  };

  Game.prototype.unlocked = function (type) {
    if (this.counts[type] > 0 || type === 0) return true;
    return this.state.runEarned.gte(MODULES[type].cost * TUNE.unlockShare);
  };

  Game.prototype.placeCostAt = function (type, count) {
    var spec = MODULES[type];
    var cost = BN.from(spec.grow).pow(count).mul(spec.cost);
    return this.has("clay") ? cost.mul(0.4) : cost;
  };

  Game.prototype.placeCost = function (type) {
    return this.placeCostAt(type, this.counts[type]);
  };

  Game.prototype.refundOf = function (type) {
    return this.placeCostAt(type, Math.max(0, this.counts[type] - 1));
  };

  Game.prototype.pay = function (cost) {
    if (this.state.energy.lt(cost)) return false;
    this.state.energy = this.state.energy.sub(cost);
    return true;
  };

  Game.prototype.canPlace = function (type, index) {
    return (
      index > 0 && index < this.open() && this.state.board[index] < 0 && MODULES[type] !== undefined && this.unlocked(type)
    );
  };

  Game.prototype.place = function (type, index) {
    if (!this.canPlace(type, index) || !this.pay(this.placeCost(type))) return false;
    this.state.board[index] = type;
    this.refresh();
    return true;
  };

  Game.prototype.remove = function (index) {
    var type = index > 0 && index < this.open() ? this.state.board[index] : -1;
    if (type < 0) return false;
    this.state.energy = this.state.energy.add(this.refundOf(type));
    this.state.board[index] = -1;
    if (this.state.blueprint) this.state.blueprint[index] = -1;
    this.refresh();
    return true;
  };

  Game.prototype.replaceCost = function (type, index) {
    var old = this.state.board[index];
    var cost = this.placeCost(type);
    var refund = this.refundOf(old);
    return { pay: cost.sub(refund), gain: refund.sub(cost) };
  };

  Game.prototype.replace = function (type, index) {
    var old = index > 0 && index < this.open() ? this.state.board[index] : -1;
    if (old < 0 || old === type || !this.unlocked(type)) return false;
    var cost = this.replaceCost(type, index);
    if (!this.pay(cost.pay)) return false;
    this.state.energy = this.state.energy.add(cost.gain);
    this.state.board[index] = type;
    if (this.state.blueprint) this.state.blueprint[index] = -1;
    this.refresh();
    return true;
  };

  Game.prototype.move = function (from, to) {
    var open = this.open();
    var board = this.state.board;
    if (from === to || from < 1 || to < 1 || from >= open || to >= open || board[from] < 0) return false;
    var held = board[from];
    board[from] = board[to];
    board[to] = held;
    if (this.state.blueprint) {
      this.state.blueprint[from] = -1;
      this.state.blueprint[to] = -1;
    }
    this.refresh();
    return true;
  };

  function levelSpec(game, type) {
    if (type === -1) {
      return { cost: TUNE.starCost, grow: TUNE.starGrow, level: game.state.star };
    }
    return { cost: MODULES[type].levelCost, grow: MODULES[type].levelGrow, level: game.state.levels[type] };
  }

  /* type -1 is the star. Returns { count, cost } for a purchase of up to `want`. */
  Game.prototype.levelQuote = function (type, want) {
    var spec = levelSpec(this, type);
    var first = BN.from(spec.grow).pow(spec.level).mul(spec.cost);
    var g = spec.grow;
    function total(count) {
      return BN.from(g).pow(count).sub(1).div(g - 1).mul(first);
    }
    if (want !== "max") return { count: want, cost: want === 1 ? first : total(want) };
    var budget = this.state.energy;
    if (budget.lt(first)) return { count: 1, cost: first };
    var room = budget.mul(g - 1).div(first).add(1).log10() / Math.log10(g);
    var count = Math.max(1, Math.floor(room + 1e-9));
    while (count > 1 && budget.lt(total(count))) count -= 1;
    return { count: count, cost: count === 1 ? first : total(count) };
  };

  Game.prototype.buyLevel = function (type, want) {
    if (type >= 0 && !this.unlocked(type)) return 0;
    var quote = this.levelQuote(type, want);
    if (!this.pay(quote.cost)) return 0;
    if (type === -1) this.state.star += quote.count;
    else this.state.levels[type] += quote.count;
    this.refresh();
    return quote.count;
  };

  Game.prototype.ringCost = function () {
    return this.state.ring >= SK.MAX_RING ? null : BN.from(SK.RINGS[this.state.ring + 1]);
  };

  Game.prototype.openRing = function () {
    var cost = this.ringCost();
    if (!cost || !this.pay(cost)) return false;
    this.state.ring += 1;
    this.refresh();
    return true;
  };

  Game.prototype.earn = function (amount) {
    var state = this.state;
    state.energy = state.energy.add(amount);
    state.runEarned = state.runEarned.add(amount);
    state.allEarned = state.allEarned.add(amount);
  };

  Game.prototype.heatPower = function () {
    return 1 + this.heat * (this.has("stoke") ? 4 : TUNE.heatBonus);
  };

  Game.prototype.tapValue = function () {
    var star = this.state.star;
    var flat = this.global.mul((1 + star) * Math.pow(2, Math.min(900, Math.floor(star / 4))));
    var value = flat.add(this.rate.mul(TUNE.tapShare)).mul(this.heatPower());
    return this.has("hands") ? value.mul(3) : value;
  };

  Game.prototype.tap = function () {
    var value = this.tapValue();
    this.heat = Math.min(1, this.heat + TUNE.heatPerTap);
    this.heatIdle = 0;
    if (this.heat >= 1) this.state.heatFull = true;
    this.state.taps += 1;
    this.earn(value);
    return value;
  };

  Game.prototype.flareGap = function () {
    var gap = TUNE.flareMin + this.random() * (TUNE.flareMax - TUNE.flareMin);
    return this.has("flares") ? gap / 2 : gap;
  };

  Game.prototype.spawnFlare = function () {
    var options = [];
    for (var i = 1; i < this.open(); i += 1) {
      var type = this.state.board[i];
      if (type >= 0 && MODULES[type].output) options.push(i);
    }
    if (!options.length) return false;
    this.flare = { cell: options[Math.floor(this.random() * options.length)], left: TUNE.flareLife };
    return true;
  };

  Game.prototype.catchFlare = function () {
    if (!this.flare) return null;
    var center = this.flare.cell;
    var time = TUNE.flareTime * (this.has("surge") ? 2 : 1);
    this.boosts.push({ cells: [center].concat(CELLS[center].near), left: time, time: time, cell: center });
    this.flare = null;
    this.flareIn = this.flareGap();
    this.state.flares += 1;
    this.refresh();
    return center;
  };

  Game.prototype.startStorm = function () {
    this.storm = TUNE.stormTime;
    this.state.stormWait = TUNE.stormWait;
    this.refresh();
  };

  Game.prototype.refireGain = function () {
    var run = this.state.runEarned;
    if (run.lt(TUNE.refireAt)) return BN.ZERO;
    var gain = run.div(TUNE.refireAt).pow(TUNE.refireRoot).mul(TUNE.refireBase);
    return (this.has("deep") ? gain.mul(1.5) : gain).floor();
  };

  Game.prototype.beginRun = function () {
    var state = this.state;
    var fresh = newState();
    ["energy", "runEarned", "runPeak", "board", "levels", "star", "ring", "runTime", "history"].forEach(function (key) {
      state[key] = fresh[key];
    });
    if (this.has("walls")) state.ring = 2;
    if (this.has("seed")) state.energy = BN.from(2000);
    this.heat = 0;
    this.flare = null;
    this.flareIn = 25;
    this.boosts = [];
    this.storm = 0;
    this.refresh();
  };

  Game.prototype.refire = function () {
    var gain = this.refireGain();
    var state = this.state;
    if (gain.isZero()) return null;
    var summary = { gain: gain, time: state.runTime, peak: state.runPeak, earned: state.runEarned };
    summary.record = !state.fastest || state.runTime < state.fastest;
    if (summary.record) state.fastest = state.runTime;
    state.glaze = state.glaze.add(gain);
    state.glazeTotal = state.glazeTotal.add(gain);
    state.refires += 1;
    state.blueprint = state.board.slice();
    this.beginRun();
    return summary;
  };

  Game.prototype.nodeReady = function (node) {
    var branch = SK.NODES.filter(function (item) {
      return item.branch === node.branch;
    });
    var place = branch.indexOf(node);
    return place === 0 || this.has(branch[place - 1].id);
  };

  Game.prototype.buyNode = function (id) {
    var node = SK.NODES.find(function (item) {
      return item.id === id;
    });
    if (!node || this.has(id) || !this.nodeReady(node) || this.state.glaze.lt(node.cost)) return false;
    this.state.glaze = this.state.glaze.sub(node.cost);
    this.state.nodes[id] = true;
    if (id === "walls" && this.state.ring < 2) this.state.ring = 2;
    if (id === "seed") this.state.energy = this.state.energy.add(2000);
    this.refresh();
    return true;
  };

  Game.prototype.everCost = function () {
    return BN.from(TUNE.everGrow).pow(this.state.ever).mul(TUNE.everCost).floor();
  };

  Game.prototype.buyEver = function () {
    var cost = this.everCost();
    if (this.state.glaze.lt(cost)) return false;
    this.state.glaze = this.state.glaze.sub(cost);
    this.state.ever += 1;
    this.refresh();
    return true;
  };

  /* One automatic purchase per call. Returns a description for effects, or null. */
  Game.prototype.automate = function () {
    var state = this.state;
    var i;
    if (this.has("plan") && state.settings.plan && state.blueprint) {
      var pick = 0;
      for (i = 1; i < this.open(); i += 1) {
        var want = state.blueprint[i];
        if (want < 0 || state.board[i] >= 0 || !this.unlocked(want)) continue;
        if (state.energy.lt(this.placeCost(want))) continue;
        if (!pick || want > state.blueprint[pick]) pick = i;
      }
      if (pick && this.place(state.blueprint[pick], pick)) return { kind: "place", cell: pick };
    }
    if (this.has("tuner") && state.settings.tuner) {
      var best = -2;
      var bestCost = null;
      for (i = 0; i < MODULES.length; i += 1) {
        if (!this.counts[i]) continue;
        var cost = this.levelQuote(i, 1).cost;
        if (state.energy.mul(0.25).gte(cost) && (!bestCost || cost.lt(bestCost))) {
          best = i;
          bestCost = cost;
        }
      }
      if (best >= 0 && this.buyLevel(best, 1)) return { kind: "level", type: best };
    }
    return null;
  };

  Game.prototype.recordHistory = function () {
    var history = this.state.history;
    history.points.push(Math.max(0, this.rate.add(1).log10()));
    if (history.points.length >= 240) {
      history.points = history.points.filter(function (value, index) {
        return index % 2 === 1;
      });
      history.step *= 2;
    }
  };

  /* Advances play by dt seconds and returns events for the presentation layer. */
  Game.prototype.step = function (dt) {
    var state = this.state;
    var events = [];
    var self = this;
    if (!(dt > 0)) return events;

    this.heatIdle += dt;
    if (this.heatIdle > TUNE.heatHold) {
      this.heat = Math.max(0, this.heat - TUNE.heatDecay * (this.has("stoke") ? 0.5 : 1) * dt);
    }

    var before = this.boosts.length;
    this.boosts.forEach(function (boost) {
      boost.left -= dt;
    });
    this.boosts = this.boosts.filter(function (boost) {
      return boost.left > 0;
    });
    if (before !== this.boosts.length) this.dirty = true;

    if (this.storm > 0) {
      this.storm = Math.max(0, this.storm - dt);
      if (this.storm === 0) this.dirty = true;
    }
    state.stormWait = Math.max(0, state.stormWait - dt);

    if (this.flare) {
      this.flare.left -= dt;
      if (this.flare.left <= 0 || state.board[this.flare.cell] < 0) {
        this.flare = null;
        this.flareIn = this.flareGap();
      }
    } else {
      this.flareIn -= dt;
      if (this.flareIn <= 0) {
        if (this.spawnFlare()) events.push({ kind: "flare", cell: this.flare.cell });
        else this.flareIn = 5;
      }
    }

    if (this.dirty) this.refresh();
    this.earn(this.rate.mul(dt));
    if (this.rate.cmp(state.runPeak) > 0) state.runPeak = this.rate;
    if (this.rate.cmp(state.peak) > 0) state.peak = this.rate;
    state.runTime += dt;
    state.playTime += dt;

    if (this.has("stoker")) {
      this.stokerClock += dt;
      if (this.stokerClock >= 0.25) {
        var beats = Math.floor(this.stokerClock / 0.25);
        this.stokerClock -= beats * 0.25;
        this.earn(this.tapValue().mul(beats));
        events.push({ kind: "stoker" });
      }
    }

    this.autoClock += dt;
    if (this.autoClock >= 0.2) {
      this.autoClock = 0;
      var action = this.automate();
      if (action) events.push(action);
    }

    this.historyClock += dt;
    if (this.historyClock >= state.history.step) {
      this.historyClock = 0;
      this.recordHistory();
    }

    this.medalClock += dt;
    if (this.medalClock >= 0.5) {
      this.medalClock = 0;
      SK.ACHIEVEMENTS.forEach(function (item) {
        if (!state.achievements[item.id] && item.test(state, self)) {
          state.achievements[item.id] = true;
          self.dirty = true;
          events.push({ kind: "achievement", item: item });
        }
      });
    }
    return events;
  };

  Game.prototype.offlineCap = function () {
    return (this.has("dusk") ? 12 : TUNE.offlineHours) * 3600;
  };

  /* Clock-safe: a negative, missing or absurd gap never costs or breaks anything. */
  Game.prototype.creditAway = function (now) {
    var saved = this.state.savedAt;
    this.state.savedAt = now;
    var gap = (now - saved) / 1000;
    if (!saved || !isFinite(gap) || gap <= 0) return null;
    var brief = gap <= TUNE.fullRateSeconds;
    var share = brief ? 1 : this.has("night") ? 0.8 : TUNE.offlineRate;
    var counted = Math.min(gap, this.offlineCap());
    var amount = this.baseRate.mul(counted * share);
    this.earn(amount);
    this.state.stormWait = Math.max(0, this.state.stormWait - gap);
    if (!brief) this.state.cameBack = true;
    return { away: gap, counted: counted, share: share, amount: amount, brief: brief, capped: gap > counted };
  };

  linkCells();

  SK.TYPE = TYPE;
  SK.CELLS = CELLS;
  SK.openCount = openCount;
  SK.newState = newState;
  SK.levelPower = levelPower;
  SK.Game = Game;
})(typeof window === "undefined" ? globalThis : window);
