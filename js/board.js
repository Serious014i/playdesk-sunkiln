/* Draws the kiln and turns pointer input into game intentions. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});
  var Art = SK.Art;
  var TAU = Art.TAU;
  var ROOT3 = Math.sqrt(3);

  /* Directions, in radians from straight up, that keep quick tap numbers apart. */
  var FAN = [-1.2, 0.4, 1.3, -0.4, 0.9, -0.8];

  function Board(canvas, game, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.game = game;
    this.hooks = hooks;
    this.armed = 0;
    this.selected = -1;
    this.hover = -1;
    this.cursor = 0;
    this.showCursor = false;
    this.calm = false;
    this.insetTop = 0;
    this.insetBottom = 0;
    this.time = 0;
    this.scaleRing = game.state.ring;
    this.sparks = [];
    this.floats = [];
    this.fan = 0;
    this.waves = [];
    this.pop = SK.CELLS.map(function () {
      return 0;
    });
    this.starPop = 0;
    this.shake = 0;
    this.flash = 0;
    this.sprites = {};
    this.links = [];
    this.linkRevision = -1;
    this.gains = null;
    this.gainKey = "";
    this.gainClock = 0;
    this.pulseClock = 0;
    this.pointers = new Map();
    this.collapse = 0;
    this.bind();
  }

  Board.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var ratio = Math.min(2.5, window.devicePixelRatio || 1);
    this.ratio = ratio;
    this.width = Math.max(1, Math.round(rect.width * ratio));
    this.height = Math.max(1, Math.round(rect.height * ratio));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.backdrop = null;
    this.sprites = {};
    this.measure();
  };

  Board.prototype.setInsets = function (top, bottom) {
    if (Math.abs(top - this.insetTop) < 1 && Math.abs(bottom - this.insetBottom) < 1) return;
    this.insetTop = top;
    this.insetBottom = bottom;
    this.backdrop = null;
    this.measure();
  };

  Board.prototype.measure = function () {
    var top = this.insetTop * this.ratio;
    var room = Math.max(40, this.height - top - this.insetBottom * this.ratio);
    var radius = Math.min(SK.MAX_RING, this.scaleRing + 0.5);
    var pad = 6 * this.ratio;
    var size = Math.min((this.width - pad * 2) / (ROOT3 * (2 * radius + 1)), (room - pad * 2) / (3 * radius + 2));
    this.size = Math.max(4, size);
    this.x = this.width / 2;
    this.y = top + room / 2;
  };

  Board.prototype.at = function (index) {
    var cell = SK.CELLS[index];
    return {
      x: this.x + this.size * ROOT3 * (cell.q + cell.r / 2),
      y: this.y + this.size * 1.5 * cell.r
    };
  };

  Board.prototype.hit = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var px = ((clientX - rect.left) * this.ratio - this.x) / this.size;
    var py = ((clientY - rect.top) * this.ratio - this.y) / this.size;
    var best = -1;
    var near = 1;
    SK.CELLS.forEach(function (cell) {
      var dx = ROOT3 * (cell.q + cell.r / 2) - px;
      var dy = 1.5 * cell.r - py;
      var d = Math.hypot(dx, dy);
      if (d < near) {
        near = d;
        best = cell.index;
      }
    });
    if (best > 0 && near > 0.95 && Math.hypot(px, py) < 1.3) return 0;
    return best;
  };

  Board.prototype.bind = function () {
    var self = this;
    var canvas = this.canvas;

    canvas.addEventListener("pointerdown", function (event) {
      if (event.button > 0) return;
      event.preventDefault();
      self.showCursor = false;
      var index = self.hit(event.clientX, event.clientY);
      var info = { from: index, x: event.clientX, y: event.clientY, mode: "none", last: index };
      if (index < 0) {
        self.hooks.clear();
      } else if (index === 0) {
        self.hooks.tap();
      } else if (index >= self.game.open()) {
        self.hooks.locked();
      } else if (self.game.flare && self.game.flare.cell === index) {
        self.hooks.flare();
      } else if (self.game.state.board[index] >= 0) {
        info.mode = "hold";
      } else {
        info.mode = "paint";
        self.hooks.place(index);
      }
      self.pointers.set(event.pointerId, info);
      self.hover = index;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        return;
      }
    });

    canvas.addEventListener("pointermove", function (event) {
      var index = self.hit(event.clientX, event.clientY);
      if (event.pointerType === "mouse" || self.pointers.size) self.hover = index;
      var info = self.pointers.get(event.pointerId);
      if (!info) {
        canvas.style.cursor = index < 0 ? "default" : "pointer";
        return;
      }
      info.nowX = event.clientX;
      info.nowY = event.clientY;
      if (info.mode === "hold" && Math.hypot(event.clientX - info.x, event.clientY - info.y) > 9) {
        info.mode = "drag";
        self.hooks.select(info.from);
      }
      if (info.mode === "paint" && index !== info.last && index > 0 && index < self.game.open()) {
        info.last = index;
        if (self.game.state.board[index] < 0) self.hooks.place(index, true);
      }
    });

    function finish(event) {
      var info = self.pointers.get(event.pointerId);
      if (!info) return;
      self.pointers.delete(event.pointerId);
      if (event.type !== "pointerup") return;
      var index = self.hit(event.clientX, event.clientY);
      if (info.mode === "hold") self.hooks.select(info.from === self.selected ? -1 : info.from);
      if (info.mode === "drag" && index > 0 && index !== info.from) self.hooks.move(info.from, index);
      if (event.pointerType !== "mouse") self.hover = -1;
    }

    canvas.addEventListener("pointerup", finish);
    canvas.addEventListener("pointercancel", finish);
    canvas.addEventListener("pointerleave", function () {
      if (!self.pointers.size) self.hover = -1;
    });
    canvas.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });
  };

  /* Moves the keyboard cursor to the neighbour that best matches a direction. */
  Board.prototype.steer = function (dx, dy) {
    var from = SK.CELLS[this.cursor];
    var open = this.game.open();
    var fx = ROOT3 * (from.q + from.r / 2);
    var fy = 1.5 * from.r;
    var best = this.cursor;
    var bestScore = 0.3;
    var self = this;
    if (!this.showCursor) {
      this.showCursor = true;
      this.column = fx;
      this.hooks.select(-1);
      return;
    }
    from.near.forEach(function (index) {
      if (index >= open) return;
      var cell = SK.CELLS[index];
      var x = ROOT3 * (cell.q + cell.r / 2);
      var score = ((x - fx) * dx + (1.5 * cell.r - fy) * dy) / ROOT3;
      if (dy) score -= Math.abs(x - (self.column || 0)) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    this.cursor = best;
    if (dx) this.column = ROOT3 * (SK.CELLS[best].q + SK.CELLS[best].r / 2);
    this.hover = -1;
    this.hooks.select(this.game.state.board[best] >= 0 ? best : -1);
  };

  Board.prototype.burst = function (index, color, count, speed) {
    var at = this.at(index);
    var total = this.calm ? Math.ceil(count / 4) : count;
    for (var i = 0; i < total && this.sparks.length < 420; i += 1) {
      var a = Math.random() * TAU;
      var v = this.size * (speed || 3) * (0.4 + Math.random());
      this.sparks.push({
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.4 + Math.random() * 0.5,
        age: 0,
        size: this.size * (0.05 + Math.random() * 0.07),
        color: color
      });
    }
  };

  Board.prototype.float = function (index, text, color, scale, drift) {
    var at = this.at(index);
    if (this.floats.length > 26) this.floats.shift();
    this.floats.push({
      x: at.x + (drift ? 0 : (Math.random() - 0.5) * this.size * 1.3),
      y: at.y - this.size * 0.4,
      text: text,
      color: color || "#fff0cf",
      scale: scale || 1,
      drift: drift || 0,
      age: 0
    });
  };

  Board.prototype.ripple = function (index, color, reach) {
    this.waves.push({ cell: index, color: color, reach: reach || 2, age: 0 });
  };

  Board.prototype.jolt = function (amount) {
    if (!this.calm) this.shake = Math.min(1, this.shake + amount);
  };

  Board.prototype.tapStar = function (value) {
    this.starPop = 1;
    this.float(0, "+" + SK.format(value), "#fff0cf", 0.75 + this.game.heat * 0.2, FAN[this.fan]);
    this.fan = (this.fan + 1) % FAN.length;
    this.burst(0, this.game.heat > 0.7 ? "#fff3c4" : "#ffb04a", 5 + Math.round(this.game.heat * 6), 4);
  };

  /* One lit bridge per shared edge that gives someone a bonus. */
  Board.prototype.findLinks = function () {
    var game = this.game;
    var T = SK.TYPE;
    var board = game.state.board;
    var open = game.open();
    var links = [];
    for (var i = 1; i < open; i += 1) {
      if (board[i] < 0) continue;
      SK.CELLS[i].near.forEach(function (j) {
        if (j <= i || j >= open || board[j] < 0) return;
        var a = board[i];
        var b = board[j];
        var makerA = SK.MODULES[a].output;
        var makerB = SK.MODULES[b].output;
        var color = null;
        if ((a === T.lens && makerB) || (b === T.lens && makerA)) color = SK.MODULES[T.lens].color;
        else if ((a === T.prism && makerB) || (b === T.prism && makerA)) color = SK.MODULES[T.prism].color;
        else if (a === T.wick && b === T.wick) color = SK.MODULES[T.wick].color;
        else if (a !== b && (a === T.loom || b === T.loom)) color = SK.MODULES[T.loom].color;
        if ((a === T.crown && (b === T.lens || b === T.prism)) || (b === T.crown && (a === T.lens || a === T.prism))) {
          color = SK.MODULES[T.crown].color;
        }
        if (color) links.push({ a: i, b: j, color: color });
      });
    }
    this.links = links;
  };

  Board.prototype.sprite = function (key, paint) {
    var size = this.size;
    var name = key + "@" + size.toFixed(1);
    var found = this.sprites[name];
    if (found) return found;
    if (Object.keys(this.sprites).length > 60) this.sprites = {};
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.ceil(size * 2.3);
    paint(canvas.getContext("2d"), canvas.width / 2);
    this.sprites[name] = canvas;
    return canvas;
  };

  Board.prototype.stamp = function (key, x, y, scale, paint) {
    var image = this.sprite(key, paint);
    var side = image.width * scale;
    this.ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
  };

  Board.prototype.updateGains = function (dt) {
    this.gainClock -= dt;
    var type = this.armed;
    if (type < 0 || !this.game.unlocked(type)) {
      this.gains = null;
      return;
    }
    var key = type + ":" + this.game.revision;
    if (key === this.gainKey || (this.gainClock > 0 && this.gains)) return;
    this.gainKey = key;
    this.gainClock = 0.25;
    this.gains = this.game.previewAll(type);
    var best = -1;
    var self = this;
    Object.keys(this.gains).forEach(function (index) {
      if (best < 0 || self.gains[index].up.cmp(self.gains[best].up) > 0) best = Number(index);
    });
    this.best = best >= 0 && !this.gains[best].up.isZero() ? best : -1;
  };

  function ease(value) {
    return 1 - Math.pow(1 - value, 3);
  }

  Board.prototype.advance = function (dt) {
    this.time += dt;
    var target = this.game.state.ring;
    if (Math.abs(this.scaleRing - target) > 0.002) {
      this.scaleRing += (target - this.scaleRing) * Math.min(1, dt * 4);
      if (Math.abs(this.scaleRing - target) <= 0.002) this.scaleRing = target;
      this.measure();
    }
    this.starPop = Math.max(0, this.starPop - dt * 5);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    for (var i = 0; i < this.pop.length; i += 1) this.pop[i] = Math.max(0, this.pop[i] - dt * 3);

    this.sparks = this.sparks.filter(function (spark) {
      spark.age += dt;
      if (spark.home) {
        var share = ease(Math.min(1, spark.age / spark.life));
        spark.x = spark.fromX + (spark.home.x - spark.fromX) * share;
        spark.y = spark.fromY + (spark.home.y - spark.fromY) * share;
      } else {
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        spark.vx *= Math.pow(0.08, dt);
        spark.vy *= Math.pow(0.08, dt);
      }
      return spark.age < spark.life;
    });
    this.floats = this.floats.filter(function (item) {
      item.age += dt;
      return item.age < 1;
    });
    this.waves = this.waves.filter(function (item) {
      item.age += dt * 1.5;
      return item.age < 1;
    });

    this.pulseClock -= dt;
    if (this.pulseClock <= 0) {
      this.pulseClock = this.calm ? 1.2 : 0.09;
      var pick = 1 + Math.floor(Math.random() * (this.game.open() - 1));
      var type = this.game.state.board[pick];
      if (type >= 0 && SK.MODULES[type].output && this.sparks.length < 300) {
        var from = this.at(pick);
        this.sparks.push({
          x: from.x,
          y: from.y,
          fromX: from.x,
          fromY: from.y,
          home: { x: this.x, y: this.y },
          life: 0.7 + SK.CELLS[pick].ring * 0.22,
          age: 0,
          size: this.size * 0.075,
          color: SK.MODULES[type].color
        });
      }
    }

    if (this.linkRevision !== this.game.revision) {
      this.linkRevision = this.game.revision;
      this.findLinks();
    }
    this.updateGains(dt);
  };

  Board.prototype.drawBackdrop = function () {
    if (!this.backdrop) {
      this.backdrop = document.createElement("canvas");
      this.backdrop.width = this.width;
      this.backdrop.height = this.height;
      Art.bricks(this.backdrop.getContext("2d", { alpha: false }), this.width, this.height, this.x, this.y, Math.min(this.width, this.height) / 15);
    }
    this.ctx.drawImage(this.backdrop, 0, 0);
  };

  Board.prototype.drawLocked = function () {
    var ctx = this.ctx;
    var game = this.game;
    if (game.state.ring >= SK.MAX_RING) return;
    var ring = game.state.ring + 1;
    var cost = game.ringCost();
    var ready = game.state.energy.gte(cost);
    var glow = ready ? 0.45 + Math.sin(this.time * 4) * 0.2 : 0.16;
    ctx.lineWidth = Math.max(1, this.size * 0.045);
    ctx.setLineDash([this.size * 0.16, this.size * 0.14]);
    ctx.strokeStyle = Art.rgba(ready ? "#ffb04a" : "#d9b9a0", glow);
    for (var i = game.open(); i < SK.openCount(ring); i += 1) {
      var at = this.at(i);
      Art.hex(ctx, at.x, at.y, this.size * 0.86);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };

  Board.prototype.drawCells = function () {
    var ctx = this.ctx;
    var game = this.game;
    var state = game.state;
    var size = this.size;
    var open = game.open();
    var self = this;
    var dragging = -1;
    this.pointers.forEach(function (info) {
      if (info.mode === "drag") dragging = info.from;
    });

    for (var i = 1; i < open; i += 1) {
      var type = state.board[i];
      var ring = SK.CELLS[i].ring;
      var at = this.at(i);
      if (type < 0) {
        var warmth = ring === 1 ? 0.75 : 0.3 / ring;
        this.stamp("slot" + ring, at.x, at.y, 1, function (paint, c) {
          Art.slot(paint, c, c, size, warmth);
        });
        this.drawGhost(i, at);
        continue;
      }
      var spec = SK.MODULES[type];
      var bounce = 1 + Math.sin(this.pop[i] * Math.PI) * 0.16;
      ctx.globalAlpha = i === dragging ? 0.35 : 1;
      this.stamp("tile" + type, at.x, at.y, bounce, function (paint, c) {
        Art.tile(paint, c, c, size, spec.color);
      });
      Art.glyph(ctx, type, at.x, at.y - size * 0.02, size * 0.86 * bounce, this.time + i * 0.7);
      ctx.globalAlpha = 1;
      if (game.boosts.length && game.boostAt(i) > 1) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        Art.hex(ctx, at.x, at.y, size * 0.88);
        ctx.fillStyle = "rgba(255,150,60," + (0.2 + Math.sin(this.time * 9 + i) * 0.07) + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,210,130,0.9)";
        ctx.lineWidth = size * 0.07;
        ctx.stroke();
        ctx.restore();
      }
    }

    this.links.forEach(function (link) {
      var a = self.at(link.a);
      var b = self.at(link.b);
      var mx = (a.x + b.x) / 2;
      var my = (a.y + b.y) / 2;
      var along = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      ctx.lineCap = "round";
      ctx.lineWidth = size * 0.11;
      ctx.strokeStyle = Art.rgba(link.color, 0.72 + Math.sin(self.time * 3 + link.a) * 0.18);
      ctx.beginPath();
      ctx.moveTo(mx - Math.cos(along) * size * 0.2, my - Math.sin(along) * size * 0.2);
      ctx.lineTo(mx + Math.cos(along) * size * 0.2, my + Math.sin(along) * size * 0.2);
      ctx.stroke();
    });
  };

  /* Empty hexes show how good they are for the module in hand. */
  Board.prototype.drawGhost = function (index, at) {
    var ctx = this.ctx;
    var game = this.game;
    var plan = game.state.blueprint;
    if (plan && plan[index] >= 0 && game.has("plan") && game.state.settings.plan) {
      ctx.globalAlpha = 0.2;
      Art.glyph(ctx, plan[index], at.x, at.y, this.size * 0.7, 0);
      ctx.globalAlpha = 1;
    }
    if (this.armed < 0 || !this.gains || !this.gains[index]) return;
    if (this.best === index && game.state.energy.gte(game.placeCost(this.armed))) {
      var beat = 0.5 + Math.sin(this.time * 4) * 0.5;
      Art.hex(ctx, at.x, at.y, this.size * (0.78 + beat * 0.06));
      ctx.lineWidth = this.size * 0.06;
      ctx.strokeStyle = Art.rgba(SK.MODULES[this.armed].color, 0.45 + beat * 0.45);
      ctx.stroke();
      ctx.globalAlpha = 0.28 + beat * 0.22;
      Art.glyph(ctx, this.armed, at.x, at.y, this.size * 0.6, this.time);
      ctx.globalAlpha = 1;
    }
  };

  Board.prototype.outline = function (index, color, width) {
    var at = this.at(index);
    Art.hex(this.ctx, at.x, at.y, this.size * 0.95);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = Math.max(1.5, this.size * width);
    this.ctx.stroke();
  };

  Board.prototype.label = function (text, x, y, size, color) {
    var ctx = this.ctx;
    ctx.font = "800 " + Math.round(size) + "px " + this.hooks.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    var half = ctx.measureText(text).width / 2 + size * 0.3;
    x = Math.max(half, Math.min(this.width - half, x));
    ctx.lineWidth = size * 0.28;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(16,9,7,0.85)";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  Board.prototype.drawFocus = function () {
    var ctx = this.ctx;
    var game = this.game;
    var self = this;
    var focus = this.showCursor ? this.cursor : this.hover;
    var shown = this.selected > 0 ? this.selected : focus > 0 && focus < game.open() ? focus : -1;
    var type = shown > 0 ? game.state.board[shown] : -1;
    if (type < 0 && shown > 0 && this.armed >= 0) type = this.armed;
    if (type === SK.TYPE.prism && shown > 0) {
      SK.CELLS[shown].lines.forEach(function (index) {
        if (index > 0 && index < game.open()) self.outline(index, "rgba(233,228,214,0.45)", 0.05);
      });
    } else if (type === SK.TYPE.lens && shown > 0) {
      SK.CELLS[shown].near.forEach(function (index) {
        if (index > 0 && index < game.open()) self.outline(index, "rgba(121,220,187,0.5)", 0.05);
      });
    }
    if (this.selected > 0) this.outline(this.selected, "#fff3d6", 0.09);
    if (this.showCursor) this.outline(this.cursor, "#ffffff", 0.09);
    else if (this.hover > 0 && this.hover < game.open()) this.outline(this.hover, "rgba(255,243,214,0.6)", 0.05);

    if (focus >= game.open() && focus < SK.openCount(game.state.ring + 1)) {
      var spot = this.at(focus);
      this.label("Ring " + (game.state.ring + 1) + ": " + SK.format(game.ringCost()), spot.x, spot.y, this.size * 0.5, "#ffcf8a");
    }

    if (focus > 0 && focus < game.open() && game.state.board[focus] < 0 && this.armed >= 0 && this.gains && this.gains[focus]) {
      var at = this.at(focus);
      var gain = this.gains[focus];
      ctx.globalAlpha = 0.75;
      Art.glyph(ctx, this.armed, at.x, at.y, this.size * 0.75, this.time);
      ctx.globalAlpha = 1;
      var text = gain.down.isZero() ? "+" + SK.format(gain.up) + " W" : "-" + SK.format(gain.down) + " W";
      var place = Math.max(13 * this.ratio, this.size * 0.42);
      this.label(text, at.x, at.y - this.size * 1.02, place, gain.down.isZero() ? "#b9f3d6" : "#ff9d8f");
    }
  };

  Board.prototype.drawFlare = function () {
    var flare = this.game.flare;
    if (!flare) return;
    var ctx = this.ctx;
    var at = this.at(flare.cell);
    var size = this.size;
    var beat = 0.5 + Math.sin(this.time * 7) * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, size * 2);
    glow.addColorStop(0, "rgba(255,214,120,0.75)");
    glow.addColorStop(0.5, "rgba(255,120,40,0.32)");
    glow.addColorStop(1, "rgba(255,90,20,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(at.x - size * 2, at.y - size * 2, size * 4, size * 4);
    ctx.restore();
    ctx.strokeStyle = "#fff6dc";
    ctx.lineCap = "round";
    ctx.lineWidth = size * 0.09;
    for (var i = 0; i < 6; i += 1) {
      var a = (TAU / 6) * i + this.time * 0.8;
      ctx.beginPath();
      ctx.moveTo(at.x + Math.cos(a) * size * 0.98, at.y + Math.sin(a) * size * 0.98);
      ctx.lineTo(at.x + Math.cos(a) * size * (1.12 + beat * 0.18), at.y + Math.sin(a) * size * (1.12 + beat * 0.18));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(at.x, at.y, size * 0.92, -Math.PI / 2, -Math.PI / 2 + TAU * (flare.left / SK.TUNE.flareLife));
    ctx.stroke();
  };

  /* Drawn over the sparks so it stays readable during fast tapping. */
  Board.prototype.drawHeat = function () {
    var ctx = this.ctx;
    if (this.game.heat <= 0.12 || this.collapse) return;
    ctx.font = "800 " + Math.round(Math.max(11 * this.ratio, this.size * 0.44)) + "px " + this.hooks.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#6b210a";
    ctx.fillText("x" + this.game.heatPower().toFixed(1), this.x, this.y);
  };

  Board.prototype.drawStar = function () {
    var ctx = this.ctx;
    var game = this.game;
    var heat = game.heat;
    var swell = 1 + ease(this.starPop) * 0.09 + this.collapse * 1.6;
    var radius = this.size * 0.76 * swell;
    Art.star(ctx, this.x, this.y, radius, this.time, Math.min(1, heat + this.collapse));
    if (heat > 0.01 && !this.collapse) {
      ctx.lineCap = "round";
      ctx.lineWidth = this.size * 0.1;
      ctx.strokeStyle = "rgba(20,10,6,0.6)";
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 0.98, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = heat >= 0.99 ? "#ffffff" : "#ffd27a";
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size * 0.98, -Math.PI / 2, -Math.PI / 2 + TAU * heat);
      ctx.stroke();
    }
  };

  Board.prototype.drawEffects = function () {
    var ctx = this.ctx;
    var self = this;
    this.waves.forEach(function (wave) {
      var at = self.at(wave.cell);
      Art.hex(ctx, at.x, at.y, self.size * (0.9 + ease(wave.age) * wave.reach));
      ctx.strokeStyle = Art.rgba(wave.color, (1 - wave.age) * 0.8);
      ctx.lineWidth = self.size * 0.14 * (1 - wave.age) + 1;
      ctx.stroke();
    });
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    this.sparks.forEach(function (spark) {
      var left = 1 - spark.age / spark.life;
      ctx.globalAlpha = spark.home ? Math.min(1, left * 3) * 0.85 : left;
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, Math.max(0.6, spark.size * (spark.home ? 1 : 0.4 + left * 0.6)), 0, TAU);
      ctx.fill();
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    this.floats.forEach(function (item) {
      ctx.globalAlpha = Math.min(1, (1 - item.age) * 2.2);
      var size = Math.max(12 * self.ratio, Math.min(self.size * 0.55, 30 * self.ratio)) * item.scale;
      var rise = ease(item.age) * self.size * (item.drift ? 2.3 : 1.5);
      self.label(item.text, item.x + Math.sin(item.drift) * rise, item.y - Math.cos(item.drift) * rise, size, item.color);
    });
    ctx.globalAlpha = 1;
  };

  Board.prototype.drawDrag = function () {
    var self = this;
    this.pointers.forEach(function (info) {
      if (info.mode !== "drag" || info.nowX === undefined) return;
      var type = self.game.state.board[info.from];
      if (type < 0) return;
      var rect = self.canvas.getBoundingClientRect();
      var x = (info.nowX - rect.left) * self.ratio;
      var y = (info.nowY - rect.top) * self.ratio - self.size * 0.25;
      self.stamp("tile" + type, x, y, 1.12, function (paint, c) {
        Art.tile(paint, c, c, self.size, SK.MODULES[type].color);
      });
      Art.glyph(self.ctx, type, x, y, self.size * 0.95, self.time);
    });
  };

  /* While refiring, everything on the board falls into the star. */
  Board.prototype.drawCollapse = function () {
    var self = this;
    var share = this.collapse;
    this.fallen.forEach(function (type, index) {
      if (type < 0) return;
      var at = self.at(index);
      var ring = SK.CELLS[index].ring;
      var own = Math.max(0, Math.min(1, share * 1.7 - (ring - 1) * 0.2));
      var pull = own * own;
      var angle = pull * 2.2;
      var dx = (at.x - self.x) * (1 - pull);
      var dy = (at.y - self.y) * (1 - pull);
      var x = self.x + dx * Math.cos(angle) - dy * Math.sin(angle);
      var y = self.y + dx * Math.sin(angle) + dy * Math.cos(angle);
      if (pull >= 1) return;
      self.stamp("tile" + type, x, y, 1 - pull * 0.75, function (paint, c) {
        Art.tile(paint, c, c, self.size, SK.MODULES[type].color);
      });
      Art.glyph(self.ctx, type, x, y, self.size * 0.86 * (1 - pull * 0.75), self.time);
    });
  };

  Board.prototype.draw = function () {
    var ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawBackdrop();
    if (this.shake > 0) {
      var push = this.shake * this.shake * this.size * 0.22;
      ctx.translate(Math.sin(this.time * 61) * push, Math.cos(this.time * 53) * push);
    }
    if (this.collapse > 0) {
      this.drawCollapse();
      this.drawStar();
    } else {
      this.drawLocked();
      this.drawCells();
      this.drawStar();
      this.drawFlare();
      this.drawFocus();
      this.drawDrag();
    }
    this.drawEffects();
    this.drawHeat();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.flash > 0) {
      ctx.fillStyle = "rgba(255,236,200," + Math.min(1, this.flash) * (this.calm ? 0.25 : 0.85) + ")";
      ctx.fillRect(0, 0, this.width, this.height);
    }
  };

  SK.Board = Board;
})();
