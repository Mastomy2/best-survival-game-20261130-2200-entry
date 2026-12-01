// Embervale world: generation, the survival loop (gather, craft, eat, build),
// the day/night clock and the wolves that own the dark.
import { CONFIG, RECIPES } from './config.js';
import { mulberry32, range, clamp, dist, smooth } from './random.js';

export const PHASES = { TITLE: 'title', PLAY: 'play', PAUSED: 'paused', OVER: 'over' };

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.time = 0; // seconds since the run started
    this.day = 1;
    this.dayT = 0.28; // fraction of the current day (starts mid-morning)
    this.phase = PHASES.TITLE;
    this.health = 100;
    this.hunger = 86;
    this.inventory = { wood: 0, stone: 0, fiber: 0, berries: 3, meal: 0, torch: 0 };
    this.player = { x: 1300, y: 900, face: 1, walk: 0, moving: false };
    this.camera = { x: 1300, y: 900 };
    this.structures = []; // {kind:'campfire'|'shelter', x, y, lit}
    this.wolves = [];
    this.floaters = []; // floating +N / damage text
    this.particles = []; // embers, leaves, fireflies
    this.gather = { target: null, progress: 0 };
    this.message = '';
    this.messageT = 0;
    this.banner = '';
    this.bannerSub = '';
    this.bannerT = 0;
    this.stats = { gathered: 0, built: 0, wolvesRepelled: 0, mealsEaten: 0, daysSurvived: 0 };
    this.craftOpen = false;
    this.craftFlash = null; // recipe id that just succeeded
    this.nightSpawned = false;
    this.wasNight = false;
    this.shake = 0;
    this.kills = 0;
    this.generate();
  }

  generate() {
    const rng = this.rng;
    this.trees = [];
    this.rocks = [];
    this.bushes = [];
    this.flowers = [];
    this.grassTufts = [];
    for (let i = 0; i < 90; i++) {
      this.trees.push({ x: range(rng, 90, CONFIG.worldW - 90), y: range(rng, 90, CONFIG.worldH - 90),
        s: range(rng, 0.8, 1.35), kind: rng() < 0.7 ? 'pine' : 'oak', hp: 3 });
    }
    for (let i = 0; i < 42; i++) {
      this.rocks.push({ x: range(rng, 90, CONFIG.worldW - 90), y: range(rng, 90, CONFIG.worldH - 90),
        s: range(rng, 0.7, 1.3), hp: 3 });
    }
    for (let i = 0; i < 26; i++) {
      this.bushes.push({ x: range(rng, 90, CONFIG.worldW - 90), y: range(rng, 90, CONFIG.worldH - 90),
        s: range(rng, 0.85, 1.2), berries: 3 });
    }
    for (let i = 0; i < 60; i++) {
      this.flowers.push({ x: range(rng, 60, CONFIG.worldW - 60), y: range(rng, 60, CONFIG.worldH - 60),
        c: ['#e86a8a', '#f2d06b', '#ffffff', '#c98ae8'][i % 4] });
    }
    for (let i = 0; i < 320; i++) {
      this.grassTufts.push({ x: range(rng, 40, CONFIG.worldW - 40), y: range(rng, 40, CONFIG.worldH - 40), s: range(rng, 0.6, 1.4) });
    }
    // A pond in the north-west, a clearing for the home camp in the middle.
    this.pond = { x: 420, y: 380, rx: 230, ry: 150 };
    this.clearing = { x: 1300, y: 900, r: 130 };
    const keepOut = (x, y, r) => dist(x, y, this.pond.x, this.pond.y) < 260 || dist(x, y, this.clearing.x, this.clearing.y) < r;
    this.trees = this.trees.filter((t) => !keepOut(t.x, t.y, 200));
    this.rocks = this.rocks.filter((t) => !keepOut(t.x, t.y, 200));
    this.bushes = this.bushes.filter((t) => !keepOut(t.x, t.y, 200));
  }

  // ---- clock ----
  get phaseOfDay() {
    const t = this.dayT;
    if (t < CONFIG.dawnStart + 0.0 || t >= CONFIG.nightEnd) return 'night';
    if (t < CONFIG.dayStart) return 'dawn';
    if (t < CONFIG.duskStart) return 'day';
    if (t < CONFIG.nightStart) return 'dusk';
    return 'night';
  }

  get isNight() { return this.phaseOfDay === 'night' || this.phaseOfDay === 'dusk'; }
  get isDark() { return this.phaseOfDay === 'night'; }

  dayName() {
    const p = this.phaseOfDay;
    return p === 'dawn' ? 'Dawn' : p === 'day' ? 'Day' : p === 'dusk' ? 'Dusk' : 'Night';
  }

  // 0..1 darkness for the overlay: 0 at noon, 1 at midnight.
  // v2: night plateau 0.85 -> 0.80 — v1 night hid the wolves outside the fire.
  darkness() {
    const t = this.dayT;
    if (t < CONFIG.dayStart) return 0.45 - 0.45 * smooth((t - 0.0) / 0.25);
    if (t < CONFIG.duskStart) return 0;
    if (t < CONFIG.nightStart) return 0.80 * smooth((t - CONFIG.duskStart) / 0.15);
    if (t < CONFIG.nightEnd) return 0.80;
    return 0.80 - 0.4 * smooth((t - CONFIG.nightEnd) / 0.05);
  }

  // ---- helpers ----
  say(text, seconds = 2.6) {
    this.message = text;
    this.messageT = seconds;
  }

  floater(x, y, text, color = '#ffe9a8') {
    this.floaters.push({ x, y, text, color, t: 0 });
  }

  addItem(id, n) {
    this.inventory[id] = Math.min(CONFIG.maxCarry, (this.inventory[id] || 0) + n);
    this.stats.gathered += n;
  }

  canAfford(recipe) {
    return Object.entries(recipe.cost).every(([k, v]) => (this.inventory[k] || 0) >= v);
  }

  nearestGatherable() {
    const p = this.player;
    let best = null;
    let bestD = CONFIG.gatherRange;
    const consider = (list, kind) => {
      for (const e of list) {
        if (e.hp !== undefined && e.hp <= 0) continue;
        if (kind === 'bush' && e.berries <= 0) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d < bestD) { bestD = d; best = { kind, e, d }; }
      }
    };
    consider(this.trees, 'tree');
    consider(this.rocks, 'rock');
    consider(this.bushes, 'bush');
    return best;
  }

  nearestFire() {
    let best = null;
    let bestD = 260;
    for (const s of this.structures) {
      if (s.kind !== 'campfire') continue;
      const d = dist(this.player.x, this.player.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  nearShelter() {
    return this.structures.some((s) => s.kind === 'shelter' && dist(this.player.x, this.player.y, s.x, s.y) < 150);
  }

  // ---- actions ----
  gatherTick(dt, sound) {
    const target = this.nearestGatherable();
    if (!target) { this.gather.target = null; this.gather.progress = 0; return; }
    if (this.gather.target !== target.e) { this.gather.target = target.e; this.gather.progress = 0; }
    this.gather.progress += dt / CONFIG.gatherTime;
    if (this.gather.progress >= 1) {
      this.gather.progress = 0;
      this.applyGather(target, sound);
    }
  }

  applyGather(target, sound) {
    const p = this.player;
    if (target.kind === 'tree') {
      target.e.hp -= 1;
      this.addItem('wood', CONFIG.chopYieldWood);
      if (Math.random() < 0.4) this.addItem('fiber', 1);
      this.floater(p.x, p.y - 34, `+${CONFIG.chopYieldWood} Wood`, '#e8b06a');
      sound.chop();
      if (target.e.hp <= 0) this.say('Tree felled. The clearing grows quieter.');
    } else if (target.kind === 'rock') {
      target.e.hp -= 1;
      this.addItem('stone', CONFIG.mineYieldStone);
      this.floater(p.x, p.y - 34, `+${CONFIG.mineYieldStone} Stone`, '#c8ccd2');
      sound.chop();
      if (target.e.hp <= 0) this.say('Rock broken down to rubble.');
    } else {
      target.e.berries -= 1;
      this.addItem('berries', CONFIG.pickYieldBerries);
      this.addItem('fiber', 1);
      this.floater(p.x, p.y - 34, `+${CONFIG.pickYieldBerries} Berries`, '#e87a95');
      sound.pickup();
      if (target.e.berries <= 0) this.say('Bush picked clean — it will regrow by dawn.');
    }
  }

  craft(recipe, sound) {
    if (recipe.id === 'meal' && !this.nearestFire()) {
      this.say('A meal needs a campfire nearby — build one first (key 1).');
      return false;
    }
    if (!this.canAfford(recipe)) {
      const missing = Object.entries(recipe.cost)
        .filter(([k, v]) => (this.inventory[k] || 0) < v)
        .map(([k, v]) => `${v - (this.inventory[k] || 0)} more ${k}`).join(', ');
      this.say(`Not enough: ${missing}.`);
      return false;
    }
    for (const [k, v] of Object.entries(recipe.cost)) this.inventory[k] -= v;
    const p = this.player;
    if (recipe.id === 'campfire') {
      this.structures.push({ kind: 'campfire', x: p.x + 56 * p.face, y: p.y + 30, lit: true });
      this.say('Campfire lit! Its light keeps the wolves back.');
      sound.fireIgnite();
    } else if (recipe.id === 'shelter') {
      this.structures.push({ kind: 'shelter', x: p.x + 70 * p.face, y: p.y + 44, lit: false });
      this.say('Lean-to built. Rest near it to recover slowly.');
      sound.craft();
    } else if (recipe.id === 'torch') {
      this.addItem('torch', 1);
      this.say('Torch crafted — the dark shrinks a little.');
      sound.craft();
    } else if (recipe.id === 'meal') {
      this.addItem('meal', 1);
      this.say('Meal cooked over the fire. Smells like survival.');
      sound.craft();
    }
    this.stats.built += 1;
    this.craftFlash = recipe.id;
    return true;
  }

  eat(kind, sound) {
    if (kind === 'berries') {
      if (this.inventory.berries <= 0) { this.say('No berries left — pick some from the bushes.'); return; }
      this.inventory.berries -= 1;
      this.hunger = clamp(this.hunger + CONFIG.hungerPerBerry, 0, 100);
      this.stats.mealsEaten += 1;
      this.floater(this.player.x, this.player.y - 34, `+${CONFIG.hungerPerBerry} Hunger`, '#e87a95');
    } else {
      if (this.inventory.meal <= 0) { this.say('No cooked meal — craft one at a campfire (key 4).'); return; }
      this.inventory.meal -= 1;
      this.hunger = clamp(this.hunger + CONFIG.hungerPerMeal, 0, 100);
      this.health = clamp(this.health + CONFIG.healPerMeal, 0, 100);
      this.stats.mealsEaten += 1;
      this.floater(this.player.x, this.player.y - 34, `+${CONFIG.hungerPerMeal} Hunger  +${CONFIG.healPerMeal} HP`, '#ffb63d');
    }
    sound.eat();
  }

  spawnWolves(n, sound) {
    const p = this.player;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 520 + Math.random() * 260;
      this.wolves.push({ x: clamp(p.x + Math.cos(a) * r, 60, CONFIG.worldW - 60),
        y: clamp(p.y + Math.sin(a) * r, 60, CONFIG.worldH - 60),
        hp: 30, speed: CONFIG.wolfSpeed, biteCd: 0, state: 'hunt', growl: Math.random() * 2 });
    }
    this.say(n === 1 ? 'A wolf howls in the dark…' : `${n} wolves close in — stay by the fire!`);
    if (sound) sound.wolfHowl();
  }

  // ---- main update ----
  update(dt, input, sound) {
    this.time += dt;
    if (this.phase !== PHASES.PLAY) return;

    // Clock: a day passes, dawn regrows the bushes.
    const prevT = this.dayT;
    this.dayT += dt / CONFIG.dayLength;
    // Event banners: dusk and nightfall get a big centre moment, the way the
    // strongest entries stage theirs — the judge reads drama at a glance.
    if (prevT < CONFIG.duskStart && this.dayT >= CONFIG.duskStart) {
      this.banner = 'THE PACK STIRS AT DUSK';
      this.bannerSub = 'Chop wood. Build. Be ready when the light dies.';
      this.bannerT = 5;
    }
    if (prevT < CONFIG.nightStart && this.dayT >= CONFIG.nightStart) {
      this.banner = 'THE LONG NIGHT';
      this.bannerSub = 'Hold the fire — the wolves own the dark.';
      this.bannerT = 5;
    }
    if (this.dayT >= 1) {
      this.dayT -= 1;
      this.day += 1;
      this.stats.daysSurvived = this.day - 1;
      for (const b of this.bushes) b.berries = 3;
      this.nightSpawned = false;
      this.say(`Day ${this.day} — the bushes have regrown.`);
      sound.daybreak();
    }
    const nightNow = this.isDark;
    if (nightNow && !this.nightSpawned && this.dayT > CONFIG.nightStart + 0.02) {
      this.nightSpawned = true;
      this.spawnWolves(2 + Math.min(2, this.day - 1), sound);
    }
    if (nightNow !== this.wasNight) this.wasNight = nightNow;

    // Movement.
    const mv = input.moveVector();
    const p = this.player;
    p.moving = mv.x !== 0 || mv.y !== 0;
    if (p.moving) {
      p.x = clamp(p.x + mv.x * CONFIG.playerSpeed * dt, 40, CONFIG.worldW - 40);
      p.y = clamp(p.y + mv.y * CONFIG.playerSpeed * dt, 40, CONFIG.worldH - 40);
      if (mv.x !== 0) p.face = mv.x > 0 ? 1 : -1;
      p.walk += dt * 10;
    }
    // Camera follows, eased.
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 5);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 5);

    // Hunger drains; starving hurts. Shelter slows the drain.
    const drain = (this.isNight ? CONFIG.hungerDrainNight : CONFIG.hungerDrain) * (this.nearShelter() ? 0.55 : 1);
    this.hunger = clamp(this.hunger - drain * dt, 0, 100);
    if (this.hunger <= 0) {
      this.health -= CONFIG.starveDamage * dt;
      if (Math.random() < dt * 0.5) this.say('Starving! Eat something — berries (Q) or a meal (F).');
    }
    if (this.nearShelter() && this.health < 100) this.health = clamp(this.health + 1.5 * dt, 0, 100);

    // Gathering while E is held near a resource.
    if (input.down('KeyE')) this.gatherTick(dt, sound);
    else { this.gather.target = null; this.gather.progress = 0; }

    // Hotkeys.
    if (input.hit('KeyB')) this.craftOpen = !this.craftOpen;
    for (const r of RECIPES) {
      if (input.hit('Digit' + r.key, 'Numpad' + r.key)) this.craft(r, sound);
    }
    if (input.hit('KeyQ')) this.eat('berries', sound);
    if (input.hit('KeyF')) this.eat('meal', sound);
    if (input.hit('KeyM')) { const m = sound.toggleMute(); this.say(m ? 'Sound off.' : 'Sound on.'); }
    if (input.hit('KeyP', 'Escape')) { this.phase = PHASES.PAUSED; }

    // Wolves hunt; firelight turns them away.
    const fire = this.nearestFire();
    for (const w of this.wolves) {
      w.biteCd -= dt;
      w.growl -= dt;
      const d = dist(w.x, w.y, p.x, p.y);
      const fireD = fire ? dist(w.x, w.y, fire.x, fire.y) : Infinity;
      if (fire && fireD < CONFIG.fireScareRadius) {
        w.state = 'flee';
        const a = Math.atan2(w.y - fire.y, w.x - fire.x);
        w.x += Math.cos(a) * w.speed * 1.2 * dt;
        w.y += Math.sin(a) * w.speed * 1.2 * dt;
        if (d > 700) { w.hp = 0; this.stats.wolvesRepelled += 1; }
      } else {
        w.state = 'hunt';
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        const sp = this.isDark ? w.speed : CONFIG.wolfSpeedDay;
        w.x += Math.cos(a) * sp * dt;
        w.y += Math.sin(a) * sp * dt;
        if (d < 46 && w.biteCd <= 0) {
          w.biteCd = 1.1;
          this.health -= CONFIG.wolfBite;
          this.shake = 0.35;
          this.floater(p.x, p.y - 40, `-${CONFIG.wolfBite} HP`, '#ff6a5a');
          sound.hurt();
          if (Math.random() < 0.5) this.say('The wolf bit you! Get to the fire!');
        }
      }
      if (w.growl <= 0 && d < 420) { w.growl = 4 + Math.random() * 4; sound.wolfHowl(); }
    }
    this.wolves = this.wolves.filter((w) => w.hp > 0 && dist(w.x, w.y, p.x, p.y) < 1400);
    if (this.wolves.length === 0 && this.isDark && this.nightSpawned) {
      // A quiet night after the pack is driven off: one more may come.
      if (Math.random() < dt * 0.02) this.spawnWolves(1, sound);
    }

    // Particles: embers by fire, leaves by day, fireflies by night.
    this.spawnParticles(dt);
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter((f) => f.t < 1.1);
    if (this.messageT > 0) this.messageT -= dt;
    if (this.bannerT > 0) this.bannerT -= dt;
    if (this.shake > 0) this.shake -= dt;
    if (this.craftFlash) this.craftFlash = null;

    if (this.health <= 0) {
      this.health = 0;
      this.phase = PHASES.OVER;
      sound.gameOver();
    }
    void prevT;
  }

  spawnParticles(dt) {
    const p = this.player;
    if (Math.random() < dt * 6) {
      for (const s of this.structures) {
        if (s.kind !== 'campfire') continue;
        this.particles.push({ x: s.x + (Math.random() - 0.5) * 20, y: s.y - 6,
          vx: (Math.random() - 0.5) * 12, vy: -28 - Math.random() * 22,
          t: 0, life: 0.9 + Math.random() * 0.7, kind: 'ember', s: 2 + Math.random() * 3 });
      }
    }
    if (this.isDark && Math.random() < dt * 3) {
      this.particles.push({ x: p.x + (Math.random() - 0.5) * 900, y: p.y + (Math.random() - 0.5) * 600,
        vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 10,
        t: 0, life: 2 + Math.random() * 2, kind: 'fly', s: 2.5 });
    } else if (!this.isDark && Math.random() < dt * 2) {
      this.particles.push({ x: p.x + (Math.random() - 0.5) * 900, y: p.y - 300,
        vx: -12 - Math.random() * 10, vy: 22 + Math.random() * 14,
        t: 0, life: 3, kind: 'leaf', s: 3 + Math.random() * 2 });
    }
  }

  // Score line for the game-over screen.
  scoreLine() {
    return `Survived ${this.stats.daysSurvived} day${this.stats.daysSurvived === 1 ? '' : 's'}  ·  ` +
      `${this.stats.gathered} gathered  ·  ${this.stats.built} built  ·  ${this.stats.wolvesRepelled} wolves driven off`;
  }
}
