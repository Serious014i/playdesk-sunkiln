/* Every balance number lives here. tools outside the bundle simulate these values. */
(function (root) {
  "use strict";

  var SK = (root.SK = root.SK || {});

  SK.MODULES = [
    {
      id: "wick",
      name: "Wick",
      color: "#ffb04a",
      output: 1,
      cost: 10,
      grow: 1.32,
      levelCost: 30,
      levelGrow: 1.2,
      bonus: 0.25,
      source: "Wicks",
      rule: "+25% for each Wick beside it",
      short: "Likes other Wicks"
    },
    {
      id: "lens",
      name: "Lens",
      color: "#79dcbb",
      boost: 0.5,
      boostStep: 0.05,
      cost: 300,
      grow: 1.7,
      levelCost: 900,
      levelGrow: 2.1,
      rule: "Makes no power. Everything beside it gets +50%",
      short: "Boosts its neighbours"
    },
    {
      id: "drifter",
      name: "Drifter",
      color: "#6fb4f2",
      output: 9,
      cost: 1100,
      grow: 1.32,
      levelCost: 3300,
      levelGrow: 1.2,
      bonus: 0.4,
      source: "distance",
      rule: "+40% for each ring between it and the star",
      short: "Stronger far from the star"
    },
    {
      id: "loom",
      name: "Loom",
      color: "#c3d861",
      output: 110,
      cost: 1.8e4,
      grow: 1.32,
      levelCost: 5.4e4,
      levelGrow: 1.2,
      bonus: 0.4,
      source: "variety",
      rule: "+40% for each different kind beside it",
      short: "Loves a mixed crowd"
    },
    {
      id: "bloom",
      name: "Bloom",
      color: "#ff7f7a",
      output: 380,
      cost: 1.8e5,
      grow: 1.32,
      levelCost: 5.4e5,
      levelGrow: 1.2,
      bonus: 0.6,
      source: "open space",
      rule: "+60% for each open, empty hex beside it",
      short: "Needs room to breathe"
    },
    {
      id: "prism",
      name: "Prism",
      color: "#e9e4d6",
      boost: 0.35,
      boostStep: 0.03,
      cost: 1.2e6,
      grow: 1.8,
      levelCost: 4.5e6,
      levelGrow: 2.3,
      rule: "Makes no power. +35% along all six straight lines, to the edge",
      short: "Boosts whole lines"
    },
    {
      id: "chime",
      name: "Chime",
      color: "#e2a86b",
      output: 11000,
      cost: 8.5e6,
      grow: 1.32,
      levelCost: 2.5e7,
      levelGrow: 1.2,
      bonus: 0.2,
      source: "other Chimes",
      rule: "+20% for every other Chime, as long as no Chime touches it",
      short: "Keep Chimes apart"
    },
    {
      id: "crown",
      name: "Crown",
      color: "#f2679a",
      output: 88000,
      cost: 2.3e8,
      grow: 1.32,
      levelCost: 6.9e8,
      levelGrow: 1.2,
      bonus: 1,
      source: "jewels",
      rule: "+100% for each Lens or Prism beside it",
      short: "Craves Lenses and Prisms"
    }
  ];

  SK.RINGS = [0, 0, 1000, 3.8e5, 1.35e7];
  SK.MAX_RING = 4;

  SK.TUNE = {
    unlockShare: 0.35,
    levelLinear: 0.12,
    levelDouble: 10,
    starIdle: 0.4,
    starCost: 40,
    starGrow: 2.3,
    starAdjacent: 0.5,
    tapShare: 0.03,
    heatPerTap: 0.055,
    heatDecay: 0.16,
    heatHold: 0.9,
    heatBonus: 2,
    flareMin: 38,
    flareMax: 65,
    flareLife: 15,
    flareBoost: 4,
    flareTime: 20,
    stormBoost: 2,
    stormTime: 240,
    stormWait: 420,
    offlineHours: 4,
    offlineRate: 0.5,
    fullRateSeconds: 120,
    refireAt: 1e9,
    refireRoot: 0.28,
    refireBase: 4,
    glazeBonus: 0.03,
    achievementBonus: 0.02,
    everCost: 100,
    everGrow: 2.4
  };

  /* Three branches. Each node needs the one before it in its branch. */
  SK.NODES = [
    { id: "hands", branch: 0, cost: 1, name: "Warm Hands", text: "Taps are 3 times stronger" },
    { id: "stoke", branch: 0, cost: 4, name: "Long Stoke", text: "Heat climbs to x5 and fades half as fast" },
    { id: "flares", branch: 0, cost: 12, name: "Restless Star", text: "Flares come twice as often" },
    { id: "surge", branch: 0, cost: 35, name: "Deep Flares", text: "Flares last twice as long" },
    { id: "stoker", branch: 0, cost: 90, name: "Auto-stoker", text: "Taps the star 4 times a second" },

    { id: "seed", branch: 1, cost: 1, name: "Banked Coals", text: "Start each firing with 2,000 energy" },
    { id: "walls", branch: 1, cost: 4, name: "Open Walls", text: "Ring 2 is open from the start" },
    { id: "plan", branch: 1, cost: 8, name: "Blueprint", text: "Rebuilds your last layout for you" },
    { id: "tuner", branch: 1, cost: 25, name: "Auto-tuner", text: "Buys cheap levels for you" },
    { id: "twin", branch: 1, cost: 80, name: "Close Orbit", text: "Touching the star gives +200%, not +50%" },

    { id: "night", branch: 2, cost: 1, name: "Night Shift", text: "Time away earns 80%, not 50%" },
    { id: "dusk", branch: 2, cost: 4, name: "Long Dusk", text: "Time away counts up to 12 hours" },
    { id: "clay", branch: 2, cost: 10, name: "Fine Clay", text: "Placing modules costs 60% less" },
    { id: "resonance", branch: 2, cost: 35, name: "Resonance", text: "All neighbour bonuses are 30% stronger" },
    { id: "deep", branch: 2, cost: 90, name: "Second Coat", text: "Earn 50% more Glaze" }
  ];

  SK.BRANCHES = ["Star", "Kiln", "Craft"];
})(typeof window === "undefined" ? globalThis : window);
