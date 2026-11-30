// Pure game rules: no React, no three.js.
export const WORLD = 70; // half size
export const PLAYER_SPEED = 9;
export const BOT_SPEED = 5.5;
export const BULLET_SPEED = 55;
export const BULLET_LIFE = 0.7;
export const PLAYER_DMG = 18;
export const BOT_DMG = 6;
export const PLAYER_FIRE = 0.16;
export const BOT_FIRE = 0.75;
export const BOT_RANGE = 24;
export const ZONE_START = 75;
export const ZONE_END = 6;
export const ZONE_TIME = 140;
export const ZONE_DPS = 6;
export const MAG = 30;
export const RELOAD = 1.6;
export const BOTS = 11;

export type Unit = { id: number; x: number; z: number; hp: number; alive: boolean; yaw: number; cd: number; tx: number; tz: number; name: string };
export type Bullet = { x: number; z: number; vx: number; vz: number; life: number; owner: number; active: boolean };
export type Obstacle = { x: number; z: number; r: number; kind: "rock" | "tree" | "crate" };
export type Pickup = { x: number; z: number; taken: boolean };
export type Wall = { x: number; z: number; alongX: boolean; hp: number; alive: boolean };
export const WALL_COST = 10;
export const WALL_HP = 150;
export const GRID = 4;
export type Feed = { text: string; t: number };

export type State = {
  t: number; player: Unit; bots: Unit[]; bullets: Bullet[]; obstacles: Obstacle[]; pickups: Pickup[];
  zone: { x: number; z: number; r: number }; kills: number; ammo: number; reload: number;
  status: "playing" | "won" | "dead"; walls: Wall[]; wood: number; feed: Feed[]; place: number;
};

const NAMES = ["Raposa", "Trovão", "Kaique", "Luna", "Brasa", "Neblina", "Tatu", "Faísca", "Jaguar", "Nina", "Corvo", "Zeca"];

function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

export function createState(seed = Date.now() % 100000 + 1): State {
  const r = rng(seed);
  const obstacles: Obstacle[] = [];
  for (let i = 0; i < 70; i++) {
    const k = r();
    obstacles.push({ x: (r() * 2 - 1) * WORLD * 0.95, z: (r() * 2 - 1) * WORLD * 0.95, r: k < 0.5 ? 1.1 : k < 0.8 ? 1.8 : 1.3, kind: k < 0.5 ? "tree" : k < 0.8 ? "rock" : "crate" });
  }
  const clear = (x: number, z: number) => obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 2);
  const spot = () => { for (;;) { const x = (r() * 2 - 1) * WORLD * 0.85, z = (r() * 2 - 1) * WORLD * 0.85; if (clear(x, z)) return { x, z }; } };
  const unit = (id: number, name: string): Unit => { const p = spot(); return { id, ...p, hp: 100, alive: true, yaw: 0, cd: 0, tx: p.x, tz: p.z, name }; };
  const player = unit(0, "Você");
  const bots = Array.from({ length: BOTS }, (_, i) => unit(i + 1, NAMES[i] ?? `Bot${i}`));
  const pickups = Array.from({ length: 14 }, () => ({ ...spot(), taken: false }));
  const zc = { x: (r() * 2 - 1) * 20, z: (r() * 2 - 1) * 20 };
  return { t: 0, player, bots, bullets: Array.from({ length: 80 }, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0, owner: 0, active: false })), obstacles, pickups, zone: { ...zc, r: ZONE_START }, kills: 0, ammo: MAG, reload: 0, status: "playing", walls: Array.from({ length: 40 }, () => ({ x: 0, z: 0, alongX: true, hp: 0, alive: false })), wood: 60, feed: [], place: BOTS + 1 };
}

