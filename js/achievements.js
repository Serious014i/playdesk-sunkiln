(function (root) {
  "use strict";

  var SK = (root.SK = root.SK || {});

  function boardHas(game, check) {
    for (var i = 1; i < game.open(); i += 1) {
      if (game.state.board[i] >= 0 && check(i, game.state.board[i])) return true;
    }
    return false;
  }

  function placed(game) {
    return game.counts.reduce(function (sum, count) {
      return sum + count;
    }, 0);
  }

  function around(game, index, check) {
    return SK.CELLS[index].near.filter(function (near) {
      return near > 0 && near < game.open() && check(game.state.board[near]);
    }).length;
  }

  function output(id, name, value, label) {
    return {
      id: id,
      name: name,
      text: "Reach " + label + " output",
      test: function (state) {
        return state.peak.gte(value);
      }
    };
  }

  function topLevel(state) {
    return Math.max.apply(null, state.levels);
  }

  SK.ACHIEVEMENTS = [
    { id: "light", name: "First Light", text: "Tap the star 10 times", test: function (s) { return s.taps >= 10; } },
    { id: "spark", name: "Lit", text: "Place a module", test: function (s, g) { return placed(g) >= 1; } },
    { id: "circle", name: "Full Circle", text: "Surround the star", test: function (s, g) {
      return [1, 2, 3, 4, 5, 6].every(function (i) { return s.board[i] >= 0; });
    } },
    { id: "whitehot", name: "White Hot", text: "Fill the heat ring", test: function (s) { return s.heatFull; } },
    { id: "ring2", name: "More Room", text: "Open ring 2", test: function (s) { return s.ring >= 2; } },
    { id: "ring3", name: "Big Kiln", text: "Open ring 3", test: function (s) { return s.ring >= 3; } },
    { id: "ring4", name: "Cathedral", text: "Open ring 4", test: function (s) { return s.ring >= 4; } },
    { id: "campfire", name: "Campfire", text: "Put 4 Wicks beside one Wick", test: function (s, g) {
      return boardHas(g, function (i, t) {
        return t === SK.TYPE.wick && around(g, i, function (o) { return o === SK.TYPE.wick; }) >= 4;
      });
    } },
    { id: "weaver", name: "Fine Weave", text: "Put 4 other kinds beside a Loom", test: function (s, g) {
      return boardHas(g, function (i, t) {
        if (t !== SK.TYPE.loom) return false;
        var kinds = {};
        around(g, i, function (o) {
          if (o >= 0 && o !== t) kinds[o] = true;
          return false;
        });
        return Object.keys(kinds).length >= 4;
      });
    } },
    { id: "garden", name: "Wide Garden", text: "Give a Bloom 4 empty hexes", test: function (s, g) {
      return boardHas(g, function (i, t) {
        return t === SK.TYPE.bloom && around(g, i, function (o) { return o < 0; }) >= 4;
      });
    } },
    { id: "choir", name: "Choir", text: "Keep 6 Chimes, none touching", test: function (s, g) {
      return g.counts[SK.TYPE.chime] >= 6 && !boardHas(g, function (i, t) {
        return t === SK.TYPE.chime && around(g, i, function (o) { return o === t; }) > 0;
      });
    } },
    { id: "jewel", name: "Crown Jewels", text: "Put 3 Lenses or Prisms beside a Crown", test: function (s, g) {
      return boardHas(g, function (i, t) {
        return t === SK.TYPE.crown && around(g, i, function (o) {
          return o === SK.TYPE.lens || o === SK.TYPE.prism;
        }) >= 3;
      });
    } },
    { id: "tenfold", name: "Tenfold", text: "Give one module a x10 bonus", test: function (s, g) {
      return boardHas(g, function (i) { return g.power[i] >= 10; });
    } },
    { id: "collector", name: "Collector", text: "Have all 8 kinds in the kiln", test: function (s, g) {
      return g.counts.every(function (count) { return count > 0; });
    } },
    output("kilo", "Kilowatt", 1e3, "1K"),
    output("mega", "Megawatt", 1e6, "1M"),
    output("giga", "Gigawatt", 1e9, "1B"),
    output("tera", "Terawatt", 1e12, "1T"),
    output("peta", "Daylight", 1e15, "1Qa"),
    output("exa", "Noon", 1e18, "1Qi"),
    output("yotta", "Every Horizon", 1e24, "1Sp"),
    { id: "level25", name: "Well Tuned", text: "Take a module to level 25", test: function (s) { return topLevel(s) >= 25; } },
    { id: "level75", name: "Fine Tuned", text: "Take a module to level 75", test: function (s) { return topLevel(s) >= 75; } },
    { id: "level150", name: "Perfect Pitch", text: "Take a module to level 150", test: function (s) { return topLevel(s) >= 150; } },
    { id: "flare1", name: "Quick Hands", text: "Catch a flare", test: function (s) { return s.flares >= 1; } },
    { id: "flare30", name: "Flare Keeper", text: "Catch 30 flares", test: function (s) { return s.flares >= 30; } },
    { id: "back", name: "Night Owl", text: "Return to energy earned while away", test: function (s) { return s.cameBack; } },
    { id: "fire1", name: "Second Firing", text: "Refire the kiln", test: function (s) { return s.refires >= 1; } },
    { id: "fire5", name: "Old Potter", text: "Refire 5 times", test: function (s) { return s.refires >= 5; } },
    { id: "fire15", name: "Master Potter", text: "Refire 15 times", test: function (s) { return s.refires >= 15; } },
    { id: "ever1", name: "Everglow", text: "Buy a level of Everglow", test: function (s) { return s.ever >= 1; } },
    { id: "tree", name: "Whole Pattern", text: "Own every Glaze upgrade", test: function (s) {
      return SK.NODES.every(function (node) { return s.nodes[node.id]; });
    } }
  ];
})(typeof window === "undefined" ? globalThis : window);
