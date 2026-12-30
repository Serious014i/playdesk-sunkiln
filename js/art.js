/* Vector drawing for tiles, module marks and the star. Sizes are in canvas pixels. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});
  var TAU = Math.PI * 2;

  function rgba(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }

  function mix(a, b, share) {
    var x = parseInt(a.slice(1), 16);
    var y = parseInt(b.slice(1), 16);
    function channel(shift) {
      return Math.round(((x >> shift) & 255) * (1 - share) + ((y >> shift) & 255) * share);
    }
    return "rgb(" + channel(16) + "," + channel(8) + "," + channel(0) + ")";
  }

  function hex(ctx, x, y, size, round) {
    var corner = size * (round === undefined ? 0.16 : round);
    ctx.beginPath();
    for (var i = 0; i < 6; i += 1) {
      var a = (TAU / 6) * i - Math.PI / 2;
      var b = (TAU / 6) * (i + 1) - Math.PI / 2;
      var ax = x + Math.cos(a) * size;
      var ay = y + Math.sin(a) * size;
      var bx = x + Math.cos(b) * size;
      var by = y + Math.sin(b) * size;
      if (i === 0) ctx.moveTo((ax + bx) / 2, (ay + by) / 2);
      var c = (TAU / 6) * (i + 2) - Math.PI / 2;
      ctx.arcTo(bx, by, x + Math.cos(c) * size, y + Math.sin(c) * size, corner);
    }
    ctx.closePath();
  }

  /* Glazed tile: dark clay side, coloured glaze, a soft highlight along the top. */
  function tile(ctx, x, y, size, color) {
    hex(ctx, x, y + size * 0.09, size * 0.93);
    ctx.fillStyle = "#0c0807";
    ctx.fill();
    hex(ctx, x, y + size * 0.05, size * 0.91);
    ctx.fillStyle = mix(color, "#1a0f0b", 0.72);
    ctx.fill();
    hex(ctx, x, y - size * 0.02, size * 0.89);
    var glaze = ctx.createLinearGradient(x, y - size, x, y + size);
    glaze.addColorStop(0, mix(color, "#241611", 0.5));
    glaze.addColorStop(0.55, mix(color, "#1b110d", 0.72));
    glaze.addColorStop(1, mix(color, "#150d0a", 0.82));
    ctx.fillStyle = glaze;
    ctx.fill();
    hex(ctx, x, y - size * 0.02, size * 0.83);
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.strokeStyle = rgba(color, 0.42);
    ctx.stroke();
  }

  function slot(ctx, x, y, size, warmth) {
    hex(ctx, x, y, size * 0.9);
    ctx.fillStyle = mix("#2b1f19", "#4a2516", warmth);
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.strokeStyle = mix("#5f493d", "#8a4a2b", warmth);
    ctx.stroke();
    hex(ctx, x, y + size * 0.04, size * 0.78);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fill();
  }

  var glyphs = [
    function wick(ctx, s, t, color) {
      var sway = Math.sin(t * 5.1) * 0.05 + Math.sin(t * 8.3) * 0.03;
      ctx.beginPath();
      ctx.arc(0, s * 0.27, s * 0.34, 0.15, Math.PI - 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * sway, -s * 0.52);
      ctx.bezierCurveTo(s * 0.34, -s * 0.12, s * 0.24, s * 0.2, 0, s * 0.2);
      ctx.bezierCurveTo(-s * 0.24, s * 0.2, -s * 0.34, -s * 0.12, s * sway, -s * 0.52);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, s * 0.06, s * 0.08, s * 0.13, 0, 0, TAU);
      ctx.fillStyle = "#fff3d6";
      ctx.fill();
      ctx.fillStyle = color;
    },
    function lens(ctx, s, t) {
      ctx.beginPath();
      ctx.arc(-s * 0.36, 0, s * 0.6, -0.86, 0.86);
      ctx.arc(s * 0.36, 0, s * 0.6, Math.PI - 0.86, Math.PI + 0.86);
      ctx.closePath();
      ctx.globalAlpha *= 0.35;
      ctx.fill();
      ctx.globalAlpha /= 0.35;
      ctx.stroke();
      var beam = 0.42 + Math.sin(t * 2) * 0.04;
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.moveTo(side * s * 0.34, 0);
        ctx.lineTo(side * s * (beam + 0.12), 0);
        ctx.moveTo(side * s * 0.3, -s * 0.22);
        ctx.lineTo(side * s * beam, -s * 0.32);
        ctx.moveTo(side * s * 0.3, s * 0.22);
        ctx.lineTo(side * s * beam, s * 0.32);
        ctx.stroke();
      });
    },
    function drifter(ctx, s, t) {
      ctx.save();
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.52, s * 0.2, 0, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.23, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(Math.cos(t * 1.4) * s * 0.52, Math.sin(t * 1.4) * s * 0.2, s * 0.085, 0, TAU);
      ctx.fill();
      ctx.restore();
    },
    function loom(ctx, s) {
      var gap = s * 0.25;
      for (var i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.44, i * gap);
        ctx.lineTo(s * 0.44, i * gap);
        ctx.stroke();
      }
      ctx.lineWidth *= 1.25;
      for (var j = -1; j <= 1; j += 1) {
        ctx.beginPath();
        for (var k = -1; k <= 1; k += 1) {
          if ((j + k) % 2 === 0) {
            ctx.moveTo(j * gap, k * gap - gap * 0.5);
            ctx.lineTo(j * gap, k * gap + gap * 0.5);
          } else {
            ctx.moveTo(j * gap, k * gap - gap * 0.5);
            ctx.lineTo(j * gap, k * gap - gap * 0.3);
            ctx.moveTo(j * gap, k * gap + gap * 0.3);
            ctx.lineTo(j * gap, k * gap + gap * 0.5);
          }
        }
        ctx.stroke();
      }
    },
    function bloom(ctx, s, t, color) {
      var open = 1 + Math.sin(t * 1.6) * 0.06;
      for (var i = 0; i < 6; i += 1) {
        ctx.save();
        ctx.rotate((TAU / 6) * i + t * 0.12);
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.31 * open, s * 0.13, s * 0.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.11, 0, TAU);
      ctx.fillStyle = "#fff0d8";
      ctx.fill();
      ctx.fillStyle = color;
    },
    function prism(ctx, s, t) {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.44);
      ctx.lineTo(s * 0.42, s * 0.3);
      ctx.lineTo(-s * 0.42, s * 0.3);
      ctx.closePath();
      ctx.stroke();
      ["#ff8b4d", "#ffd873", "#7fe0c0"].forEach(function (shade, index) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.05, -s * 0.02);
        ctx.lineTo(s * (0.16 + index * 0.02), s * (0.02 + index * 0.1));
        ctx.lineTo(s * 0.18, s * (0.12 + index * 0.08));
        ctx.closePath();
        ctx.fillStyle = shade;
        ctx.globalAlpha *= 0.85;
        ctx.fill();
        ctx.globalAlpha /= 0.85;
      });
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.44);
      ctx.lineTo(-s * 0.05, s * (-0.02 + Math.sin(t) * 0.02));
      ctx.lineTo(-s * 0.42, s * 0.3);
      ctx.moveTo(-s * 0.05, -s * 0.02);
      ctx.lineTo(s * 0.42, s * 0.3);
      ctx.stroke();
    },
    function chime(ctx, s, t) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.4, -s * 0.36);
      ctx.lineTo(s * 0.4, -s * 0.36);
      ctx.stroke();
      [-0.27, 0, 0.27].forEach(function (x, index) {
        ctx.save();
        ctx.translate(s * x, -s * 0.36);
        ctx.rotate(Math.sin(t * 2.2 + index * 1.7) * 0.07);
        var length = s * [0.5, 0.78, 0.62][index];
        ctx.beginPath();
        ctx.roundRect(-s * 0.075, s * 0.07, s * 0.15, length, s * 0.07);
        ctx.fill();
        ctx.restore();
      });
    },
    function crown(ctx, s, t, color) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.42, s * 0.26);
      ctx.lineTo(-s * 0.46, -s * 0.22);
      ctx.lineTo(-s * 0.2, s * 0.02);
      ctx.lineTo(0, -s * 0.38);
      ctx.lineTo(s * 0.2, s * 0.02);
      ctx.lineTo(s * 0.46, -s * 0.22);
      ctx.lineTo(s * 0.42, s * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff0d8";
      [-0.46, 0, 0.46].forEach(function (x, index) {
        ctx.beginPath();
        ctx.arc(s * x, s * (index === 1 ? -0.42 : -0.26), s * (0.065 + Math.sin(t * 3 + index * 2) * 0.012), 0, TAU);
        ctx.fill();
      });
      ctx.fillStyle = color;
    }
  ];

  function glyph(ctx, type, x, y, size, t, color) {
    var shade = color || SK.MODULES[type].color;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = shade;
    ctx.strokeStyle = shade;
    ctx.lineWidth = Math.max(1.2, size * 0.09);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    glyphs[type](ctx, size, t, shade);
    ctx.restore();
  }

  function wave(ctx, x, y, radius, t, height, seed) {
    ctx.beginPath();
    for (var i = 0; i <= 48; i += 1) {
      var a = (TAU / 48) * i;
      var swell =
        Math.sin(a * 5 + t * 1.7 + seed) * 0.5 + Math.sin(a * 8 - t * 2.3 + seed * 2) * 0.3 + Math.sin(a * 13 + t * 3.1) * 0.2;
      var d = radius * (1 + swell * height);
      if (i === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
  }

  function star(ctx, x, y, radius, t, heat, bare) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var reach = radius * (3 + heat * 1.2);
    var glow = ctx.createRadialGradient(x, y, radius * 0.5, x, y, reach);
    glow.addColorStop(0, "rgba(255,150,60," + (0.5 + heat * 0.25) + ")");
    glow.addColorStop(0.35, "rgba(226,84,28,0.2)");
    glow.addColorStop(1, "rgba(120,30,10,0)");
    ctx.fillStyle = glow;
    if (!bare) {
      ctx.beginPath();
      ctx.arc(x, y, reach * 0.94, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(232,82,24,0.42)";
    wave(ctx, x, y, radius * 1.14, t, 0.1 + heat * 0.08, 1);
    ctx.fill();
    ctx.fillStyle = "rgba(255,138,46,0.5)";
    wave(ctx, x, y, radius * 1.03, -t * 0.9, 0.07 + heat * 0.05, 4);
    ctx.fill();
    ctx.restore();

    var core = ctx.createRadialGradient(x - radius * 0.2, y - radius * 0.25, radius * 0.1, x, y, radius);
    core.addColorStop(0, "#fffdf2");
    core.addColorStop(0.35 + heat * 0.3, heat > 0.6 ? "#fff3c4" : "#ffe29a");
    core.addColorStop(0.8, "#ff9d3c");
    core.addColorStop(1, "#ee5f1f");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.96, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.94, 0, TAU);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,240,0.2)";
    for (var i = 0; i < 7; i += 1) {
      var spin = t * (0.18 + i * 0.03) + i * 2.4;
      var far = radius * (0.25 + ((i * 37) % 60) / 100);
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(spin) * far,
        y + Math.sin(spin * 0.8) * far,
        radius * (0.14 + (i % 3) * 0.06),
        radius * 0.09,
        spin,
        0,
        TAU
      );
      ctx.fill();
    }
    ctx.restore();
  }

  /* Curved courses of brick around a point: the inside of the kiln. */
  function bricks(ctx, width, height, x, y, unit) {
    ctx.fillStyle = "#130d0b";
    ctx.fillRect(0, 0, width, height);
    var far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    var warm = ctx.createRadialGradient(x, y, unit, x, y, far);
    warm.addColorStop(0, "#5a2814");
    warm.addColorStop(0.3, "#351a11");
    warm.addColorStop(0.65, "#1d120e");
    warm.addColorStop(1, "#120c0a");
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = Math.max(1, unit * 0.05);
    for (var course = 1; course * unit < far + unit; course += 1) {
      var radius = course * unit;
      ctx.strokeStyle = "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,170,110,0.035)";
      ctx.beginPath();
      ctx.arc(x, y, radius + ctx.lineWidth, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      var count = Math.max(6, Math.round((TAU * radius) / (unit * 2.3)));
      ctx.beginPath();
      for (var i = 0; i < count; i += 1) {
        var a = (TAU / count) * (i + (course % 2) * 0.5);
        ctx.moveTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
        ctx.lineTo(x + Math.cos(a) * (radius + unit), y + Math.sin(a) * (radius + unit));
      }
      ctx.stroke();
    }
  }

  SK.Art = { rgba: rgba, mix: mix, hex: hex, tile: tile, slot: slot, glyph: glyph, star: star, bricks: bricks, TAU: TAU };
})();
