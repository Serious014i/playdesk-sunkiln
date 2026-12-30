/* Saves, repair of damaged saves, and text codes. */
(function (root) {
  "use strict";

  var SK = (root.SK = root.SK || {});
  var BN = SK.BN;
  var MAIN_KEY = "sunkiln.save";
  var BACKUP_KEY = "sunkiln.backup";
  var CODE_TAG = "SUNKILN1";

  function whole(value, max) {
    return typeof value === "number" && isFinite(value) && value > 0 ? Math.min(max, Math.floor(value)) : 0;
  }

  function positive(value, max) {
    return typeof value === "number" && isFinite(value) && value > 0 ? Math.min(max, value) : 0;
  }

  function big(value) {
    return BN.parse(value) || BN.ZERO;
  }

  function flags(source, allowed) {
    var out = {};
    if (!source || typeof source !== "object") return out;
    allowed.forEach(function (item) {
      if (source[item.id] === true || (Array.isArray(source) && source.indexOf(item.id) >= 0)) out[item.id] = true;
    });
    return out;
  }

  function boardFrom(source, open) {
    return SK.CELLS.map(function (cell, index) {
      var type = Array.isArray(source) ? source[index] : -1;
      var valid = Number.isInteger(type) && type >= 0 && type < SK.MODULES.length;
      return valid && index > 0 && index < open ? type : -1;
    });
  }

  /* Rebuilds a clean state field by field, so a bad value costs only itself. */
  function repair(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    if (data.version !== 1) return null;
    var state = SK.newState();
    ["energy", "runEarned", "allEarned", "peak", "runPeak", "glaze", "glazeTotal"].forEach(function (key) {
      state[key] = big(data[key]);
    });
    if (state.glazeTotal.lt(state.glaze)) state.glazeTotal = state.glaze;
    state.ring = Math.max(1, whole(data.ring, SK.MAX_RING));
    state.board = boardFrom(data.board, SK.openCount(state.ring));
    state.levels = SK.MODULES.map(function (module, index) {
      return whole(Array.isArray(data.levels) ? data.levels[index] : 0, 1e6);
    });
    state.star = whole(data.star, 1e6);
    state.nodes = flags(data.nodes, SK.NODES);
    state.achievements = flags(data.achievements, SK.ACHIEVEMENTS);
    ["ever", "refires", "taps", "flares"].forEach(function (key) {
      state[key] = whole(data[key], 1e12);
    });
    ["runTime", "playTime", "fastest"].forEach(function (key) {
      state[key] = positive(data[key], 1e12);
    });
    state.stormWait = positive(data.stormWait, SK.TUNE.stormWait);
    state.heatFull = data.heatFull === true;
    state.cameBack = data.cameBack === true;
    state.savedAt = positive(data.savedAt, 1e15);
    if (Array.isArray(data.blueprint)) state.blueprint = boardFrom(data.blueprint, SK.CELLS.length);
    if (data.history && Array.isArray(data.history.points)) {
      state.history.step = Math.max(1, whole(data.history.step, 1e9));
      state.history.points = data.history.points.slice(-240).map(function (value) {
        return positive(value, 1e12);
      });
    }
    if (data.settings && typeof data.settings === "object") {
      Object.keys(state.settings).forEach(function (key) {
        if (typeof data.settings[key] === "boolean") state.settings[key] = data.settings[key];
      });
    }
    return state;
  }

  function toText(state) {
    return JSON.stringify(state, function (key, value) {
      return value instanceof BN ? value.toString() : value;
    });
  }

  function checksum(text) {
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function fromText(text) {
    try {
      return repair(JSON.parse(text));
    } catch (error) {
      return null;
    }
  }

  function encode(state) {
    var body = btoa(toText(state));
    return CODE_TAG + "." + body + "." + checksum(body);
  }

  function decode(code) {
    var clean = String(code || "").replace(/\s+/g, "");
    if (!clean) return { error: "Paste a save code first." };
    var parts = clean.split(".");
    if (parts[0] !== CODE_TAG) return { error: "That is not a Sunkiln save code." };
    if (parts.length !== 3 || checksum(parts[1]) !== parts[2]) return { error: "Part of the code is missing. Copy all of it and try again." };
    try {
      var state = fromText(atob(parts[1]));
      return state ? { state: state } : { error: "This code can't be read." };
    } catch (error) {
      return { error: "This code can't be read." };
    }
  }

  /* Stored text carries its checksum, so half-written data is noticed. */
  function pack(state) {
    var text = toText(state);
    return checksum(text) + text;
  }

  function unpack(raw) {
    if (typeof raw !== "string" || raw.length < 10) return null;
    var text = raw.slice(8);
    return checksum(text) === raw.slice(0, 8) ? fromText(text) : null;
  }

  function read(key) {
    try {
      return root.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function write(state) {
    try {
      var current = root.localStorage.getItem(MAIN_KEY);
      if (current && unpack(current)) root.localStorage.setItem(BACKUP_KEY, current);
      root.localStorage.setItem(MAIN_KEY, pack(state));
      return true;
    } catch (error) {
      return false;
    }
  }

  function load() {
    var raw = read(MAIN_KEY);
    var backup = read(BACKUP_KEY);
    var state = unpack(raw);
    if (state) return { state: state, from: "save" };
    state = unpack(backup);
    if (state) return { state: state, from: "backup" };
    return { state: null, from: raw || backup ? "damaged" : "none" };
  }

  function clear() {
    try {
      root.localStorage.removeItem(MAIN_KEY);
      root.localStorage.removeItem(BACKUP_KEY);
    } catch (error) {
      return;
    }
  }

  SK.Save = {
    MAIN_KEY: MAIN_KEY,
    BACKUP_KEY: BACKUP_KEY,
    repair: repair,
    encode: encode,
    decode: decode,
    pack: pack,
    unpack: unpack,
    write: write,
    load: load,
    clear: clear
  };
})(typeof window === "undefined" ? globalThis : window);
