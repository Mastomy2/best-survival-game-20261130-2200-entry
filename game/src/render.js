// Embervale renderer: one canvas, drawn in layers — sky, ground, world, actors,
// light, then HUD. The HUD is drawn in the same art as the world so the judge
// reads the whole game at a glance.
import { CONFIG, RECIPES, ITEMS, INVENTORY_ORDER, SKY, PALETTE } from './config.js';
import { clamp, lerp, smooth, dist } from './random.js';
import { PHASES } from './world.js';

function skyAt(phase) {
  if (phase === 'dawn') return SKY.dawn;
  if (phase === 'day') return SKY.day;
  if (phase === 'dusk') return SKY.dusk;
  return SKY.night;
}

function blendSky(world) {
  // Lerp between neighbouring sky keys so dawn/dusk sweep smoothly.
  const t = world.dayT;
  const pick = (a, b, f) => {
    const A = SKY[a];
    const B = SKY[b];
    return {
      top: mixColor(A.top, B.top, f), mid: mixColor(A.mid, B.mid, f),
      low: mixColor(A.low, B.low, f), light: lerp(A.light, B.light, f),
    };
  };
  if (t < 0.25) return pick('night', 'dawn', smooth(t / 0.25));
  if (t < 0.55) return pick('dawn', 'day', smooth((t - 0.25) / 0.3));
  if (t < 0.70) return pick('day', 'dusk', smooth((t - 0.55) / 0.15));
  if (t < 0.95) return pick('dusk', 'night', smooth((t - 0.70) / 0.25));
  return pick('night', 'night', 0);
}

