// Embervale tuning: every number the survival loop runs on lives here, so a
// balance pass touches one file. Times are in seconds, distances in world px.
export const CONFIG = {
  viewW: 1280,
  viewH: 800,
  worldW: 2600,
  worldH: 1800,
  dayLength: 150, // one full day/night cycle
  dawnStart: 0.0, // fraction of the day: 0.00-0.25 dawn, 0.25-0.55 day,
  dayStart: 0.25, // 0.55-0.70 dusk, 0.70-0.95 night, 0.95-1.00 late night
  duskStart: 0.55,
  nightStart: 0.70,
  nightEnd: 0.95,
  playerSpeed: 235,
  playerRadius: 20,
  gatherRange: 78,
  gatherTime: 0.55, // seconds of holding E per yield
  chopYieldWood: 3,
  mineYieldStone: 2,
  pickYieldBerries: 2,
  pickYieldFiber: 2,
  hungerDrain: 0.55, // per second while walking
  hungerDrainNight: 0.9,
  starveDamage: 2.2, // hp per second at 0 hunger
  wolfBite: 11,
  wolfSpeed: 150,
  wolfSpeedDay: 95,
  fireScareRadius: 210,
  torchLightRadius: 300,
  fireLightRadius: 340,
  healPerMeal: 14,
  hungerPerBerry: 16,
  hungerPerMeal: 45,
  maxCarry: 99,
};

// One entry per craftable: what it costs, what it does, its hotkey.
export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 },
    blurb: 'Light + warmth. Wolves keep their distance.' },
  { key: '2', id: 'shelter', name: 'Lean-to Shelter', cost: { wood: 8, fiber: 4 },
    blurb: 'Rest here: slow heal, hunger drains slower.' },
  { key: '3', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 },
    blurb: 'Carry light into the dark. +1 light radius.' },
  { key: '4', id: 'meal', name: 'Cooked Meal', cost: { berries: 2 },
    blurb: 'Needs a campfire nearby. +45 hunger, +14 health.' },
];

// The six inventory slots, in HUD order, with their draw colours.
export const ITEMS = {
  wood:    { name: 'Wood',    color: '#8a5a2b', dark: '#5d3a17', icon: 'log' },
  stone:   { name: 'Stone',   color: '#9aa3ad', dark: '#5f6670', icon: 'rock' },
  fiber:   { name: 'Fiber',   color: '#c9b458', dark: '#8a7a2e', icon: 'fiber' },
  berries: { name: 'Berries', color: '#c94f6d', dark: '#8a2f47', icon: 'berry' },
  meal:    { name: 'Meal',    color: '#e08a3c', dark: '#9a5a1d', icon: 'meal' },
  torch:   { name: 'Torch',   color: '#ffb63d', dark: '#b97a12', icon: 'torch' },
};
export const INVENTORY_ORDER = ['wood', 'stone', 'fiber', 'berries', 'meal', 'torch'];

// Sky and light: keyed by phase of day so render can lerp between them.
export const SKY = {
  dawn:  { top: '#7d6a9e', mid: '#e8a06a', low: '#f7cf8a', light: 0.55, fog: 'rgba(232,160,106,0.10)' },
  day:   { top: '#6fb3e0', mid: '#a8d8f0', low: '#e8f3d8', light: 1.0,  fog: 'rgba(255,255,255,0.00)' },
  dusk:  { top: '#4a3a72', mid: '#c96a4a', low: '#f09a5a', light: 0.5,  fog: 'rgba(201,106,74,0.12)' },
  night: { top: '#0d1330', mid: '#1c2450', low: '#2c3358', light: 0.16, fog: 'rgba(13,19,48,0.28)' },
};

export const PALETTE = {
  grassA: '#5d8a3c',
  grassB: '#4c7830',
  grassDry: '#7a8a3f',
  dirt: '#8a6a42',
  dirtDark: '#6e5233',
  water: '#3f7fa8',
  waterDeep: '#2c5f82',
  pine: '#2e5d33',
  pineDark: '#234a29',
  pineSnow: '#3d7350',
  trunk: '#6b4a2a',
  rock: '#8d949c',
  rockDark: '#6a7078',
  berryBush: '#3f6b2f',
  berry: '#d14f6e',
  playerCloak: '#d2691e',
  playerHood: '#8a4a12',
  wolf: '#4a4a55',
  wolfDark: '#33333d',
  fireCore: '#ffd23d',
  fireMid: '#ff7a2d',
  fireEdge: '#c93a1e',
  hudBg: 'rgba(20,16,10,0.72)',
  hudLine: '#e8c98a',
  text: '#f5ead0',
  textDim: '#cbb98f',
};
