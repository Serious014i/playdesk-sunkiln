/* The side panel, dialogs and messages. Text is only written when it changes. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});
  var F = SK.format;
  var BN = SK.BN;

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  }

  function put(node, text) {
    if (node.shown !== text) {
      node.shown = text;
      node.textContent = text;
    }
  }

  function show(node, visible) {
    if (node.hidden === visible) node.hidden = !visible;
  }

  function mark(node, name, on) {
    if (node.classList.contains(name) !== on) node.classList.toggle(name, on);
  }

  function clock(seconds) {
    var s = Math.max(0, Math.ceil(seconds));
    if (s < 60) return s + "s";
    if (s < 3600) return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    return Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
  }

  function percent(share) {
    return share >= 100 ? F(share * 100) + "%" : Math.round(share * 100) + "%";
  }

  function UI(game, board, actions) {
    this.game = game;
    this.board = board;
    this.actions = actions;
    this.touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    this.tab = "build";
    this.amount = 1;
    this.span = "recent";
    this.node = SK.NODES[0].id;
    this.recent = [];
    this.toastQueue = [];
    this.closeAction = null;
    this.buildTabs();
    this.buildRows();
    this.buildTree();
    this.buildCharts();
    this.buildMedals();
    this.setTab("build");
    this.setAmount(1);
  }

  UI.prototype.buildTabs = function () {
    var self = this;
    this.tabs = Array.from(document.querySelectorAll("[data-tab]"));
    this.pages = Array.from(document.querySelectorAll("[data-page]"));
    this.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        self.setTab(tab.dataset.tab);
        SK.Audio.play("select");
      });
    });
    Array.from(document.querySelectorAll("[data-amount]")).forEach(function (button) {
      button.addEventListener("click", function () {
        self.setAmount(button.dataset.amount === "max" ? "max" : Number(button.dataset.amount));
        SK.Audio.play("select");
      });
    });
    Array.from(document.querySelectorAll("[data-span]")).forEach(function (button) {
      button.addEventListener("click", function () {
        self.span = button.dataset.span;
        self.update();
        SK.Audio.play("select");
      });
    });
  };

  UI.prototype.setTab = function (name) {
    this.tab = name;
    this.tabs.forEach(function (tab) {
      tab.setAttribute("aria-selected", String(tab.dataset.tab === name));
    });
    this.pages.forEach(function (page) {
      page.hidden = page.dataset.page !== name;
    });
    this.update();
    if (name === "build") this.paintIcons();
  };

  UI.prototype.setAmount = function (amount) {
    this.amount = amount;
    Array.from(document.querySelectorAll("[data-amount]")).forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.amount === String(amount)));
    });
    this.update();
  };

  UI.prototype.cycleAmount = function () {
    this.setAmount(this.amount === 1 ? 10 : this.amount === 10 ? "max" : 1);
  };

  function makeRow(name) {
    var row = el("div", "row");
    var main = el("button", "rowMain");
    var icon = el("canvas", "icon");
    var text = el("span", "rowText");
    var top = el("span", "rowTop");
    var title = el("b", "", name);
    var level = el("small");
    var note = el("span", "rowNote");
    var cost = el("span", "rowCost");
    top.append(title, level);
    text.append(top, note, cost);
    main.append(icon, text);
    var up = el("button", "up");
    var upName = el("span");
    var upCost = el("b");
    up.append(upName, upCost);
    row.append(main, up);
    return { row: row, main: main, icon: icon, title: title, level: level, note: note, cost: cost, up: up, upName: upName, upCost: upCost };
  }

  UI.prototype.buildRows = function () {
    var self = this;
    var list = $("rows");
    var star = makeRow("Star");
    star.row.classList.add("starRow");
    star.main.addEventListener("click", this.actions.tap);
    star.up.addEventListener("click", function () {
      self.actions.level(-1, self.amount);
    });
    this.starRow = star;
    var ring = el("button", "ringRow");
    ring.append(el("span"), el("b"));
    ring.addEventListener("click", this.actions.ring);
    this.ringRow = ring;
    list.append(star.row, ring);
    this.rows = SK.MODULES.map(function (spec, type) {
      var row = makeRow(spec.name);
      row.row.style.setProperty("--tint", spec.color);
      row.main.title = spec.rule + " (key " + (type + 1) + ")";
      row.main.addEventListener("click", function () {
        self.actions.arm(type);
      });
      row.up.addEventListener("click", function () {
        self.actions.level(type, self.amount);
      });
      list.append(row.row);
      return row;
    });
  };

  UI.prototype.paintIcons = function () {
    function paint(canvas, draw) {
      var view = SK.Chart.fit(canvas);
      if (!view) return;
      view.ctx.clearRect(0, 0, view.width, view.height);
      draw(view.ctx, view.width / 2, view.height / 2, Math.min(view.width, view.height) * 0.49);
    }
    this.rows.forEach(function (row, type) {
      paint(row.icon, function (ctx, x, y, size) {
        SK.Art.tile(ctx, x, y, size, SK.MODULES[type].color);
        SK.Art.glyph(ctx, type, x, y - size * 0.02, size * 0.88, 1);
      });
    });
    paint(this.starRow.icon, function (ctx, x, y, size) {
      SK.Art.star(ctx, x, y, size * 0.72, 2, 0, true);
    });
    Array.from(document.querySelectorAll("canvas[data-glyph]")).forEach(function (canvas) {
      paint(canvas, function (ctx, x, y, size) {
        var type = Number(canvas.dataset.glyph);
        SK.Art.tile(ctx, x, y, size, SK.MODULES[type].color);
        SK.Art.glyph(ctx, type, x, y - size * 0.02, size * 0.88, 1);
      });
    });
  };

  UI.prototype.updateRows = function () {
    var game = this.game;
    var state = game.state;
    var energy = state.energy;
    var self = this;

    var star = this.starRow;
    var starQuote = game.levelQuote(-1, this.amount);
    put(star.note, F(game.tapValue()) + " a tap");
    put(star.cost, this.touch ? "Quick taps build heat" : "Or press Space");
    put(star.upName, "Lv " + (state.star + 1) + (starQuote.count > 1 ? " +" + starQuote.count : ""));
    put(star.upCost, F(starQuote.cost));
    mark(star.up, "ready", energy.gte(starQuote.cost));

    var ringCost = game.ringCost();
    show(this.ringRow, Boolean(ringCost));
    if (ringCost) {
      put(this.ringRow.firstChild, "Open ring " + (state.ring + 1) + ", " + (state.ring + 1) * 6 + " more hexes");
      put(this.ringRow.lastChild, F(ringCost));
      mark(this.ringRow, "ready", energy.gte(ringCost));
    }

    var teased = false;
    var revealed = false;
    this.rows.forEach(function (row, type) {
      var spec = SK.MODULES[type];
      var open = game.unlocked(type);
      if (row.row.hidden && (open || !teased)) revealed = true;
      show(row.row, open || !teased);
      mark(row.row, "locked", !open);
      mark(row.row, "armed", open && self.board.armed === type);
      row.main.setAttribute("aria-pressed", String(self.board.armed === type));
      show(row.up, open);
      if (!open) {
        if (!teased) {
          put(row.level, "");
          put(row.note, spec.short);
          put(row.cost, "Unlocks at " + F(spec.cost * SK.TUNE.unlockShare) + " made");
        }
        teased = true;
        return;
      }
      var cost = game.placeCost(type);
      var quote = game.levelQuote(type, self.amount);
      put(row.level, "x" + game.counts[type]);
      put(row.note, spec.output
        ? game.counts[type] ? F(game.typeOutput[type].mul(game.storm > 0 ? SK.TUNE.stormBoost : 1)) + " W" : spec.short
        : "+" + percent(game.boosterValue(type) * (game.has("resonance") ? 1.3 : 1)) + " each");
      put(row.cost, "Place " + F(cost));
      mark(row.cost, "ready", energy.gte(cost));
      put(row.upName, "Lv " + (state.levels[type] + 1) + (quote.count > 1 ? " +" + quote.count : ""));
      put(row.upCost, F(quote.cost));
      mark(row.up, "ready", energy.gte(quote.cost));
      var next = spec.output ? 10 - (state.levels[type] % 10) : 0;
      row.up.title = next ? "Output doubles in " + next + (next === 1 ? " level" : " levels") : "Raises the boost";
      row.up.style.setProperty("--fill", spec.output ? (state.levels[type] % 10) * 10 + "%" : "0%");
    });
    if (revealed) this.paintIcons();
  };

  UI.prototype.buildTree = function () {
    var self = this;
    var tree = $("tree");
    this.nodes = {};
    SK.BRANCHES.forEach(function (name, branch) {
      var column = el("div", "branch");
      column.append(el("h3", "", name));
      SK.NODES.forEach(function (node) {
        if (node.branch !== branch) return;
        var button = el("button", "node");
        var cost = el("b");
        button.append(cost, el("span", "", node.name));
        button.addEventListener("click", function () {
          self.node = node.id;
          self.updateTree();
          SK.Audio.play("select");
        });
        column.append(button);
        self.nodes[node.id] = { button: button, cost: cost };
      });
      tree.append(column);
    });
    var ever = el("button", "node ever");
    var everCost = el("b");
    ever.append(everCost, el("span", "", "Everglow"));
    ever.addEventListener("click", function () {
      self.node = "ever";
      self.updateTree();
      SK.Audio.play("select");
    });
    tree.append(ever);
    this.nodes.ever = { button: ever, cost: everCost };
    $("nodeButton").addEventListener("click", function () {
      self.actions.node(self.node);
    });
    $("fireButton").addEventListener("click", this.actions.refire);
  };

  UI.prototype.updateTree = function () {
    var game = this.game;
    var state = game.state;
    var gain = game.refireGain();
    var ready = !gain.isZero();
    put($("fireTitle"), ready ? "Refire now for " + F(gain) + " Glaze" : "Refire to earn Glaze");
    var share = state.runEarned.isZero() ? 0 : Math.max(0, Math.min(1, state.runEarned.log10() / Math.log10(SK.TUNE.refireAt)));
    put(
      $("fireNote"),
      ready
        ? "Energy, modules, levels and rings reset. Glaze and medals stay."
        : "Make " + F(SK.TUNE.refireAt) + " energy in one firing. So far: " + F(state.runEarned) + "."
    );
    show($("fireMeter"), !ready);
    $("fireMeter").firstChild.style.width = share * 100 + "%";
    $("fireButton").disabled = !ready;
    put($("glaze"), F(state.glaze, { whole: true }));
    put($("glazeBonus"), "All Glaze earned: +" + F(state.glazeTotal.mul(SK.TUNE.glazeBonus * 100), { whole: true }) + "% output");

    var self = this;
    SK.NODES.forEach(function (node) {
      var view = self.nodes[node.id];
      var owned = game.has(node.id);
      put(view.cost, owned ? "\u2713" : String(node.cost));
      mark(view.button, "owned", owned);
      mark(view.button, "ready", !owned && game.nodeReady(node) && state.glaze.gte(node.cost));
      mark(view.button, "blocked", !owned && !game.nodeReady(node));
      mark(view.button, "chosen", self.node === node.id);
    });
    var everCost = game.everCost();
    put(this.nodes.ever.cost, F(everCost, { whole: true }));
    mark(this.nodes.ever.button, "ready", state.glaze.gte(everCost));
    mark(this.nodes.ever.button, "chosen", this.node === "ever");

    var button = $("nodeButton");
    if (this.node === "ever") {
      put($("nodeName"), "Everglow, level " + state.ever);
      put($("nodeText"), "Doubles all output. Buy it as often as you like.");
      put(button, "Buy for " + F(everCost, { whole: true }));
      button.disabled = state.glaze.lt(everCost);
      return;
    }
    var chosen = SK.NODES.find(function (node) {
      return node.id === self.node;
    });
    put($("nodeName"), chosen.name);
    put($("nodeText"), chosen.text);
    if (game.has(chosen.id)) {
      var toggles = chosen.id === "plan" || chosen.id === "tuner";
      put(button, toggles ? (state.settings[chosen.id] ? "Turn off" : "Turn on") : "Owned");
      button.disabled = !toggles;
    } else if (!game.nodeReady(chosen)) {
      put(button, "Locked");
      button.disabled = true;
    } else {
      put(button, "Buy for " + chosen.cost);
      button.disabled = state.glaze.lt(chosen.cost);
    }
  };

  UI.prototype.buildCharts = function () {
    var shares = $("shares");
    this.shares = SK.MODULES.map(function (spec) {
      var row = el("div", "share");
      var bar = el("i");
      var fill = el("b");
      fill.style.background = spec.color;
      bar.append(fill);
      var value = el("span");
      row.append(el("em", "", spec.name), bar, value);
      shares.append(row);
      return { row: row, fill: fill, value: value };
    });
    this.noShares = el("p", "quiet", "Place a module to see it here.");
    shares.append(this.noShares);
    var list = $("records");
    this.records = {};
    var self = this;
    [
      ["peak", "Best output"],
      ["runPeak", "Best this firing"],
      ["runTime", "This firing"],
      ["fastest", "Fastest firing"],
      ["refires", "Firings finished"],
      ["taps", "Taps"],
      ["flares", "Flares caught"],
      ["allEarned", "Energy ever made"]
    ].forEach(function (item) {
      var value = el("dd");
      list.append(el("dt", "", item[1]), value);
      self.records[item[0]] = value;
    });
  };

  UI.prototype.sample = function () {
    this.recent.push(Math.max(0, this.game.rate.add(1).log10()));
    if (this.recent.length > 300) this.recent.shift();
  };

  UI.prototype.updateCharts = function () {
    var game = this.game;
    var state = game.state;
    var self = this;
    Array.from(document.querySelectorAll("[data-span]")).forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.span === self.span));
    });
    var run = this.span === "run";
    var points = run ? state.history.points.concat(Math.max(0, game.rate.add(1).log10())) : this.recent;
    SK.Chart.draw($("chart"), points, { step: run ? state.history.step : 1, log: run, font: this.board.hooks.font });

    var total = game.typeOutput.reduce(function (sum, value) {
      return sum.add(value);
    }, BN.ZERO);
    show(this.noShares, total.isZero());
    this.shares.forEach(function (view, type) {
      var value = game.typeOutput[type];
      show(view.row, !value.isZero());
      if (value.isZero()) return;
      var share = value.div(total).toNumber();
      view.fill.style.width = Math.max(1, share * 100) + "%";
      put(view.value, share < 0.01 ? "<1%" : Math.round(share * 100) + "%");
    });
    put(this.records.peak, F(state.peak) + " W");
    put(this.records.runPeak, F(state.runPeak) + " W");
    put(this.records.runTime, clock(state.runTime));
    put(this.records.fastest, state.fastest ? clock(state.fastest) : "None yet");
    put(this.records.refires, F(state.refires, { whole: true }));
    put(this.records.taps, F(state.taps, { whole: true }));
    put(this.records.flares, F(state.flares, { whole: true }));
    put(this.records.allEarned, F(state.allEarned));
  };

  UI.prototype.buildMedals = function () {
    var list = $("medals");
    this.medals = SK.ACHIEVEMENTS.map(function (item) {
      var card = el("div", "medal");
      var words = el("div");
      words.append(el("b", "", item.name), el("span", "", item.text));
      card.append(el("i"), words);
      list.append(card);
      return card;
    });
  };

  UI.prototype.updateMedals = function () {
    var state = this.game.state;
    var count = 0;
    var self = this;
    SK.ACHIEVEMENTS.forEach(function (item, index) {
      var owned = state.achievements[item.id] === true;
      if (owned) count += 1;
      mark(self.medals[index], "owned", owned);
    });
    put($("medalCount"), count + " of " + SK.ACHIEVEMENTS.length + " medals");
    put($("medalBonus"), "+" + Math.round(count * SK.TUNE.achievementBonus * 100) + "% output");
  };

  /* The next useful thing to do, in one line. */
  UI.prototype.goal = function () {
    var game = this.game;
    var state = game.state;
    var modules = game.counts.reduce(function (sum, count) {
      return sum + count;
    }, 0);
    function save(title, note, cost) {
      var share = state.energy.div(cost).toNumber();
      return { title: title, note: note, share: Math.min(1, share) };
    }
    if (game.flare) return { title: "Flare!", note: "Tap the glowing hex for x" + SK.TUNE.flareBoost + " output", hot: true };
    if (!modules) {
      return state.energy.gte(game.placeCost(0))
        ? { title: "Place a Wick", note: "Tap any empty hex" }
        : save("Tap the star", "Make " + F(game.placeCost(0)) + " energy", game.placeCost(0));
    }
    if (state.refires === 0 && game.counts[0] < 3) return save("Place Wicks side by side", "Each one boosts the next", game.placeCost(0));
    if (state.refires === 0 && state.levels[0] === 0) return save("Upgrade your Wicks", "Every 10 levels doubles their output", game.levelQuote(0, 1).cost);
    if (state.ring === 1) return save("Open ring 2", "Tap a dashed hex. Costs " + F(game.ringCost()), game.ringCost());
    var strongest = 0;
    game.counts.forEach(function (count, kind) {
      if (count) strongest = kind;
    });
    var full = modules >= game.open() - 1;
    for (var type = 1; type < SK.MODULES.length; type += 1) {
      if (game.counts[type]) continue;
      var spec = SK.MODULES[type];
      if (type < strongest && (full || spec.output)) continue;
      if (game.unlocked(type)) return save("Place a " + spec.name, spec.rule, game.placeCost(type));
      var need = spec.cost * SK.TUNE.unlockShare;
      if (type >= 4 && state.ring === 2) break;
      if (type >= 6 && state.ring === 3) break;
      return { title: "Unlock the " + spec.name, note: "Make " + F(need) + " energy", share: state.runEarned.div(need).toNumber() };
    }
    if (game.ringCost()) return save("Open ring " + (state.ring + 1), "Costs " + F(game.ringCost()), game.ringCost());
    if (!game.refireGain().isZero()) return { title: "Ready to refire", note: "+" + F(game.refireGain()) + " Glaze. See the Refire tab" };
    return { title: "Heat up to refire", note: F(state.runEarned) + " of " + F(SK.TUNE.refireAt) + " made", share: state.runEarned.log10() / Math.log10(SK.TUNE.refireAt) };
  };

  UI.prototype.describe = function (index) {
    var game = this.game;
    var type = game.state.board[index];
    var spec = SK.MODULES[type];
    if (!spec.output) {
      return { title: spec.name, note: spec.rule.replace("Makes no power. ", "").replace(/\+\d+%/, "+" + percent(game.boosterValue(type) * (game.has("resonance") ? 1.3 : 1))) };
    }
    var parts = [];
    var starBonus = SK.CELLS[index].ring === 1 ? (game.has("twin") ? 2 : SK.TUNE.starAdjacent) : 0;
    if (starBonus) parts.push("star +" + percent(starBonus));
    if (game.own[index] - starBonus > 0.001) parts.push(spec.source + " +" + percent(game.own[index] - starBonus));
    if (game.lit[index] > 0) parts.push("light +" + percent(game.lit[index]));
    if (game.boostAt(index) > 1) parts.push("flare x" + SK.TUNE.flareBoost);
    return {
      title: spec.name + "  " + F(game.cellOutput(index)) + " W",
      note: parts.length ? parts.join(", ") : "No bonus here. " + spec.rule
    };
  };

  UI.prototype.setBarActions = function (key, list) {
    var holder = $("barActions");
    if (this.barKey !== key) {
      this.barKey = key;
      holder.replaceChildren();
      this.barButtons = list.map(function (item) {
        var button = el("button", "small");
        button.append(el("span", "", item.name), el("b"));
        button.addEventListener("click", item.run);
        holder.append(button);
        return button;
      });
    }
    var buttons = this.barButtons || [];
    list.forEach(function (item, index) {
      put(buttons[index].lastChild, item.value);
      buttons[index].disabled = item.disabled === true;
    });
  };

  UI.prototype.updateBar = function () {
    var game = this.game;
    var board = this.board;
    var index = board.selected;
    var self = this;
    if (index > 0 && game.state.board[index] < 0) index = board.selected = -1;
    var info;
    if (index > 0) {
      info = this.describe(index);
      var type = game.state.board[index];
      var list = [];
      var armed = board.armed;
      if (armed >= 0 && armed !== type && game.unlocked(armed)) {
        var price = game.replaceCost(armed, index);
        list.push({
          name: "Swap to " + SK.MODULES[armed].name,
          value: price.gain.isZero() ? F(price.pay) : "+" + F(price.gain),
          disabled: game.state.energy.lt(price.pay),
          run: function () {
            self.actions.swap(armed, index);
          }
        });
      }
      list.push({
        name: "Remove",
        value: "+" + F(game.refundOf(type)),
        run: function () {
          self.actions.remove(index);
        }
      });
      this.setBarActions("cell" + index + ":" + type + ":" + armed, list);
    } else {
      info = this.goal();
      if (info.hot) this.setBarActions("flare", [{ name: "Catch it", value: clock(game.flare.left), run: this.actions.flare }]);
      else this.setBarActions("none", []);
    }
    put($("barTitle"), info.title);
    put($("barNote"), info.note);
    mark($("bar"), "hot", info.hot === true);
    var meter = $("barMeter");
    show(meter, info.share !== undefined);
    if (info.share !== undefined) meter.firstChild.style.width = Math.max(0, Math.min(1, info.share)) * 100 + "%";
  };

  UI.prototype.updateHud = function () {
    var game = this.game;
    put($("rate"), F(game.rate) + " W");
    show($("stormChip"), game.storm > 0);
    if (game.storm > 0) put($("stormChip"), "x2 " + clock(game.storm));
    var longest = game.boosts.reduce(function (max, boost) {
      return Math.max(max, boost.left);
    }, 0);
    show($("flareChip"), longest > 0);
    if (longest > 0) put($("flareChip"), "Flare " + clock(longest));
    var storm = $("stormButton");
    var waiting = game.state.stormWait;
    var label = game.storm > 0 ? "On" : waiting > 0 ? clock(waiting) : "x2";
    put(storm.lastElementChild, label);
    storm.disabled = game.storm > 0 || waiting > 0;
    storm.setAttribute("aria-label", "Sun storm, double output for 4 minutes" + (waiting > 0 ? ", ready in " + clock(waiting) : ""));
    mark($("soundButton"), "muted", !game.state.settings.sound);
    show($("refireDot"), !game.refireGain().isZero());
  };

  UI.prototype.updateEnergy = function () {
    put($("energy"), F(this.game.state.energy));
  };

  UI.prototype.update = function () {
    this.updateHud();
    this.updateBar();
    if (this.tab === "build") this.updateRows();
    else if (this.tab === "refire") this.updateTree();
    else if (this.tab === "charts") this.updateCharts();
    else this.updateMedals();
  };

  UI.prototype.toast = function (title, note) {
    if (this.toastQueue.length < 6) this.toastQueue.push({ title: title, note: note });
    this.nextToast();
  };

  UI.prototype.nextToast = function () {
    var self = this;
    if (this.toasting || !this.toastQueue.length) return;
    this.toasting = true;
    var item = this.toastQueue.shift();
    var box = el("div", "toast");
    box.append(el("b", "", item.title));
    if (item.note) box.append(el("span", "", item.note));
    $("toasts").append(box);
    window.setTimeout(function () {
      box.classList.add("leaving");
    }, this.toastQueue.length ? 1300 : 2400);
    window.setTimeout(function () {
      box.remove();
      self.toasting = false;
      self.nextToast();
    }, this.toastQueue.length ? 1600 : 2700);
  };

  /* actions: [{ name, primary, run, keep }]. Escape runs the last one marked "escape". */
  UI.prototype.open = function (title, body, buttons, onEscape) {
    put($("dialogTitle"), title);
    $("dialogBody").replaceChildren.apply($("dialogBody"), body);
    $("dialogBody").scrollTop = 0;
    var self = this;
    var holder = $("dialogActions");
    holder.replaceChildren();
    buttons.forEach(function (item) {
      var button = el("button", item.primary ? "primary" : "plain", item.name);
      button.addEventListener("click", function () {
        if (!item.keep) self.close();
        item.run(button);
      });
      holder.append(button);
      if (item.primary) button.dataset.first = "1";
    });
    this.closeAction = onEscape || null;
    $("veil").hidden = false;
    this.paintIcons();
    var first = holder.querySelector("[data-first]") || holder.firstChild;
    if (first) first.focus({ preventScroll: true });
    this.actions.modal(true);
  };

  UI.prototype.close = function () {
    if ($("veil").hidden) return;
    $("veil").hidden = true;
    this.closeAction = null;
    if (document.activeElement) document.activeElement.blur();
    this.actions.modal(false);
  };

  UI.prototype.escape = function () {
    var action = this.closeAction;
    if (!action) return;
    this.close();
    action();
  };

  UI.prototype.isOpen = function () {
    return !$("veil").hidden;
  };

  SK.UI = UI;
  SK.dom = { $: $, el: el, put: put, show: show, mark: mark, clock: clock, percent: percent };
})();
