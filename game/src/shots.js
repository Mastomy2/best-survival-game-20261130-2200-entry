// Screenshot scenes: deterministic states the headless shooter loads with
// ?shot=<name>&seed=<n>. Each one stages the game so one screenshot shows a
// different proof of the survival loop — no hand-posing in an editor.
import { CONFIG } from './config.js';
import { PHASES } from './world.js';

export const SHOTS = {
  // Cover: dusk, campfire lit, shelter up, a wolf closing in, HUD full.
  cover: (world) => {
    stageCamp(world, 26, 12, 8, 6, 2, 1);
    world.dayT = 0.65; // deeper dusk than v1 (0.62): moodier cover, still readable
    world.day = 1;
    world.player.x = 1300; world.player.y = 980;
    world.player.face = -1;
    world.structures.push({ kind: 'campfire', x: 1230, y: 940, lit: true });
    world.structures.push({ kind: 'shelter', x: 1420, y: 1000, lit: false });
    world.wolves.push({ x: 1010, y: 880, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 3 });
    world.wolves.push({ x: 1560, y: 1080, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 5 });
    // Third wolf closes from below the shelter — the pack surrounds the fire.
    world.wolves.push({ x: 1400, y: 1150, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 7 });
    world.banner = 'THE PACK STIRS AT DUSK';
    world.bannerSub = 'Chop wood. Build. Be ready when the light dies.';
    world.bannerT = 5;
    world.say('Dusk — the wolves are coming. Stay in the firelight!');
    world.phase = PHASES.PLAY;
  },
  // Bright day: chopping a pine, berries on the bush, pond in view.
  day: (world) => {
    stageCamp(world, 9, 4, 3, 5, 0, 0);
    world.dayT = 0.38;
    world.day = 1;
    // Pick a tree near the pond so the pond, a rock and a berry bush all
    // land in the same frame — v1 staged a lone tree in empty grass.
    const tree = world.trees.reduce((best, t) => {
      const d = Math.hypot(t.x - 850, t.y - 650);
      return !best || d < Math.hypot(best.x - 850, best.y - 650) ? t : best;
    }, null) || world.trees[0];
    world.player.x = tree.x - 60; world.player.y = tree.y + 40;
    world.player.face = 1;
    world.gather.target = tree;
    world.gather.progress = 0.62;
    // Pull the nearest rock and bush into the frame as a visible cluster.
    const rock = world.rocks.reduce((best, r) => (!best || Math.hypot(r.x - tree.x, r.y - tree.y) < Math.hypot(best.x - tree.x, best.y - tree.y) ? r : best), null);
    if (rock) { rock.x = tree.x + 150; rock.y = tree.y + 110; }
    const bush = world.bushes.reduce((best, b) => (!best || Math.hypot(b.x - tree.x, b.y - tree.y) < Math.hypot(best.x - tree.x, best.y - tree.y) ? b : best), null);
    if (bush) { bush.x = tree.x - 170; bush.y = tree.y + 120; bush.berries = 3; }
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
    world.wolves.push({ x: 1680, y: 980, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 4 });
    // v1 put the third wolf at (1300,660): its label sat under the HUD bar.
    // Moved down-right into the frame, still outside the fire scare radius.
    world.wolves.push({ x: 1520, y: 780, hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: 6 });
    world.nightSpawned = true;
    world.banner = 'THE LONG NIGHT';
    world.bannerSub = 'Hold the fire — the wolves own the dark.';
    world.bannerT = 5;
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