function collide(s: State, u: { x: number; z: number }) {
  for (const o of s.obstacles) {
    const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz), min = o.r + 0.5;
    if (d < min && d > 0.0001) { u.x = o.x + (dx / d) * min; u.z = o.z + (dz / d) * min; }
  }
  for (const w of s.walls) {
    if (!w.alive) continue;
    const lx = w.alongX ? u.x - w.x : u.z - w.z, lz = w.alongX ? u.z - w.z : u.x - w.x;
    if (Math.abs(lx) < GRID / 2 + 0.4 && Math.abs(lz) < 0.6) {
      const nz = lz >= 0 ? 0.6 : -0.6;
      if (w.alongX) u.z = w.z + nz; else u.x = w.x + nz;
    }
  }
  u.x = Math.max(-WORLD, Math.min(WORLD, u.x)); u.z = Math.max(-WORLD, Math.min(WORLD, u.z));
}

function fire(s: State, u: Unit, ax: number, az: number, spread: number) {
  const b = s.bullets.find((b) => !b.active); if (!b) return;
  const a = Math.atan2(ax, az) + (Math.random() - 0.5) * spread;
  b.active = true; b.owner = u.id; b.life = BULLET_LIFE;
  b.x = u.x + Math.sin(a) * 0.9; b.z = u.z + Math.cos(a) * 0.9;
  b.vx = Math.sin(a) * BULLET_SPEED; b.vz = Math.cos(a) * BULLET_SPEED;
}

function wallAt(s: State, x: number, z: number) {
  return s.walls.find((w) => w.alive && (w.alongX ? Math.abs(x - w.x) < GRID / 2 && Math.abs(z - w.z) < 0.3 : Math.abs(z - w.z) < GRID / 2 && Math.abs(x - w.x) < 0.3));
}

/** Builds a wall one grid cell ahead of the player, facing them. Returns true on success. */
export function build(s: State): boolean {
  const p = s.player;
  if (s.status !== "playing" || s.wood < WALL_COST) return false;
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const alongX = Math.abs(fz) >= Math.abs(fx);
  const cx = Math.round(p.x / GRID) * GRID, cz = Math.round(p.z / GRID) * GRID;
  const x = alongX ? cx : cx + Math.sign(fx) * GRID / 2;
  const z = alongX ? cz + Math.sign(fz) * GRID / 2 : cz;
  const w = s.walls.find((w) => !w.alive) ?? s.walls[0]!;
  if (s.walls.some((o) => o.alive && o.x === x && o.z === z && o.alongX === alongX)) return false;
  Object.assign(w, { x, z, alongX, hp: WALL_HP, alive: true });
  s.wood -= WALL_COST;
  return true;
}

export function alive(s: State) { return [s.player, ...s.bots].filter((u) => u.alive); }

function kill(s: State, victim: Unit, killer: string) {
  victim.alive = false; victim.hp = 0;
  s.feed.unshift({ text: `${killer} eliminou ${victim.name}`, t: s.t }); s.feed = s.feed.slice(0, 4);
  if (victim.id === 0) { s.status = "dead"; s.place = alive(s).length + 1; }
  else if (!s.bots.some((b) => b.alive) && s.player.alive) { s.status = "won"; s.place = 1; }
}

export type Input = { mx: number; mz: number; ax: number; az: number; firing: boolean };