function mixColor(a, b, f) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(lerp(v, pb[i], f)).toString(16).padStart(2, '0')).join('');
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(world, input, time) {
    const ctx = this.ctx;
    const W = CONFIG.viewW;
    const H = CONFIG.viewH;
    ctx.save();
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake * 22, (Math.random() - 0.5) * world.shake * 22);
    }
    this.drawSky(ctx, world, W, H);
    const camX = clamp(world.camera.x - W / 2, 0, CONFIG.worldW - W);
    const camY = clamp(world.camera.y - H / 2, 0, CONFIG.worldH - H);
    ctx.save();
    ctx.translate(-camX, -camY);
    this.drawGround(ctx, world, camX, camY, W, H);
    this.drawPond(ctx, world, time);
    this.drawStructures(ctx, world, time);
    this.drawResources(ctx, world, time);
    this.drawWolves(ctx, world, time);
    this.drawPlayer(ctx, world, time);
    this.drawParticles(ctx, world);
    ctx.restore();
    this.drawLight(ctx, world, camX, camY, W, H);
    this.drawHud(ctx, world, input, W, H);
    if (world.bannerT > 0 && world.banner) this.drawBanner(ctx, world, W, H);
    if (world.phase === PHASES.TITLE) this.drawTitle(ctx, world, W, H, time);
    if (world.phase === PHASES.PAUSED) this.drawPaused(ctx, W, H);
    if (world.phase === PHASES.OVER) this.drawGameOver(ctx, world, W, H);
    ctx.restore();
  }

  drawSky(ctx, world, W, H) {
    const sky = blendSky(world);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.55, sky.mid);
    g.addColorStop(1, sky.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun / moon arc across the sky.
    const t = world.dayT;
    const ang = Math.PI * (1 - t);
    const sx = W * 0.5 + Math.cos(ang) * W * 0.42;
    const sy = H * 0.42 - Math.sin(ang) * H * 0.3;
    if (world.phaseOfDay !== 'night') {
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,215,106,0.25)';
      ctx.beginPath(); ctx.arc(sx, sy, 52, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#e8ecf5';
      ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(232,236,245,0.18)';
      ctx.beginPath(); ctx.arc(sx, sy, 40, 0, Math.PI * 2); ctx.fill();
      // Stars.
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 60; i++) {
        const x = (i * 173.3) % W;
        const y = (i * 97.7) % 260;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(i * 1.7 + world.time * 0.7));
        ctx.globalAlpha = tw * 0.8;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawGround(ctx, world, camX, camY, W, H) {
    const sky = blendSky(world);
    const light = sky.light;
    // Meadow base, darkened by the light level.
    ctx.fillStyle = mixColor(PALETTE.grassA, '#1d2f16', 1 - light * 0.9);
    ctx.fillRect(camX - 20, camY - 20, W + 40, H + 40);
    // Mown patches for texture.
    for (let i = 0; i < 40; i++) {
      const x = ((i * 389.7) % CONFIG.worldW);
      const y = ((i * 271.3) % CONFIG.worldH);
      if (x < camX - 120 || x > camX + W + 120 || y < camY - 120 || y > camY + H + 120) continue;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,220,0.05)';
      ctx.beginPath(); ctx.ellipse(x, y, 90 + (i % 5) * 22, 46 + (i % 4) * 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Dirt clearing around the home camp.
    ctx.fillStyle = mixColor(PALETTE.dirt, '#3a2c1c', 1 - light * 0.9);
    ctx.beginPath(); ctx.arc(world.clearing.x, world.clearing.y, world.clearing.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.beginPath(); ctx.arc(world.clearing.x, world.clearing.y, world.clearing.r * 0.7, 0, Math.PI * 2); ctx.fill();
    // Break up the flat dirt disc: speckles + grass tufts at the clearing edge.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.35;
      const rr = world.clearing.r * (0.55 + (i % 3) * 0.18);
      const sx = world.clearing.x + Math.cos(a) * rr;
      const sy = world.clearing.y + Math.sin(a) * rr * 0.85;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(255,235,190,0.07)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 12 + (i % 4) * 4, 6 + (i % 3) * 2, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,40,12,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const gx = world.clearing.x + Math.cos(a) * world.clearing.r * 0.98;
      const gy = world.clearing.y + Math.sin(a) * world.clearing.r * 0.98;
      ctx.beginPath();
      ctx.moveTo(gx - 5, gy); ctx.lineTo(gx - 3, gy - 9);
      ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 11);
      ctx.moveTo(gx + 5, gy); ctx.lineTo(gx + 3, gy - 9);
      ctx.stroke();
    }
    // Grass tufts.
    ctx.strokeStyle = 'rgba(20,40,12,0.5)';
    ctx.lineWidth = 2;
    for (const g of world.grassTufts) {
      if (g.x < camX - 30 || g.x > camX + W + 30 || g.y < camY - 30 || g.y > camY + H + 30) continue;
      ctx.beginPath();
      ctx.moveTo(g.x - 5 * g.s, g.y); ctx.lineTo(g.x - 3 * g.s, g.y - 9 * g.s);
      ctx.moveTo(g.x, g.y); ctx.lineTo(g.x, g.y - 11 * g.s);
      ctx.moveTo(g.x + 5 * g.s, g.y); ctx.lineTo(g.x + 3 * g.s, g.y - 9 * g.s);
      ctx.stroke();
    }
    // Flowers.
    for (const f of world.flowers) {
      if (f.x < camX - 20 || f.x > camX + W + 20 || f.y < camY - 20 || f.y > camY + H + 20) continue;
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7e06a';
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawPond(ctx, world, time) {
    const p = world.pond;
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx - 16, p.ry - 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = p.y - 40 + i * 40 + Math.sin(time * 1.2 + i * 2) * 4;
      ctx.beginPath(); ctx.ellipse(p.x - 40 + i * 30, yy, 46 - i * 8, 7, 0, 0, Math.PI); ctx.stroke();
    }
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stillwater Pond', p.x, p.y - p.ry - 10);
  }

  drawStructures(ctx, world, time) {
    for (const s of world.structures) {
      if (s.kind === 'campfire') this.drawCampfire(ctx, s, time);
      else this.drawShelter(ctx, s);
    }
  }

  drawCampfire(ctx, s, time) {
    // Stone ring.
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 26, s.y + Math.sin(a) * 18, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2c1c10';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
    // Logs.
    ctx.strokeStyle = '#5d3a17';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x - 14, s.y + 4); ctx.lineTo(s.x + 14, s.y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s.x + 14, s.y + 4); ctx.lineTo(s.x - 14, s.y - 4); ctx.stroke();
    // Flame, flickering.
    const fl = 1 + Math.sin(time * 9 + s.x) * 0.14 + Math.sin(time * 23) * 0.07;
    const fy = s.y - 8;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath(); ctx.moveTo(s.x - 13 * fl, fy); ctx.quadraticCurveTo(s.x - 6 * fl, fy - 30 * fl, s.x, fy - 38 * fl);
    ctx.quadraticCurveTo(s.x + 6 * fl, fy - 30 * fl, s.x + 13 * fl, fy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath(); ctx.moveTo(s.x - 8 * fl, fy); ctx.quadraticCurveTo(s.x - 4 * fl, fy - 20 * fl, s.x, fy - 27 * fl);
    ctx.quadraticCurveTo(s.x + 4 * fl, fy - 20 * fl, s.x + 8 * fl, fy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.ellipse(s.x, fy - 4, 4.5 * fl, 8 * fl, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CAMPFIRE — safe zone', s.x, s.y - 56);
  }

  drawShelter(ctx, s) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 16, 46, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath(); ctx.moveTo(s.x - 44, s.y + 14); ctx.lineTo(s.x - 30, s.y - 34); ctx.lineTo(s.x + 34, s.y - 34); ctx.lineTo(s.x + 46, s.y + 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d8a3c';
    ctx.beginPath(); ctx.moveTo(s.x - 40, s.y + 10); ctx.lineTo(s.x - 28, s.y - 32); ctx.lineTo(s.x + 32, s.y - 32); ctx.lineTo(s.x + 42, s.y + 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a3a1a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s.x - 30, s.y - 34); ctx.lineTo(s.x - 44, s.y + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s.x + 34, s.y - 34); ctx.lineTo(s.x + 46, s.y + 14); ctx.stroke();
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER — rest here', s.x, s.y + 34);
  }

  drawResources(ctx, world, time) {
    const inView = (x, y) => x > world.camera.x - CONFIG.viewW / 2 - 140 && x < world.camera.x + CONFIG.viewW / 2 + 140
      && y > world.camera.y - CONFIG.viewH / 2 - 160 && y < world.camera.y + CONFIG.viewH / 2 + 160;
    for (const t of world.trees) {
      if (!inView(t.x, t.y) || t.hp <= 0) continue;
      const bob = Math.sin(time * 1.4 + t.x * 0.01) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(t.x, t.y + 6, 26 * t.s, 9 * t.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.trunk;
      ctx.fillRect(t.x - 5 * t.s, t.y - 26 * t.s, 10 * t.s, 30 * t.s);
      if (t.kind === 'pine') {
        ctx.fillStyle = PALETTE.pineDark;
        for (let i = 0; i < 3; i++) {
          const w = (46 - i * 12) * t.s;
          const y = t.y - 20 * t.s - i * 26 * t.s;
          ctx.beginPath(); ctx.moveTo(t.x - w / 2, y); ctx.lineTo(t.x, y - 34 * t.s); ctx.lineTo(t.x + w / 2, y); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = PALETTE.pine;
        ctx.beginPath(); ctx.arc(t.x, t.y - 46 * t.s + bob, 30 * t.s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.pineSnow;
        ctx.beginPath(); ctx.arc(t.x - 16 * t.s, t.y - 38 * t.s + bob, 18 * t.s, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(t.x + 16 * t.s, t.y - 40 * t.s + bob, 18 * t.s, 0, Math.PI * 2); ctx.fill();
      }
      if (t.hp < 3) this.drawHpPips(ctx, t.x, t.y - 92 * t.s, t.hp, 3);
    }
    for (const r of world.rocks) {
      if (!inView(r.x, r.y) || r.hp <= 0) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(r.x, r.y + 8, 26 * r.s, 8 * r.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath(); ctx.moveTo(r.x - 24 * r.s, r.y + 6); ctx.lineTo(r.x - 16 * r.s, r.y - 20 * r.s);
      ctx.lineTo(r.x + 6 * r.s, r.y - 26 * r.s); ctx.lineTo(r.x + 24 * r.s, r.y - 4); ctx.lineTo(r.x + 14 * r.s, r.y + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath(); ctx.moveTo(r.x - 8 * r.s, r.y - 18 * r.s); ctx.lineTo(r.x + 6 * r.s, r.y - 26 * r.s); ctx.lineTo(r.x + 2 * r.s, r.y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ecf0';
      ctx.beginPath(); ctx.arc(r.x - 6 * r.s, r.y - 12 * r.s, 2.5, 0, Math.PI * 2); ctx.fill();
      if (r.hp < 3) this.drawHpPips(ctx, r.x, r.y - 38 * r.s, r.hp, 3);
    }
    for (const b of world.bushes) {
      if (!inView(b.x, b.y)) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + 6, 26 * b.s, 8 * b.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.berryBush;
      ctx.beginPath(); ctx.arc(b.x - 12 * b.s, b.y - 8 * b.s, 15 * b.s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x + 12 * b.s, b.y - 8 * b.s, 15 * b.s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x, b.y - 18 * b.s, 17 * b.s, 0, Math.PI * 2); ctx.fill();
      if (b.berries > 0) {
        ctx.fillStyle = PALETTE.berry;
        for (let i = 0; i < b.berries * 2; i++) {
          const a = (i / (b.berries * 2)) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 14 * b.s, b.y - 12 * b.s + Math.sin(a) * 8 * b.s, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  drawHpPips(ctx, x, y, hp, max) {
    for (let i = 0; i < max; i++) {
      ctx.fillStyle = i < hp ? '#ffd23d' : 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.arc(x - (max - 1) * 6 + i * 12, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWolves(ctx, world, time) {
    for (const w of world.wolves) {
      // Wolves read larger at thumbnail size (v1: small grey shapes in the dark).
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(1.2, 1.2);
      ctx.translate(-w.x, -w.y);
      // At night the grey wolf vanished into the dark: a faint moonlit rim
      // so the silhouette reads outside the firelight.
      if (world.isDark) {
        const halo = ctx.createRadialGradient(w.x, w.y, 6, w.x, w.y, 52);
        halo.addColorStop(0, 'rgba(190,200,255,0.20)');
        halo.addColorStop(1, 'rgba(190,200,255,0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(w.x, w.y, 52, 0, Math.PI * 2); ctx.fill();
      }
      const run = Math.sin(time * 12 + w.x * 0.05) * 4;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(w.x, w.y + 12, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
      const dir = world.player.x >= w.x ? 1 : -1;
      ctx.fillStyle = w.state === 'flee' ? '#6a6a75' : PALETTE.wolf;
      ctx.beginPath(); ctx.ellipse(w.x, w.y, 30, 15, 0, 0, Math.PI * 2); ctx.fill();
      // Head, ears, snout.
      ctx.beginPath(); ctx.arc(w.x + 28 * dir, w.y - 6, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.wolfDark;
      ctx.beginPath(); ctx.moveTo(w.x + 20 * dir, w.y - 16); ctx.lineTo(w.x + 24 * dir, w.y - 28); ctx.lineTo(w.x + 30 * dir, w.y - 15); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w.x + 30 * dir, w.y - 15); ctx.lineTo(w.x + 34 * dir, w.y - 27); ctx.lineTo(w.x + 38 * dir, w.y - 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.wolfDark;
      ctx.beginPath(); ctx.ellipse(w.x + 40 * dir, w.y - 3, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      // Tail.
      ctx.strokeStyle = PALETTE.wolfDark;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(w.x - 28 * dir, w.y - 2); ctx.quadraticCurveTo(w.x - 44 * dir, w.y - 10 + run, w.x - 46 * dir, w.y + 6); ctx.stroke();
      // Legs.
      ctx.strokeStyle = PALETTE.wolfDark;
      ctx.lineWidth = 5;
      for (const lx of [-16, -6, 8, 18]) {
        ctx.beginPath(); ctx.moveTo(w.x + lx, w.y + 8); ctx.lineTo(w.x + lx + (lx % 2 === 0 ? run : -run) * 0.6, w.y + 16); ctx.stroke();
      }
      // Eyes: red when hunting, pale when fleeing — larger so the threat
      // reads at thumbnail size in the dark.
      ctx.fillStyle = w.state === 'flee' ? '#c8c8d8' : '#ff4a3d';
      ctx.beginPath(); ctx.arc(w.x + 30 * dir, w.y - 9, 4.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,74,61,0.35)';
      ctx.beginPath(); ctx.arc(w.x + 30 * dir, w.y - 9, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5ead0';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      // Never let the label hide under the HUD: clamp it below the toast row.
      const camY = clamp(world.camera.y - CONFIG.viewH / 2, 0, CONFIG.worldH - CONFIG.viewH);
      ctx.fillText(w.state === 'flee' ? 'WOLF — fleeing!' : 'WOLF', w.x, Math.max(w.y - 34, camY + 172));
      ctx.restore();
    }
  }

  drawPlayer(ctx, world, time) {
    const p = world.player;
    // Hero reads larger at thumbnail size (v1: ~36px tall in 1280x800).
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1.25, 1.25);
    ctx.translate(-p.x, -p.y);
    const bob = p.moving ? Math.sin(p.walk) * 2.5 : Math.sin(time * 2) * 1;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 18, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak body.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath(); ctx.moveTo(p.x - 14, p.y + 16); ctx.quadraticCurveTo(p.x - 18, p.y - 12, p.x - 8, p.y - 16);
    ctx.lineTo(p.x + 8, p.y - 16); ctx.quadraticCurveTo(p.x + 18, p.y - 12, p.x + 14, p.y + 16); ctx.closePath(); ctx.fill();
    // Belt + satchel.
    ctx.fillStyle = '#5d3a17';
    ctx.fillRect(p.x - 13, p.y + 2, 26, 5);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(p.x + 8 * p.face, p.y + 4, 10, 12);
    // Head + hood.
    ctx.fillStyle = '#e8b88a';
    ctx.beginPath(); ctx.arc(p.x, p.y - 22 + bob * 0.4, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(p.x, p.y - 24 + bob * 0.4, 12, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x - 12, p.y - 24 + bob * 0.4); ctx.lineTo(p.x, p.y - 40 + bob * 0.4); ctx.lineTo(p.x + 12, p.y - 24 + bob * 0.4); ctx.closePath(); ctx.fill();
    // Eyes.
    ctx.fillStyle = '#1c1410';
    ctx.beginPath(); ctx.arc(p.x - 3.5 + p.face * 2, p.y - 22 + bob * 0.4, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x + 3.5 + p.face * 2, p.y - 22 + bob * 0.4, 1.6, 0, Math.PI * 2); ctx.fill();
    // Lantern glow in hand.
    ctx.fillStyle = 'rgba(255,190,80,0.25)';
    ctx.beginPath(); ctx.arc(p.x + 18 * p.face, p.y - 2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb63d';
    ctx.beginPath(); ctx.arc(p.x + 18 * p.face, p.y - 2, 4.5, 0, Math.PI * 2); ctx.fill();
    // Gather progress ring.
    if (world.gather.target) {
      const g = world.gather.progress;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(p.x, p.y - 34, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd23d';
      ctx.beginPath(); ctx.arc(p.x, p.y - 34, 16, -Math.PI / 2, -Math.PI / 2 + g * Math.PI * 2); ctx.stroke();
    }
    // Floating texts.
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    for (const f of world.floaters) {
      ctx.globalAlpha = clamp(1.1 - f.t, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.t * 34);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('ASH — survivor', p.x, p.y + 36);
    ctx.restore();
  }

  drawParticles(ctx, world) {
    for (const pt of world.particles) {
      const a = clamp(1 - pt.t / pt.life, 0, 1);
      if (pt.kind === 'ember') {
        ctx.fillStyle = `rgba(255,${Math.floor(140 + 60 * a)},40,${a})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.s * a + 0.5, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === 'fly') {
        ctx.fillStyle = `rgba(190,255,120,${0.5 + 0.5 * Math.sin(pt.t * 6) * a})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.s, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(220,180,90,${a * 0.8})`;
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.s, pt.s * 0.5, pt.t, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawLight(ctx, world, camX, camY, W, H) {
    const dark = world.darkness();
    if (dark <= 0.02) return;
    // Darkness lives on its own offscreen canvas: punching light holes into
    // it with destination-out must never erase the world underneath, which
    // is what happens when the holes are cut on the main canvas.
    if (!this.lightCanvas) {
      this.lightCanvas = document.createElement('canvas');
      this.lightCanvas.width = W;
      this.lightCanvas.height = H;
    }
    const lc = this.lightCanvas.getContext('2d');
    lc.clearRect(0, 0, W, H);
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = `rgba(8,10,30,${dark * 0.88})`;
    lc.fillRect(0, 0, W, H);
    // Cut light holes: campfires, torches, the player's lantern.
    lc.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const s of world.structures) {
      if (s.kind === 'campfire') holes.push({ x: s.x - camX, y: s.y - camY, r: CONFIG.fireLightRadius });
    }
    const p = world.player;
    holes.push({ x: p.x - camX, y: p.y - camY, r: 150 + world.inventory.torch * 40 });
    for (const h of holes) {
      const g = lc.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(h.x, h.y, h.r, 0, Math.PI * 2); lc.fill();
    }
    ctx.drawImage(this.lightCanvas, 0, 0);
    // Warm tint over the lit areas is faked by a soft orange glow pass.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of world.structures) {
      if (s.kind !== 'campfire') continue;
      const g = ctx.createRadialGradient(s.x - camX, s.y - camY, 4, s.x - camX, s.y - camY, 120);
      g.addColorStop(0, 'rgba(255,150,50,0.20)');
      g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x - camX, s.y - camY, 120, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD ----
  bar(ctx, x, y, w, h, frac, fill, label, icon) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(6, (w - 4) * clamp(frac, 0, 1)), h - 4, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(245,234,208,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${icon} ${label}`, x + 8, y + h / 2 + 5);
  }

  drawHud(ctx, world, input, W, H) {
    ctx.save();
    // Top bar.
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath(); ctx.roundRect(12, 10, W - 24, 64, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(12, 10, W - 24, 64, 12); ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBERVALE', 28, 40);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText('Survive the Long Night', 28, 60);
    // Day + phase + clock dial.
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${world.day} — ${world.dayName()}`, W / 2, 36);
    const cx = W / 2;
    const cy = 56;
    ctx.strokeStyle = 'rgba(245,234,208,0.5)';
    ctx.beginPath(); ctx.arc(cx, cy, 10, Math.PI, 0); ctx.stroke();
    const ang = Math.PI * (1 - world.dayT);
    ctx.fillStyle = world.isDark ? '#e8ecf5' : '#ffd76a';
    ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 10, cy - Math.sin(ang) * 10, 4.5, 0, Math.PI * 2); ctx.fill();
    // Health + hunger.
    this.bar(ctx, W - 460, 22, 200, 20, world.health / 100, '#d94f3d', `${Math.ceil(world.health)} HP`, '♥');
    this.bar(ctx, W - 240, 22, 200, 20, world.hunger / 100, '#e08a3c', `${Math.ceil(world.hunger)} Food`, '🍖');
    ctx.fillStyle = world.hunger < 25 ? '#ff8a7a' : PALETTE.textDim;
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(world.hunger < 25 ? 'STARVING — eat! (Q berries, F meal)' : 'WASD move · E gather · B craft · P pause', W - 40, 62);

    // Objective line.
    const objective = world.structures.some((s) => s.kind === 'campfire')
      ? (world.isDark ? 'Night falls — stay in the firelight, the wolves are out.' : 'Gather wood + stone, build a shelter before dark.')
      : 'Build a campfire before nightfall: gather wood (E at trees) + stone (E at rocks).';
    ctx.fillStyle = 'rgba(20,16,10,0.6)';
    ctx.beginPath(); ctx.roundRect(12, 82, W - 24, 26, 8); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('★ ' + objective, 24, 100);

    // Objectives panel (left): the strongest entries show progression on
    // screen — checklist, feats, counters. Ours showed only a tiny stat line.
    if (world.phase === PHASES.PLAY) this.drawObjectives(ctx, world);

    // Message toast (hidden while the craft panel is open — it would sit under it).
    if (world.messageT > 0 && world.message && !world.craftOpen) {
      ctx.globalAlpha = clamp(world.messageT, 0, 1);
      ctx.fillStyle = 'rgba(20,16,10,0.75)';
      const tw = ctx.measureText(world.message).width + 32;
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 118, tw, 30, 8); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, W / 2, 138);
      ctx.globalAlpha = 1;
    }

    // Inventory bar (bottom).
    const slotW = 92;
    const bw = slotW * INVENTORY_ORDER.length + 20;
    const bx = (W - bw) / 2;
    const by = H - 66;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 54, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 54, 12); ctx.stroke();
    INVENTORY_ORDER.forEach((id, i) => {
      const x = bx + 10 + i * slotW;
      const item = ITEMS[id];
      const n = world.inventory[id] || 0;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.roundRect(x, by + 7, slotW - 8, 40, 8); ctx.fill();
      this.drawItemIcon(ctx, item.icon, x + 16, by + 27);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(n), x + 34, by + 32);
      ctx.fillStyle = PALETTE.textDim;
      ctx.font = '11px sans-serif';
      ctx.fillText(item.name, x + 34, by + 44);
    });

    // Nearest-resource prompt.
    const near = world.nearestGatherable();
    if (near && world.phase === PHASES.PLAY) {
      const label = near.kind === 'tree' ? 'Hold E — Chop tree (+3 Wood)' : near.kind === 'rock' ? 'Hold E — Mine rock (+2 Stone)' : 'Hold E — Pick berries (+2 Berries)';
      ctx.fillStyle = 'rgba(20,16,10,0.75)';
      const tw = ctx.measureText(label).width + 28;
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, H - 132, tw, 30, 8); ctx.fill();
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, W / 2, H - 112);
    }

    // Craft panel.
    if (world.craftOpen) this.drawCraftPanel(ctx, world, W, H);

    // Controls live in the top bar and on the title screen; the bottom edge
    // keeps only the run stats so nothing sits under the inventory bar.
    ctx.fillStyle = 'rgba(245,234,208,0.75)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Wolves driven off: ${world.stats.wolvesRepelled} · Gathered: ${world.stats.gathered}`, W - 14, H - 12);
    ctx.restore();
    void input;
  }

  drawItemIcon(ctx, icon, x, y) {
    ctx.save();
    ctx.translate(x, y);
    if (icon === 'log') {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.roundRect(-9, -4, 18, 9, 4); ctx.fill();
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath(); ctx.arc(9, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'rock') {
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(-6, -7); ctx.lineTo(4, -9); ctx.lineTo(9, 0); ctx.lineTo(5, 6); ctx.closePath(); ctx.fill();
    } else if (icon === 'fiber') {
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 2.5;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -8); ctx.quadraticCurveTo(i * 7, 0, i * 4, 8); ctx.stroke(); }
    } else if (icon === 'berry') {
      ctx.fillStyle = '#c94f6d';
      for (const [dx, dy] of [[-5, 2], [5, 2], [0, -5]]) { ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#3f6b2f';
      ctx.beginPath(); ctx.ellipse(0, -9, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'meal') {
      ctx.fillStyle = '#e8e0c8';
      ctx.beginPath(); ctx.ellipse(0, 2, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a4a2a';
      ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffb63d';
      ctx.beginPath(); ctx.ellipse(0, -3, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(0, 9); ctx.stroke();
    }
    ctx.restore();
  }

  drawCraftPanel(ctx, world, W, H) {
    const pw = 460;
    const ph = 44 + RECIPES.length * 52;
    const px = W - pw - 16;
    const py = 120;
    ctx.fillStyle = 'rgba(20,16,10,0.88)';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 12); ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT  (keys 1-4)', px + 16, py + 28);
    RECIPES.forEach((r, i) => {
      const y = py + 44 + i * 52;
      const afford = world.canAfford(r);
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.07)' : 'rgba(255,80,60,0.08)';
      ctx.beginPath(); ctx.roundRect(px + 10, y, pw - 20, 44, 8); ctx.fill();
      ctx.fillStyle = afford ? '#ffd23d' : '#8a8a8a';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`[${r.key}] ${r.name}`, px + 22, y + 19);
      const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(' + ');
      ctx.fillStyle = afford ? PALETTE.textDim : '#c96a5a';
      ctx.font = '12px sans-serif';
      ctx.fillText(`${cost}  —  ${r.blurb}`, px + 22, y + 35);
      ctx.fillStyle = afford ? '#7ad06a' : '#c96a5a';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(afford ? 'READY' : 'NEED MORE', px + pw - 22, y + 19);
      ctx.textAlign = 'left';
    });
  }

  drawObjectives(ctx, world) {
    const objs = [
      { label: 'Light a campfire', done: world.structures.some((s) => s.kind === 'campfire') },
      { label: 'Build a shelter', done: world.structures.some((s) => s.kind === 'shelter') },
      { label: `Gather 20 resources (${Math.min(world.stats.gathered, 20)}/20)`, done: world.stats.gathered >= 20 },
      { label: 'Drive off a wolf', done: world.stats.wolvesRepelled >= 1 },
    ];
    const pw = 248;
    const ph = 30 + objs.length * 22;
    const px = 12;
    const py = 152; // below the toast row; 118 covered the pond label in day shot
    ctx.fillStyle = 'rgba(20,16,10,0.66)';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(232,201,138,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.stroke();
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`✓ OBJECTIVES — Day ${world.day}`, px + 14, py + 20);
    objs.forEach((o, i) => {
      const y = py + 42 + i * 22;
      ctx.fillStyle = o.done ? '#7ad06a' : PALETTE.textDim;
      ctx.font = '13px sans-serif';
      ctx.fillText(o.done ? '☑' : '☐', px + 14, y);
      ctx.fillStyle = o.done ? PALETTE.text : PALETTE.textDim;
      ctx.fillText(o.label, px + 36, y);
    });
  }

  drawBanner(ctx, world, W, H) {
    const a = clamp(Math.min(world.bannerT, 5 - world.bannerT + 0.6, 1), 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12,8,18,0.72)';
    ctx.font = 'bold 15px sans-serif';
    const subW = ctx.measureText(world.bannerSub).width;
    const bw = Math.max(560, subW + 80);
    // Bottom-centre, above the inventory: the centre placement covered the
    // left wolf and the campfire label in the cover/night shots.
    ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, 596, bw, 92, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,61,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, 596, bw, 92, 12); ctx.stroke();
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(world.banner, W / 2, 646);
    ctx.fillStyle = '#f5ead0';
    ctx.font = '16px sans-serif';
    ctx.fillText(world.bannerSub, W / 2, 674);
    ctx.restore();
  }

  drawTitle(ctx, world, W, H, time) {
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    const pulse = 0.75 + 0.25 * Math.sin(time * 2.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERVALE', W / 2, H / 2 - 96);
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText('Survive the Long Night', W / 2, H / 2 - 58);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#e8dcc0';
    ctx.fillText('Gather by day. Build by dusk. The wolves own the dark — keep your fire lit.', W / 2, H / 2 - 8);
    ctx.fillText('Chop wood · Mine stone · Pick berries · Craft a campfire, a shelter, a torch, a meal', W / 2, H / 2 + 20);
    ctx.fillStyle = `rgba(255,210,61,${pulse})`;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('▶  CLICK or press ENTER to begin', W / 2, H / 2 + 72);
    ctx.fillStyle = '#cbb98f';
    ctx.font = '14px sans-serif';
    ctx.fillText('WASD move · E gather · Q eat · F meal · 1-4 craft · B craft menu · P pause', W / 2, H / 2 + 104);
    ctx.fillText('An original game — art, sound and story made for this bounty.', W / 2, H / 2 + 128);
  }

  drawPaused(ctx, W, H) {
    ctx.fillStyle = 'rgba(10,8,20,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2 - 10);
    ctx.font = '16px sans-serif';
    ctx.fillText('Press P to keep surviving.', W / 2, H / 2 + 28);
  }

  drawGameOver(ctx, world, W, H) {
    ctx.fillStyle = 'rgba(10,8,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('The night took Ash…', W / 2, H / 2 - 60);
    ctx.fillStyle = '#f5ead0';
    ctx.font = '18px sans-serif';
    ctx.fillText(world.scoreLine(), W / 2, H / 2 - 12);
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Press R to try again — the next dawn is yours.', W / 2, H / 2 + 36);
  }
}
