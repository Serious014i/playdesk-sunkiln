/* Output chart. Redrawn at device resolution, with gridlines on round values. */
(function () {
  "use strict";

  var SK = (window.SK = window.SK || {});

  function fit(canvas) {
    var ratio = Math.min(3, window.devicePixelRatio || 1);
    var width = Math.round(canvas.clientWidth * ratio);
    var height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return null;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { ctx: canvas.getContext("2d"), width: width, height: height, ratio: ratio };
  }

  function clockLabel(seconds) {
    if (seconds < 90) return Math.round(seconds) + "s";
    if (seconds < 5400) return Math.round(seconds / 60) + "m";
    return (seconds / 3600).toFixed(1) + "h";
  }

  function niceStep(span, count) {
    var rough = span / count;
    var power = Math.pow(10, Math.floor(Math.log10(rough)));
    var part = rough / power;
    return (part > 5 ? 10 : part > 2 ? 5 : part > 1 ? 2 : 1) * power;
  }

  /*
   * points: log10(output + 1). The long view keeps that log scale. The recent
   * view is linear, scaled by its own maximum so huge outputs stay in range.
   */
  function draw(canvas, points, options) {
    var view = fit(canvas);
    if (!view) return;
    var ctx = view.ctx;
    var unit = parseFloat(window.getComputedStyle(canvas).fontSize) * view.ratio;
    var font = "600 " + Math.round(unit * 0.82) + "px " + options.font;
    var top = unit * 0.8;
    var bottom = view.height - unit * 1.5;
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.font = font;
    ctx.textBaseline = "middle";

    var highest = points.reduce(function (max, value) {
      return Math.max(max, value);
    }, 0);
    var values;
    var ceiling;
    var ticks = [];
    var rows = Math.max(2, Math.min(5, Math.floor((bottom - top) / (unit * 2.2))));
    if (options.log) {
      ceiling = Math.max(1, highest * 1.04);
      values = points;
      var logStep = Math.max(1, Math.ceil(ceiling / rows));
      for (var l = 0; l <= ceiling; l += logStep) ticks.push({ at: l, text: l ? SK.format(SK.BN.pow10(l)) : "0" });
    } else {
      var base = Math.floor(highest);
      values = points.map(function (value) {
        return value > 0 ? Math.pow(10, value - base) : 0;
      });
      ceiling = Math.max(0.1, Math.pow(10, highest - base) * 1.1);
      var step = niceStep(ceiling, rows);
      for (var k = 0; k * step <= ceiling; k += 1) {
        ticks.push({ at: k * step, text: k ? SK.format(SK.BN.from(k * step).mul(SK.BN.pow10(base))) : "0" });
      }
    }

    var widest = ticks.reduce(function (max, tick) {
      return Math.max(max, ctx.measureText(tick.text).width);
    }, 0);
    var left = widest + unit * 0.7;
    var right = view.width - unit * 0.6;
    function yOf(value) {
      return bottom - (value / ceiling) * (bottom - top);
    }
    function xOf(index) {
      return points.length < 2 ? right : left + (index / (points.length - 1)) * (right - left);
    }

    ctx.lineWidth = Math.max(1, Math.round(view.ratio));
    ctx.textAlign = "right";
    ticks.forEach(function (tick) {
      var y = Math.round(yOf(tick.at)) + 0.5;
      ctx.strokeStyle = tick.at === 0 ? "rgba(246,234,216,0.3)" : "rgba(246,234,216,0.09)";
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.fillStyle = "#b8a491";
      ctx.fillText(tick.text, left - unit * 0.4, y);
    });

    ctx.fillStyle = "#b8a491";
    ctx.textAlign = "left";
    var span = Math.max(0, points.length - 1) * options.step;
    ctx.fillText(span ? clockLabel(span) + " ago" : "", left, view.height - unit * 0.6);
    ctx.textAlign = "right";
    ctx.fillText("now", right, view.height - unit * 0.6);
    if (points.length < 2) {
      ctx.textAlign = "center";
      ctx.fillText("Gathering data", (left + right) / 2, (top + bottom) / 2);
      return;
    }

    ctx.beginPath();
    values.forEach(function (value, index) {
      if (index === 0) ctx.moveTo(xOf(0), yOf(value));
      else ctx.lineTo(xOf(index), yOf(value));
    });
    ctx.lineWidth = Math.max(1.5, view.ratio * 2);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffb04a";
    ctx.stroke();
    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();
    var fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "rgba(255,139,61,0.34)");
    fill.addColorStop(1, "rgba(255,139,61,0.02)");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(right, yOf(values[values.length - 1]), unit * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3d6";
    ctx.fill();
  }

  SK.Chart = { draw: draw, fit: fit, clockLabel: clockLabel };
})();
