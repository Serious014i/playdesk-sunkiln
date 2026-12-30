/* Wires rules, drawing, sound, saving and ad breaks together. */
(function () {
  "use strict";

  var SK = window.SK;
  var dom = SK.dom;
  var $ = dom.$;
  var el = dom.el;
  var F = SK.format;
  var FONT = '"Avenir Next", "Segoe UI", "Trebuchet MS", system-ui, sans-serif';

  var loaded = SK.Save.load();
  var game = new SK.Game(loaded.state || SK.newState());
  var started = false;
  var modalOpen = false;
  var adBusy = false;
  var firing = 0;
  var last = 0;
  var clocks = { panel: 0, sample: 0, save: 0 };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var board;
  var ui;
  var away = null;
  var storageWorks = window.SUNKILN_STORAGE_PERSISTS === true;

  function save() {
    game.state.savedAt = Date.now();
    SK.Save.write(game.state);
  }

  function deny(index, text) {
    SK.Audio.play("deny");
    if (index >= 0) board.float(index, text, "#ff9d8f", 0.85);
  }

  function tap() {
    if (!running()) return;
    var value = game.tap();
    board.tapStar(value);
    SK.Audio.play("tap", game.heat);
  }

  function place(index, quiet) {
    var type = board.armed;
    board.selected = -1;
    if (type < 0) return;
    if (!game.unlocked(type)) return;
    if (!game.place(type, index)) {
      if (!quiet) deny(index, "Need " + F(game.placeCost(type)));
      return;
    }
    celebratePlace(index);
    ui.update();
  }

  function celebratePlace(index) {
    var type = game.state.board[index];
    board.pop[index] = 1;
    board.burst(index, SK.MODULES[type].color, 12, 3);
    board.ripple(index, SK.MODULES[type].color, 0.7);
    board.jolt(0.2);
    SK.Audio.play("place", type);
  }

  function select(index) {
    board.selected = index;
    if (index > 0) SK.Audio.play("select");
    ui.updateBar();
  }

  function arm(type) {
    if (type >= 0 && !game.unlocked(type)) {
      SK.Audio.play("deny");
      return;
    }
    board.armed = type;
    if (board.selected < 1) board.selected = -1;
    SK.Audio.play("select");
    ui.update();
  }

  function move(from, to) {
    if (!game.move(from, to)) return;
    board.selected = to;
    board.pop[to] = 1;
    if (game.state.board[from] >= 0) board.pop[from] = 1;
    board.ripple(to, SK.MODULES[game.state.board[to]].color, 0.6);
    SK.Audio.play("move");
    ui.update();
  }

  function remove(index) {
    var type = game.state.board[index];
    if (!game.remove(index)) return;
    board.selected = -1;
    board.burst(index, SK.MODULES[type].color, 8, 2);
    SK.Audio.play("remove");
    ui.update();
  }

  function swap(type, index) {
    if (!game.replace(type, index)) {
      deny(index, "Not enough");
      return;
    }
    board.selected = -1;
    celebratePlace(index);
    ui.update();
  }

  function level(type, amount) {
    var before = type < 0 ? 0 : Math.floor(game.state.levels[type] / SK.TUNE.levelDouble);
    var count = game.buyLevel(type, amount);
    if (!count) {
      SK.Audio.play("deny");
      return;
    }
    if (type < 0) {
      board.starPop = 1;
      board.burst(0, "#ffd27a", 16, 5);
      SK.Audio.play("level", count);
    } else {
      celebrateLevel(type, before);
    }
    ui.update();
  }

  function celebrateLevel(type, before) {
    var spec = SK.MODULES[type];
    var doubled = spec.output && Math.floor(game.state.levels[type] / SK.TUNE.levelDouble) > before;
    for (var i = 1; i < game.open(); i += 1) {
      if (game.state.board[i] !== type) continue;
      board.pop[i] = 1;
      if (doubled) board.burst(i, spec.color, 7, 3);
    }
    if (doubled) {
      board.jolt(0.35);
      board.float(0, spec.name + " output x2", spec.color, 1.1);
    }
    SK.Audio.play(doubled ? "double" : "level", 1);
  }

  function ring() {
    var cost = game.ringCost();
    if (!cost) return;
    if (!game.openRing()) {
      SK.Audio.play("deny");
      if (board.hover > 0) deny(board.hover, "Need " + F(cost));
      return;
    }
    board.ripple(0, "#ffb04a", game.state.ring * 2);
    board.burst(0, "#ffd27a", 50, 9);
    board.jolt(0.7);
    SK.Audio.play("ring");
    save();
    ui.update();
  }

  function flare() {
    var center = game.catchFlare();
    if (center === null) return;
    board.burst(center, "#ffe2a0", 46, 7);
    board.ripple(center, "#ffd27a", 2);
    board.float(center, "x" + SK.TUNE.flareBoost + " output", "#fff3c4", 1.25);
    board.jolt(0.55);
    SK.Audio.play("burst");
    ui.update();
  }

  /* ---------- ad breaks ---------- */

  function adBreak(placement, reason, onLate) {
    adBusy = true;
    SK.Audio.hold(true);
    var ask = SK.Ads.request(placement, reason, onLate);
    var skip = 0;
    if (SK.Ads.embedded) {
      skip = window.setTimeout(function () {
        ui.open("Short break", [el("p", "", "Waiting for the page to answer.")], [
          { name: "Back to the kiln", primary: true, run: ask.cancel }
        ], ask.cancel);
      }, 6000);
    }
    return ask.promise.then(function (status) {
      window.clearTimeout(skip);
      ui.close();
      adBusy = false;
      SK.Audio.hold(document.hidden);
      last = 0;
      return status;
    });
  }

  function beginStorm() {
    if (game.storm > 0) return;
    game.startStorm();
    board.jolt(0.5);
    board.burst(0, "#fff3c4", 60, 10);
    board.ripple(0, "#fff3c4", 6);
    SK.Audio.play("burst");
    ui.toast("Sun storm", "x2 output for 4 minutes");
    ui.update();
  }

  function storm() {
    if (adBusy || game.storm > 0 || game.state.stormWait > 0 || !running()) return;
    if (!SK.Ads.embedded) {
      beginStorm();
      return;
    }
    function reward(status) {
      if (status === "completed") beginStorm();
    }
    adBreak("rewarded", "Sun storm: x2 output", reward).then(function (status) {
      reward(status);
      if (status === "skipped") ui.toast("Ad skipped", "The storm needs the full ad");
      if (status === "unavailable") ui.toast("No ad right now", "Try again in a moment");
    });
  }

  /* ---------- refire ---------- */

  function askRefire() {
    var gain = game.refireGain();
    if (gain.isZero() || firing) return;
    ui.open(
      "Refire the kiln?",
      [
        el("p", "lead", "+" + F(gain) + " Glaze"),
        el("p", "", "Energy, modules, levels and rings go back to the start. Glaze, its upgrades and medals stay, so the next firing is faster.")
      ],
      [
        { name: "Not yet", run: function () {} },
        { name: "Refire", primary: true, run: startFiring }
      ],
      function () {}
    );
  }

  function startFiring() {
    firing = 0.001;
    board.selected = -1;
    board.fallen = game.state.board.slice();
    board.collapse = 0.001;
    SK.Audio.play("refire");
  }

  function finishFiring() {
    var summary = game.refire();
    firing = 0;
    board.collapse = 0;
    board.flash = 1.3;
    board.jolt(1);
    board.scaleRing = game.state.ring;
    board.measure();
    board.burst(0, "#ffd27a", 90, 12);
    board.armed = 0;
    ui.recent = [];
    save();
    adBreak("interstitial", "New firing").then(function () {
      if (!summary) return;
      showSummary(summary);
    });
  }

  function statList(rows) {
    var list = el("dl", "records");
    rows.forEach(function (row) {
      list.append(el("dt", "", row[0]), el("dd", "", row[1]));
    });
    return list;
  }

  function showSummary(summary) {
    ui.setTab("refire");
    ui.open(
      "Firing " + game.state.refires + " complete",
      [
        el("p", "lead", "+" + F(summary.gain) + " Glaze"),
        statList([
          ["Time", dom.clock(summary.time) + (summary.record && game.state.refires > 1 ? ", your fastest" : "")],
          ["Best output", F(summary.peak) + " W"],
          ["Energy made", F(summary.earned)]
        ])
      ],
      [{ name: "Spend Glaze", primary: true, run: function () {} }],
      function () {}
    );
  }

  function node(id) {
    if (id === "ever") {
      if (!game.buyEver()) return SK.Audio.play("deny");
    } else if (game.has(id)) {
      if (id !== "plan" && id !== "tuner") return undefined;
      game.state.settings[id] = !game.state.settings[id];
      SK.Audio.play("select");
      return ui.update();
    } else if (!game.buyNode(id)) {
      return SK.Audio.play("deny");
    }
    SK.Audio.play("double");
    board.burst(0, "#79dcbb", 30, 8);
    save();
    return ui.update();
  }

  /* ---------- dialogs ---------- */

  function showInfo() {
    var points = [
      [0, "Tap the star for energy. Quick taps build heat, up to x3."],
      [3, "Pick a module, then tap an empty hex. Each kind has its own neighbour rule."],
      [1, "Lit edges show bonuses at work. The pulsing hex is the best spot."],
      [2, "Drag a module to move it. Removing one gives back its full price."],
      [4, "When a module flares, tap it for x4 output around it."],
      [7, "Refire for Glaze: a fresh start with permanent upgrades."]
    ];
    var list = el("ul", "howTo");
    points.forEach(function (point) {
      var item = el("li");
      var icon = el("canvas", "icon");
      icon.dataset.glyph = String(point[0]);
      item.append(icon, el("span", "", point[1]));
      list.append(item);
    });
    var keys = el("p", "quiet", "Keys: Space taps the star. 1 to 8 pick a module, arrows and Enter place it, U upgrades it, X removes, V catches a flare. Q changes the amount, R opens a ring, M mutes, P pauses.");
    keys.classList.add("keys");
    var legal = el("p", "quiet", "Sunkiln is an original game. Art and sound are made by its own code. \u00a9 2026 Serious014i. All rights reserved.");
    ui.open("How to play", [list, keys, legal], [{ name: "Got it", primary: true, run: function () {} }], function () {});
  }

  function toggleRow(name, key, apply) {
    var button = el("button", "toggle");
    button.setAttribute("role", "switch");
    button.append(el("span", "", name), el("i"));
    function paint() {
      button.setAttribute("aria-checked", String(game.state.settings[key]));
    }
    button.addEventListener("click", function () {
      game.state.settings[key] = !game.state.settings[key];
      apply();
      paint();
      SK.Audio.play("select");
      save();
    });
    paint();
    return button;
  }

  function applySettings() {
    var settings = game.state.settings;
    SK.Audio.setSound(settings.sound);
    SK.Audio.setMusic(settings.music);
    F.scientific = settings.scientific;
    board.calm = settings.calm || reduced.matches;
    document.body.classList.toggle("calm", board.calm);
    ui.update();
  }

  function showPause() {
    var note = el(
      "p",
      "quiet",
      storageWorks
        ? "The kiln saves itself on this device."
        : "This page can't keep saves after you close it. Copy your save code to carry on later."
    );
    ui.open(
      "Paused",
      [
        toggleRow("Sound", "sound", applySettings),
        toggleRow("Music", "music", applySettings),
        toggleRow("Calmer effects", "calm", applySettings),
        toggleRow("Scientific numbers", "scientific", applySettings),
        note
      ],
      [
        { name: "Start over", run: askReset },
        { name: "Save code", run: showCode },
        { name: "Resume", primary: true, run: function () {} }
      ],
      function () {}
    );
  }

  function askReset() {
    ui.open(
      "Start over?",
      [el("p", "", "This erases everything, including Glaze and medals. Copy your save code first if you might want it back.")],
      [
        {
          name: "Erase everything",
          run: function () {
            var settings = game.state.settings;
            adopt(SK.newState());
            game.state.settings = settings;
            applySettings();
            SK.Save.clear();
            save();
          }
        },
        { name: "Keep playing", primary: true, run: function () {} }
      ],
      function () {}
    );
  }

  function showCode() {
    save();
    var field = el("textarea", "code");
    field.readOnly = true;
    field.value = SK.Save.encode(game.state);
    field.setAttribute("aria-label", "Your save code");
    var entry = el("textarea", "code");
    entry.placeholder = "Paste a code here";
    entry.setAttribute("aria-label", "Paste a save code");
    entry.spellcheck = false;
    var message = el("p", "quiet", "");
    message.setAttribute("role", "status");
    function selectAll() {
      field.focus();
      field.select();
      field.setSelectionRange(0, field.value.length);
    }
    field.addEventListener("focus", selectAll);
    ui.open(
      "Save code",
      [el("h3", "", "Copy this to keep your kiln"), field, el("h3", "", "Load a kiln from a code"), entry, message],
      [
        {
          name: "Copy",
          keep: true,
          run: function (button) {
            selectAll();
            var copied = false;
            try {
              copied = document.execCommand("copy");
            } catch (error) {
              copied = false;
            }
            button.textContent = copied ? "Copied" : "Selected";
            message.textContent = copied ? "Code copied." : "The code is selected. Press Ctrl+C or Cmd+C to copy it.";
          }
        },
        {
          name: "Load",
          keep: true,
          run: function () {
            var result = SK.Save.decode(entry.value);
            if (result.error) {
              message.textContent = result.error;
              message.className = "quiet bad";
              SK.Audio.play("deny");
              return;
            }
            ui.close();
            adopt(result.state);
            applySettings();
            creditAway();
            save();
            ui.toast("Kiln loaded", F(game.rate) + " W");
          }
        },
        { name: "Done", primary: true, run: function () {} }
      ],
      function () {}
    );
  }

  function adopt(state) {
    var fresh = new SK.Game(state);
    Object.keys(fresh).forEach(function (key) {
      if (key !== "revision") game[key] = fresh[key];
    });
    game.revision += 1;
    board.selected = -1;
    board.armed = 0;
    board.scaleRing = game.state.ring;
    board.measure();
    ui.recent = [];
    ui.update();
  }

  /* ---------- time away ---------- */

  function creditAway() {
    var report = game.creditAway(Date.now());
    if (report && !report.brief && !report.amount.isZero()) {
      if (away) {
        away.amount = away.amount.add(report.amount);
        away.away += report.away;
        away.capped = away.capped || report.capped;
      } else {
        away = report;
      }
    }
    if (away && started && !modalOpen && !adBusy) showAway();
  }

  function showAway() {
    var report = away;
    away = null;
    var hours = game.offlineCap() / 3600;
    var note = "Your kiln ran for " + dom.clock(report.away) + " at " + Math.round(report.share * 100) + "% output.";
    if (report.capped) note += " Time away counts up to " + hours + " hours.";
    var buttons = [{ name: "Collect", primary: !SK.Ads.embedded, run: function () {} }];
    if (SK.Ads.embedded) {
      buttons.push({
        name: "Double it with an ad",
        primary: true,
        run: function () {
          function reward(status) {
            if (status !== "completed") return;
            game.earn(report.amount);
            board.burst(0, "#fff3c4", 60, 9);
            SK.Audio.play("double");
            ui.toast("Doubled", "+" + F(report.amount) + " energy");
          }
          adBreak("rewarded", "Double your energy", reward).then(function (status) {
            reward(status);
            if (status !== "completed") ui.toast("Not doubled", "Your energy is safe");
          });
        }
      });
    }
    ui.open("Welcome back", [el("p", "lead", "+" + F(report.amount) + " energy"), el("p", "", note)], buttons, function () {});
  }

  /* ---------- loop ---------- */

  function running() {
    return started && !modalOpen && !adBusy && !firing && !document.hidden;
  }

  function handle(event) {
    if (event.kind === "flare") {
      SK.Audio.play("flare");
      ui.updateBar();
    } else if (event.kind === "achievement") {
      ui.toast(event.item.name, event.item.text);
      SK.Audio.play("medal");
    } else if (event.kind === "place") {
      board.pop[event.cell] = 1;
      board.burst(event.cell, SK.MODULES[game.state.board[event.cell]].color, 6, 2);
    } else if (event.kind === "stoker") {
      board.starPop = Math.max(board.starPop, 0.4);
    }
  }

  function layout() {
    board.resize();
    fitInsets();
    ui.paintIcons();
    drawTitleBackdrop();
    ui.update();
  }

  function fitInsets() {
    var hud = $("hud").getBoundingClientRect();
    var bar = $("bar").getBoundingClientRect();
    var stage = $("stage").getBoundingClientRect();
    board.setInsets(hud.bottom - stage.top, stage.bottom - bar.top);
  }

  var titleBricks = null;

  function drawTitleBackdrop() {
    if (started) return;
    var canvas = $("titleArt");
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    titleBricks = document.createElement("canvas");
    titleBricks.width = canvas.width;
    titleBricks.height = canvas.height;
    SK.Art.bricks(titleBricks.getContext("2d"), canvas.width, canvas.height, canvas.width / 2, canvas.height * 0.36, Math.min(canvas.width, canvas.height) / 11);
  }

  function drawTitle(time) {
    var canvas = $("titleArt");
    if (!canvas.width || !titleBricks) return;
    var ctx = canvas.getContext("2d");
    var short = Math.min(canvas.width, canvas.height);
    var x = canvas.width / 2;
    var y = canvas.height * 0.36;
    var size = short * 0.085;
    var orbit = short * 0.225;
    ctx.drawImage(titleBricks, 0, 0);
    SK.Art.star(ctx, x, y, short * 0.105, time, 0.35 + Math.sin(time * 0.8) * 0.15);
    for (var i = 0; i < 8; i += 1) {
      var a = (SK.Art.TAU / 8) * i + time * (board.calm ? 0.02 : 0.12);
      var tx = x + Math.cos(a) * orbit * 1.45;
      var ty = y + Math.sin(a) * orbit;
      SK.Art.tile(ctx, tx, ty, size, SK.MODULES[i].color);
      SK.Art.glyph(ctx, i, tx, ty, size * 0.86, time + i);
    }
  }

  function frame(now) {
    window.requestAnimationFrame(frame);
    var gap = last ? (now - last) / 1000 : 0;
    last = now;
    var dt = Math.min(0.1, gap);

    if (!started) {
      drawTitle(now / 1000);
      return;
    }
    if (gap > 2 && !adBusy) {
      creditAway();
    } else if (running()) {
      var left = Math.min(2, gap);
      while (left > 0) {
        game.step(Math.min(0.1, left)).forEach(handle);
        left -= 0.1;
      }
      game.state.savedAt = Date.now();
    } else if (!document.hidden) {
      game.state.savedAt = Date.now();
    }
    if (game.dirty) game.refresh();

    if (firing) {
      firing += dt / 1.35;
      board.collapse = Math.min(1, firing);
      board.jolt(dt * 2);
      if (firing >= 1) finishFiring();
    }

    board.advance(modalOpen || adBusy ? dt * 0.4 : dt);
    board.draw();
    SK.Audio.tick();
    ui.updateEnergy();

    clocks.panel += dt;
    clocks.sample += running() ? dt : 0;
    clocks.save += dt;
    if (clocks.panel > 0.14) {
      clocks.panel = 0;
      fitInsets();
      ui.update();
    }
    if (clocks.sample >= 1) {
      clocks.sample = 0;
      ui.sample();
    }
    if (clocks.save > 10) {
      clocks.save = 0;
      save();
    }
  }

  function begin() {
    if (started) return;
    started = true;
    last = 0;
    SK.Audio.start();
    $("title").classList.add("gone");
    window.setTimeout(function () {
      $("title").hidden = true;
    }, 600);
    layout();
    creditAway();
    if (loaded.from === "backup") ui.toast("Save repaired", "Restored your last good copy");
    if (loaded.from === "damaged") ui.toast("Save was damaged", "A code from Pause can restore it");
  }

  /* ---------- input ---------- */

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    var target = event.target;
    var typing = target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT");
    var key = event.key;
    if (!started) {
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        begin();
      }
      return;
    }
    if (ui.isOpen()) {
      if (key === "Escape" || (!typing && (key === "p" || key === "P"))) {
        event.preventDefault();
        ui.escape();
      } else if (key === "Tab") {
        holdFocus(event);
      }
      return;
    }
    if (typing || firing || adBusy) return;
    var onButton = target && target.tagName === "BUTTON";
    if (onButton && (key === "Enter" || key === " ")) return;
    var lower = key.length === 1 ? key.toLowerCase() : key;
    var used = true;
    if (key === " ") tap();
    else if (/^[1-8]$/.test(key)) arm(Number(key) - 1);
    else if (key === "ArrowLeft") board.steer(-1, 0);
    else if (key === "ArrowRight") board.steer(1, 0);
    else if (key === "ArrowUp") board.steer(0, -1);
    else if (key === "ArrowDown") board.steer(0, 1);
    else if (key === "Enter") pressCell();
    else if (lower === "u") level(board.selected > 0 ? game.state.board[board.selected] : board.armed, ui.amount);
    else if (lower === "x" || key === "Delete" || key === "Backspace") remove(board.selected);
    else if (lower === "v") flare();
    else if (lower === "q") ui.cycleAmount();
    else if (lower === "r") ring();
    else if (lower === "m") toggleSound();
    else if (lower === "p") showPause();
    else if (key === "Escape") {
      if (board.selected > 0 || board.showCursor) {
        board.showCursor = false;
        select(-1);
      } else showPause();
    } else used = false;
    if (used) event.preventDefault();
  }

  function pressCell() {
    if (!board.showCursor) return;
    var index = board.cursor;
    if (index === 0) tap();
    else if (game.flare && game.flare.cell === index) flare();
    else if (game.state.board[index] < 0) place(index);
    else if (board.armed >= 0 && board.armed !== game.state.board[index]) swap(board.armed, index);
  }

  function holdFocus(event) {
    var items = Array.from($("veil").querySelectorAll("button:not(:disabled), textarea"));
    if (!items.length) return;
    var edge = event.shiftKey ? items[0] : items[items.length - 1];
    if (document.activeElement === edge || items.indexOf(document.activeElement) < 0) {
      event.preventDefault();
      (event.shiftKey ? items[items.length - 1] : items[0]).focus();
    }
  }

  function toggleSound() {
    game.state.settings.sound = !game.state.settings.sound;
    applySettings();
    SK.Audio.play("select");
    save();
  }

  board = new SK.Board($("board"), game, {
    font: FONT,
    tap: tap,
    place: place,
    select: select,
    move: move,
    flare: flare,
    locked: ring,
    clear: function () {
      select(-1);
    }
  });
  ui = new SK.UI(game, board, {
    tap: tap,
    arm: arm,
    level: level,
    ring: ring,
    refire: askRefire,
    node: node,
    swap: swap,
    remove: remove,
    flare: flare,
    modal: function (value) {
      modalOpen = value;
      if (!value && away && started && !adBusy) window.setTimeout(creditAway, 0);
    }
  });

  $("title").addEventListener("click", begin);
  $("stormButton").addEventListener("click", storm);
  $("infoButton").addEventListener("click", showInfo);
  $("soundButton").addEventListener("click", toggleSound);
  $("pauseButton").addEventListener("click", showPause);
  $("startButton").textContent = loaded.state ? "Keep firing" : "Light the kiln";
  $("titleNote").textContent = loaded.state ? "Best output " + F(game.state.peak) + " W" : "";

  /* A mouse click should not leave a button holding the Space key. */
  document.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("button") : null;
    if (button && event.detail > 0 && !ui.isOpen()) button.blur();
  });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", layout);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (started) save();
      SK.Audio.hold(true);
    } else {
      last = 0;
      SK.Audio.hold(adBusy);
      if (started) creditAway();
    }
  });
  window.addEventListener("pagehide", function () {
    if (started) save();
  });
  reduced.addEventListener("change", applySettings);

  applySettings();
  layout();
  window.requestAnimationFrame(frame);

  SK.app = { game: game, board: board, ui: ui };
})();
