// Screenshot scenes: deterministic states the headless shooter loads with
// ?shot=<name>&seed=<n>. Each one stages the game so one screenshot shows a
// different proof of the survival loop — no hand-posing in an editor.
import { CONFIG } from './config.js';
import { PHASES } from './world.js';

export const SHOTS = {
  // Cover: dusk, campfire lit, shelter up, a wolf closing in, HUD full.
  cover: (world) => {
    stageCamp(world, 26, 12, 8, 6, 2, 1);
    world.dayT = 0.62; // dusk: orange sky, fire already glowing
    world.day = 1;
    world.player.x = 1300; world.player.y = 980;
    world.player.face = -1;
    world.structures.push({ kind: 'campfire', x: 1230, y: 940, lit: true });
    world.structures.push({ kind: 'shelter', x: 1420, y: 1000, lit: false });
    world.wolves.push({ x: 1010, y: 880, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 3 });
    world.wolves.push({ x: 1620, y: 1120, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 5 });
    world.say('Dusk — the wolves are coming. Stay in the firelight!');
    world.phase = PHASES.PLAY;
  },
  // Bright day: chopping a pine, berries on the bush, pond in view.
  day: (world) => {
    stageCamp(world, 9, 4, 3, 5, 0, 0);
    world.dayT = 0.38;
    world.day = 1;
    const tree = world.trees.find((t) => Math.abs(t.x - 1150) < 400 && Math.abs(t.y - 900) < 300) || world.trees[0];
    world.player.x = tree.x - 60; world.player.y = tree.y + 40;
    world.player.face = 1;
    world.gather.target = tree;
    world.gather.progress = 0.62;
    world.say('Chop wood, mine stone, pick berries — daylight is for gathering.');
    world.phase = PHASES.PLAY;
  },
  // Deep night: two wolves at the edge of the firelight, torch in hand.
  night: (world) => {
    stageCamp(world, 14, 8, 5, 2, 1, 2);
    world.dayT = 0.82;
    world.day = 2;
    world.player.x = 1300; world.player.y = 960;
    world.player.face = 1;
    world.structures.push({ kind: 'campfire', x: 1240, y: 920, lit: true });
    world.structures.push({ kind: 'shelter', x: 1430, y: 1010, lit: false });
    world.wolves.push({ x: 1060, y: 830, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 2 });
    world.wolves.push({ x: 1560, y: 840, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 4 });
    world.wolves.push({ x: 1300, y: 660, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 6 });
    world.nightSpawned = true;
    world.say('Night — the pack hunts. The fire is your only friend.');
    world.phase = PHASES.PLAY;
  },
  // Crafting: panel open, a stocked inventory, campfire behind.
  craft: (world) => {
    stageCamp(world, 18, 10, 9, 8, 1, 1);
    world.dayT = 0.5;
    world.day = 1;
    world.player.x = 1300; world.player.y = 970;
    world.player.face = -1;
    world.structures.push({ kind: 'campfire', x: 1230, y: 930, lit: true });
    world.craftOpen = true;
    world.say('Craft with keys 1-4: campfire, shelter, torch, cooked meal.');
    world.phase = PHASES.PLAY;
  },
};

function stageCamp(world, wood, stone, fiber, berries, meal, torch) {
  world.inventory = { wood, stone, fiber, berries, meal, torch };
  world.health = 82;
  world.hunger = 64;
  world.stats.gathered = wood + stone + fiber + berries;
  world.stats.built = 2;
  world.stats.wolvesRepelled = 1;
  world.camera.x = world.player.x;
  world.camera.y = world.player.y;
}

export function applyShot(world, name) {
  const fn = SHOTS[name];
  if (!fn) return false;
  fn(world);
  // Keep the staged scene still: the shooter freezes time by holding the
  // clock, so the dusk/night staging does not drift during the capture.
  world.shotFrozen = true;
  return true;
}
