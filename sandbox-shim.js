/* Loads first. Keeps storage and history calls from throwing in a sandboxed frame. */
(function () {
  "use strict";

  function createMemoryStorage() {
    var data = new Map();
    return {
      get length() {
        return data.size;
      },
      key: function (index) {
        var keys = Array.from(data.keys());
        return index >= 0 && index < keys.length ? keys[index] : null;
      },
      getItem: function (key) {
        var name = String(key);
        return data.has(name) ? data.get(name) : null;
      },
      setItem: function (key, value) {
        data.set(String(key), String(value));
      },
      removeItem: function (key) {
        data.delete(String(key));
      },
      clear: function () {
        data.clear();
      }
    };
  }

  var persistent = false;
  try {
    var probe = "__sunkiln_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    persistent = true;
  } catch (error) {
    persistent = false;
  }

  if (!persistent) {
    try {
      Object.defineProperty(window, "localStorage", {
        value: createMemoryStorage(),
        configurable: true
      });
    } catch (error) {
      persistent = false;
    }
  }

  window.SUNKILN_STORAGE_PERSISTS = persistent;

  ["pushState", "replaceState"].forEach(function (name) {
    try {
      var original = window.history[name];
      window.history[name] = function () {
        try {
          return original.apply(window.history, arguments);
        } catch (error) {
          return undefined;
        }
      };
    } catch (error) {
      return;
    }
  });
})();