export function step(s: State, dt: number, inp: Input) {
  if (s.status !== "playing") return;
  s.t += dt;
  const k = Math.min(1, s.t / ZONE_TIME);
  s.zone.r = ZONE_START + (ZONE_END - ZONE_START) * k;
  const p = s.player;
  // player
  const ml = Math.hypot(inp.mx, inp.mz);
  if (ml > 0.05) { const f = Math.min(1, ml); p.x += (inp.mx / ml) * f * PLAYER_SPEED * dt; p.z += (inp.mz / ml) * f * PLAYER_SPEED * dt; }
  if (Math.hypot(inp.ax, inp.az) > 0.01) p.yaw = Math.atan2(inp.ax, inp.az);
  else if (ml > 0.05) p.yaw = Math.atan2(inp.mx, inp.mz);
  collide(s, p);
  p.cd -= dt;
  if (s.reload > 0) { s.reload -= dt; if (s.reload <= 0) s.ammo = MAG; }
  else if (inp.firing && p.cd <= 0) { fire(s, p, Math.sin(p.yaw), Math.cos(p.yaw), 0.06); p.cd = PLAYER_FIRE; s.ammo--; if (s.ammo <= 0) s.reload = RELOAD; }
  for (const pk of s.pickups) if (!pk.taken && Math.hypot(pk.x - p.x, pk.z - p.z) < 1.4 && p.hp < 100) { pk.taken = true; p.hp = Math.min(100, p.hp + 40); }
  // bots
  const all = alive(s);
  for (const b of s.bots) {
    if (!b.alive) continue;
    let target: Unit | null = null, best = BOT_RANGE;
    for (const o of all) { if (o === b || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < best) { best = d; target = o; } }
    const zd = Math.hypot(b.tx - s.zone.x, b.tz - s.zone.z);
    if (Math.hypot(b.tx - b.x, b.tz - b.z) < 2 || zd > s.zone.r * 0.8) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * s.zone.r * 0.7;
      b.tx = s.zone.x + Math.sin(a) * rr; b.tz = s.zone.z + Math.cos(a) * rr;
    }
    let dx = b.tx - b.x, dz = b.tz - b.z;
    if (target) { dx = target.x - b.x; dz = target.z - b.z; if (best < 10) { dx = -dz; dz = target.x - b.x; } }
    const dl = Math.hypot(dx, dz) || 1;
    b.x += (dx / dl) * BOT_SPEED * dt * (target ? 0.6 : 1); b.z += (dz / dl) * BOT_SPEED * dt * (target ? 0.6 : 1);
    collide(s, b);
    b.cd -= dt;
    if (target) { b.yaw = Math.atan2(target.x - b.x, target.z - b.z); if (b.cd <= 0) { fire(s, b, Math.sin(b.yaw), Math.cos(b.yaw), 0.22); b.cd = BOT_FIRE + Math.random() * 0.5; } }
    else b.yaw = Math.atan2(dx, dz);
  }
  // bullets
  const subs = Math.max(1, Math.ceil((BULLET_SPEED * dt) / 0.4));
  for (let si = 0; si < subs; si++) for (const bl of s.bullets) {
    if (!bl.active) continue;
    const sdt = dt / subs;
    bl.x += bl.vx * sdt; bl.z += bl.vz * sdt; bl.life -= sdt;
    if (bl.life <= 0) { bl.active = false; continue; }
    const w = wallAt(s, bl.x, bl.z);
    if (w) { bl.active = false; w.hp -= bl.owner === 0 ? PLAYER_DMG : BOT_DMG; if (w.hp <= 0) w.alive = false; continue; }
    const ob = s.obstacles.find((o) => Math.hypot(o.x - bl.x, o.z - bl.z) < o.r);
    if (ob) { bl.active = false; if (bl.owner === 0 && ob.kind !== "rock") s.wood = Math.min(300, s.wood + 3); continue; }
    for (const u of all) {
      if (!u.alive || u.id === bl.owner) continue;
      if (Math.hypot(u.x - bl.x, u.z - bl.z) < 0.7) {
        bl.active = false; u.hp -= bl.owner === 0 ? PLAYER_DMG : BOT_DMG;
        if (u.hp <= 0) { const killer = bl.owner === 0 ? "Você" : s.bots[bl.owner - 1]?.name ?? "?"; if (bl.owner === 0) s.kills++; kill(s, u, killer); }
        break;
      }
    }
  }
  // zone
  for (const u of alive(s)) if (Math.hypot(u.x - s.zone.x, u.z - s.zone.z) > s.zone.r) { u.hp -= ZONE_DPS * dt; if (u.hp <= 0) kill(s, u, "A zona"); }
}
