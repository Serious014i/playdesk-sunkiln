/* Decimal floating point with an unbounded exponent, so totals never reach Infinity. */
(function (root) {
  "use strict";

  var SK = (root.SK = root.SK || {});
  var MAX_EXPONENT = 1e12;
  var SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

  function BN(m, e) {
    this.m = m;
    this.e = e;
  }

  function make(m, e) {
    if (!(m > 0) || !isFinite(m) || !isFinite(e)) {
      return m > 0 ? new BN(9.99, MAX_EXPONENT) : ZERO;
    }
    if (m < 1 || m >= 10) {
      var shift = Math.floor(Math.log10(m));
      m /= Math.pow(10, shift);
      e += shift;
      if (m >= 10) {
        m /= 10;
        e += 1;
      } else if (m < 1) {
        m *= 10;
        e -= 1;
      }
    }
    if (e > MAX_EXPONENT) return new BN(9.99, MAX_EXPONENT);
    if (e < -300) return ZERO;
    return new BN(m, e);
  }

  var ZERO = new BN(0, 0);

  BN.from = function (value) {
    if (value instanceof BN) return value;
    if (typeof value !== "number" || !(value > 0)) return ZERO;
    if (value === Infinity) return new BN(9.99, MAX_EXPONENT);
    return make(value, 0);
  };

  /* Returns null for anything that is not a plain non-negative number. */
  BN.parse = function (text) {
    if (typeof text === "number") {
      return isFinite(text) && text >= 0 ? BN.from(text) : null;
    }
    if (typeof text !== "string" || text.length > 60) return null;
    var match = /^(\d+(?:\.\d+)?)(?:e([+-]?\d{1,15}))?$/i.exec(text);
    if (!match) return null;
    var m = Number(match[1]);
    var e = match[2] ? Number(match[2]) : 0;
    if (!isFinite(m) || !isFinite(e)) return null;
    return m === 0 ? ZERO : make(m, e);
  };

  BN.pow10 = function (exponent) {
    var whole = Math.floor(exponent);
    return make(Math.pow(10, exponent - whole), whole);
  };

  BN.ZERO = ZERO;

  BN.prototype.add = function (other) {
    var b = BN.from(other);
    if (this.m === 0) return b;
    if (b.m === 0) return this;
    var gap = this.e - b.e;
    if (gap > 17) return this;
    if (gap < -17) return b;
    return make(this.m + b.m * Math.pow(10, -gap), this.e);
  };

  /* Clamps at zero: nothing in the game can go negative. */
  BN.prototype.sub = function (other) {
    var b = BN.from(other);
    if (b.m === 0) return this;
    if (this.cmp(b) <= 0) return ZERO;
    var gap = this.e - b.e;
    if (gap > 17) return this;
    return make(this.m - b.m * Math.pow(10, -gap), this.e);
  };

  BN.prototype.mul = function (other) {
    var b = BN.from(other);
    if (this.m === 0 || b.m === 0) return ZERO;
    return make(this.m * b.m, this.e + b.e);
  };

  BN.prototype.div = function (other) {
    var b = BN.from(other);
    if (this.m === 0) return ZERO;
    if (b.m === 0) return new BN(9.99, MAX_EXPONENT);
    return make(this.m / b.m, this.e - b.e);
  };

  BN.prototype.pow = function (power) {
    if (power === 0) return BN.from(1);
    if (this.m === 0) return ZERO;
    return BN.pow10(this.log10() * power);
  };

  BN.prototype.cmp = function (other) {
    var b = BN.from(other);
    if (this.m === 0 || b.m === 0) return Math.sign(this.m - b.m);
    if (this.e !== b.e) return this.e > b.e ? 1 : -1;
    return Math.sign(this.m - b.m);
  };

  BN.prototype.gte = function (other) {
    return this.cmp(other) >= 0;
  };

  BN.prototype.lt = function (other) {
    return this.cmp(other) < 0;
  };

  BN.prototype.isZero = function () {
    return this.m === 0;
  };

  BN.prototype.log10 = function () {
    return this.m === 0 ? -Infinity : Math.log10(this.m) + this.e;
  };

  BN.prototype.floor = function () {
    if (this.e < 0) return ZERO;
    if (this.e > 15) return this;
    return BN.from(Math.floor(this.m * Math.pow(10, this.e) + 1e-6));
  };

  BN.prototype.toNumber = function () {
    if (this.m === 0) return 0;
    if (this.e > 307) return Number.MAX_VALUE;
    return this.m * Math.pow(10, this.e);
  };

  BN.prototype.toString = function () {
    return this.m === 0 ? "0" : Number(this.m.toPrecision(12)) + "e" + this.e;
  };

  function trim(value) {
    if (value >= 100) return value.toFixed(0);
    if (value >= 10) return value.toFixed(1);
    return value.toFixed(2);
  }

  function groupDigits(value) {
    return String(value).replace(/\B(?=(\d{3})+$)/g, ",");
  }

  function format(value, options) {
    var n = BN.from(value);
    var opts = options || {};
    if (n.m === 0) return "0";
    if (n.e < 3) {
      var small = n.toNumber();
      if (opts.whole || small >= 100 || Math.abs(small - Math.round(small)) < 1e-9) {
        small = opts.whole ? Math.floor(small + 1e-6) : Math.round(small);
        return small >= 1000 ? "1.00K" : String(small);
      }
      return small.toFixed(small >= 10 ? 1 : 2);
    }
    var group = Math.floor(n.e / 3);
    if (!opts.scientific && !format.scientific && group < SUFFIXES.length) {
      var scaled = n.m * Math.pow(10, n.e - group * 3);
      if (scaled >= 999.5) {
        scaled = 1;
        group += 1;
      }
      if (group < SUFFIXES.length) return trim(scaled) + SUFFIXES[group];
    }
    var m = n.m;
    var e = n.e;
    if (m >= 9.995) {
      m = 1;
      e += 1;
    }
    return m.toFixed(2) + "e" + groupDigits(e);
  }

  format.scientific = false;

  SK.BN = BN;
  SK.format = format;
})(typeof window === "undefined" ? globalThis : window);
