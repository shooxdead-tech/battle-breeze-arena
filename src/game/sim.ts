// Pure game rules: no React, no three.js.
export const WORLD = 120;
export const PLAYER_SPEED = 9;
export const BOT_SPEED = 5.5;
export const GRAVITY = 26;
export const JUMP = 9;
export const BOT_DMG = 6;
export const BOT_FIRE = 0.75;
export const BOT_RANGE = 24;
export const ZONE_DPS = 6;
export const GRID = 4;
export const LEVEL_H = 3.2;
export const BUILD_COST = 10;
export const PIECE_HP = 150;
export const HOUSE_HP = 220;
export const HARVEST_PIECE = 15;
export const HARVEST_TREE = 10;
export const MAX_WOOD = 500;

export type Mode = "normal" | "criativo" | "x1";
export type WeaponId = "pickaxe" | "rifle" | "shotgun" | "sniper";
export type Weapon = { name: string; dmg: number; rate: number; mag: number; spread: number; pellets: number; speed: number; life: number; reload: number };
export const WEAPONS: Record<WeaponId, Weapon> = {
  pickaxe: { name: "Picareta", dmg: 25, rate: 0.45, mag: 0, spread: 0, pellets: 0, speed: 0, life: 0, reload: 0 },
  rifle: { name: "Fuzil", dmg: 15, rate: 0.14, mag: 30, spread: 0.05, pellets: 1, speed: 60, life: 0.8, reload: 1.6 },
  shotgun: { name: "Escopeta", dmg: 11, rate: 0.85, mag: 5, spread: 0.3, pellets: 7, speed: 50, life: 0.3, reload: 2.2 },
  sniper: { name: "Sniper", dmg: 95, rate: 1.3, mag: 4, spread: 0, pellets: 1, speed: 120, life: 1.2, reload: 2.6 },
};
const LOOT: WeaponId[] = ["rifle", "shotgun", "sniper"];

export type PieceKind = "wall" | "floor" | "ramp";
export type Piece = { kind: PieceKind; x: number; z: number; level: number; dir: number; hp: number; alive: boolean; map: boolean };
export type Unit = { id: number; x: number; y: number; z: number; vy: number; hp: number; alive: boolean; yaw: number; cd: number; tx: number; tz: number; name: string; remote?: boolean };
export type Bullet = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; dmg: number; active: boolean };
export type Obstacle = { x: number; z: number; r: number; kind: "rock" | "tree" | "crate" };
export type Pickup = { x: number; z: number; taken: boolean };
export type Chest = { x: number; z: number; open: boolean };
export type Drop = { x: number; y: number; z: number; w: WeaponId; taken: boolean };
export type Feed = { text: string; t: number };

export type State = {
  mode: Mode; t: number; player: Unit; bots: Unit[]; bullets: Bullet[]; obstacles: Obstacle[]; pickups: Pickup[];
  pieces: Piece[]; chests: Chest[]; drops: Drop[];
  zone: { x: number; z: number; r: number; start: number; end: number; time: number; on: boolean };
  kills: number; wood: number; infinite: boolean;
  inv: WeaponId[]; slot: number; mags: Record<WeaponId, number>; reload: number; swing: number;
  status: "playing" | "won" | "dead"; feed: Feed[]; place: number;
  /** Bumped whenever pieces or chests change, so renderers can skip unchanged frames. */
  rev: number;
};

export type Input = { mx: number; mz: number; ax: number; ay: number; az: number; firing: boolean; jump: boolean };

export const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const NAMES = ["Raposa", "Trovão", "Kaique", "Luna", "Brasa", "Neblina", "Tatu", "Faísca", "Jaguar", "Nina", "Corvo", "Zeca"];
function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
export const cellOf = (v: number) => Math.round(v / GRID) * GRID;

export function createState(mode: Mode = "normal", seed = (Date.now() % 100000) + 1): State {
  const r = rng(seed);
  const pieces: Piece[] = Array.from({ length: 520 }, () => ({ kind: "wall", x: 0, z: 0, level: 0, dir: 0, hp: 0, alive: false, map: false }));
  let pi = 0;
  const addPiece = (p: Omit<Piece, "alive">) => { const slot = pieces[pi++]; if (slot) Object.assign(slot, p, { alive: true }); };
  const obstacles: Obstacle[] = [];
  const chests: Chest[] = [];
  const houses: { x: number; z: number }[] = [];

  if (mode === "normal") {
    // Six named-feeling original POIs, each with a compact neighborhood.
    const towns: [number, number][] = [[-72, -70], [0, -78], [72, -65], [-76, 58], [0, 72], [76, 58]];
    for (let ti = 0; ti < towns.length; ti++) {
      const [tx, tz] = towns[ti]!;
      const count = ti === 1 || ti === 4 ? 6 : 4;
      for (let j = 0; j < count; j++) {
        const ox = (j % 3 - 1) * 15 + (r() - 0.5) * 3;
        const oz = (Math.floor(j / 3) - 0.5) * 17 + (r() - 0.5) * 3;
        const x = cellOf(tx + ox), z = cellOf(tz + oz);
        if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < GRID * 2.8)) continue;
        houses.push({ x, z });
        const door = Math.floor(r() * 4);
        for (let d = 0; d < 4; d++) {
          if (d === door) continue;
          const [dx, dz] = DIRS[d]!;
          addPiece({ kind: "wall", x: x + dx * GRID / 2, z: z + dz * GRID / 2, level: 0, dir: d, hp: HOUSE_HP, map: true });
        }
        addPiece({ kind: "floor", x, z, level: 1, dir: 0, hp: HOUSE_HP, map: true });
        chests.push({ x, z, open: false });
      }
    }
    // Small roadside sheds and loot cabins between the main settlements.
    for (let i = 0; i < 18; i++) {
      const x = cellOf((r() * 2 - 1) * WORLD * 0.82);
      const z = cellOf((r() * 2 - 1) * WORLD * 0.82);
      if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < GRID * 3.2)) continue;
      houses.push({ x, z });
      const door = Math.floor(r() * 4);
      for (let d = 0; d < 4; d++) {
        if (d === door) continue;
        const [dx, dz] = DIRS[d]!;
        addPiece({ kind: "wall", x: x + dx * GRID / 2, z: z + dz * GRID / 2, level: 0, dir: d, hp: HOUSE_HP, map: true });
      }
      addPiece({ kind: "floor", x, z, level: 1, dir: 0, hp: HOUSE_HP, map: true });
      chests.push({ x, z, open: false });
    }
  }
  const nObs = mode === "normal" ? 260 : mode === "x1" ? 12 : 0;
  for (let i = 0; i < nObs; i++) {
    const k = r();
    const x = (r() * 2 - 1) * WORLD * (mode === "x1" ? 0.4 : 0.95), z = (r() * 2 - 1) * WORLD * (mode === "x1" ? 0.4 : 0.95);
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < GRID * 2.2)) continue;
    const kind = mode === "x1" ? "rock" : k < 0.5 ? "tree" : k < 0.8 ? "rock" : "crate";
    obstacles.push({ x, z, r: kind === "tree" ? 1.1 : kind === "rock" ? 1.8 : 1.3, kind });
  }
  const clear = (x: number, z: number) => obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 2) && houses.every((h) => Math.hypot(h.x - x, h.z - z) > GRID * 1.2);
  const spot = (range = WORLD * 0.85) => { for (let n = 0; ; n++) { const x = (r() * 2 - 1) * range, z = (r() * 2 - 1) * range; if (clear(x, z) || n > 200) return { x, z }; } };
  if (mode === "normal") for (let i = 0; i < 22; i++) chests.push({ ...spot(), open: false });
  const unit = (id: number, name: string, p = spot()): Unit => ({ id, ...p, y: 0, vy: 0, hp: 100, alive: true, yaw: 0, cd: 0, tx: p.x, tz: p.z, name });

  const player = unit(0, "Você", mode === "normal" ? spot() : { x: 0, z: -12 });
  const nBots = mode === "normal" ? 11 : mode === "x1" ? 1 : 0;
  const bots = Array.from({ length: nBots }, (_, i) => unit(i + 1, NAMES[i] ?? `Bot${i}`, mode === "x1" ? { x: 0, z: 12 } : spot()));
  const pickups = mode === "normal" ? Array.from({ length: 28 }, () => ({ ...spot(), taken: false })) : [];
  const zc = mode === "normal" ? { x: (r() * 2 - 1) * 35, z: (r() * 2 - 1) * 35 } : { x: 0, z: 0 };
  const zone = mode === "normal" ? { ...zc, r: 112, start: 112, end: 8, time: 220, on: true }
    : mode === "x1" ? { ...zc, r: 30, start: 30, end: 30, time: 1, on: true }
    : { ...zc, r: 9999, start: 9999, end: 9999, time: 1, on: false };
  const inv: WeaponId[] = mode === "normal" ? ["pickaxe"] : mode === "x1" ? ["pickaxe", "rifle", "shotgun"] : ["pickaxe", "rifle", "shotgun", "sniper"];
  return {
    mode, t: 0, player, bots, obstacles, pickups, pieces, chests, drops: [], zone,
    bullets: Array.from({ length: 100 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, owner: 0, dmg: 0, active: false })),
    kills: 0, wood: mode === "x1" ? 300 : 0, infinite: mode === "criativo",
    inv, slot: 0, mags: { pickaxe: 0, rifle: 30, shotgun: 5, sniper: 4 }, reload: 0, swing: 0,
    status: "playing", feed: [], place: nBots + 1, rev: 1,
  };
}

const levelOf = (y: number) => Math.floor((y + 0.3) / LEVEL_H);

function inCell(p: Piece, x: number, z: number) { return Math.abs(x - p.x) <= GRID / 2 && Math.abs(z - p.z) <= GRID / 2; }

/** Walkable surface height of a floor or ramp at (x,z), or null. */
export function surfaceOf(p: Piece, x: number, z: number): number | null {
  if (!p.alive || p.kind === "wall" || !inCell(p, x, z)) return null;
  if (p.kind === "floor") return p.level * LEVEL_H;
  const [dx, dz] = DIRS[p.dir]!;
  const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / GRID + 0.5));
  return p.level * LEVEL_H + t * LEVEL_H;
}

export function groundAt(s: State, x: number, z: number, y: number) {
  let g = 0;
  for (const p of s.pieces) { const h = surfaceOf(p, x, z); if (h !== null && h <= y + 0.9 && h > g) g = h; }
  return g;
}

function wallHit(w: Piece, x: number, y: number, z: number, thick: number, height = 0) {
  if (!w.alive || w.kind !== "wall") return false;
  const base = w.level * LEVEL_H;
  if (y > base + LEVEL_H || y + height < base) return false;
  const along = w.dir % 2 === 0;
  const lx = along ? x - w.x : z - w.z, lz = along ? z - w.z : x - w.x;
  return Math.abs(lx) < GRID / 2 + thick * 0.5 && Math.abs(lz) < thick;
}

function collide(s: State, u: Unit) {
  for (const o of s.obstacles) {
    if (u.y > 2.5) continue;
    const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz), min = o.r + 0.5;
    if (d < min && d > 0.0001) { u.x = o.x + (dx / d) * min; u.z = o.z + (dz / d) * min; }
  }
  for (const w of s.pieces) {
    if (!wallHit(w, u.x, u.y + 0.1, u.z, 0.6, 1.6)) continue;
    const along = w.dir % 2 === 0;
    const lz = along ? u.z - w.z : u.x - w.x;
    const nz = lz >= 0 ? 0.6 : -0.6;
    if (along) u.z = w.z + nz; else u.x = w.x + nz;
  }
  u.x = Math.max(-WORLD, Math.min(WORLD, u.x)); u.z = Math.max(-WORLD, Math.min(WORLD, u.z));
}

function vertical(s: State, u: Unit, dt: number, jump: boolean) {
  const g = groundAt(s, u.x, u.z, u.y);
  const onGround = u.y <= g + 0.05;
  if (jump && onGround) u.vy = JUMP;
  u.vy -= GRAVITY * dt;
  u.y += u.vy * dt;
  if (u.y <= g) { u.y = g; u.vy = 0; }
}

function spawnBullet(s: State, owner: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, w: { speed: number; life: number; spread: number }, dmg: number) {
  const b = s.bullets.find((b) => !b.active); if (!b) return;
  const l = Math.hypot(dx, dy, dz) || 1;
  let vx = dx / l, vy = dy / l, vz = dz / l;
  vx += (Math.random() - 0.5) * w.spread; vy += (Math.random() - 0.5) * w.spread * 0.6; vz += (Math.random() - 0.5) * w.spread;
  const m = Math.hypot(vx, vy, vz) || 1;
  Object.assign(b, { active: true, owner, dmg, life: w.life, x: x + (vx / m) * 0.8, y, z: z + (vz / m) * 0.8, vx: (vx / m) * w.speed, vy: (vy / m) * w.speed, vz: (vz / m) * w.speed });
}

export function alive(s: State) { return [s.player, ...s.bots].filter((u) => u.alive); }

function kill(s: State, victim: Unit, killer: string) {
  victim.alive = false; victim.hp = 0;
  s.feed.unshift({ text: `${killer} eliminou ${victim.name}`, t: s.t }); s.feed = s.feed.slice(0, 4);
  if (victim.id === 0) { s.status = "dead"; s.place = alive(s).length + 1; }
  else if (s.bots.length > 0 && !s.bots.some((b) => b.alive) && s.player.alive) { s.status = "won"; s.place = 1; }
}

const snapDir = (yaw: number) => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;

/** Places a build piece ahead of the player. Returns true on success. */
export function build(s: State, kind: PieceKind): boolean {
  const p = s.player;
  if (s.status !== "playing" || (!s.infinite && s.wood < BUILD_COST)) return false;
  const dir = snapDir(p.yaw);
  const [dx, dz] = DIRS[dir]!;
  const cx = cellOf(p.x - dx * 0.6), cz = cellOf(p.z - dz * 0.6);
  const level = levelOf(p.y);
  let x = kind === "wall" ? cx + dx * GRID / 2 : cx + dx * GRID;
  let z = kind === "wall" ? cz + dz * GRID / 2 : cz + dz * GRID;
  let buildLevel = level;

  // Holding the ramp control extends one continuous staircase forward and upward.
  if (kind === "ramp") {
    const chain = s.pieces
      .filter((o) => o.alive && o.kind === "ramp" && o.dir === dir &&
        Math.abs((o.x - x) * -dz + (o.z - z) * dx) < 0.15 &&
        (o.x - x) * dx + (o.z - z) * dz >= -0.1)
      .sort((a, b) => ((b.x - x) * dx + (b.z - z) * dz) - ((a.x - x) * dx + (a.z - z) * dz));
    const last = chain[0];
    if (last) {
      x = last.x + dx * GRID;
      z = last.z + dz * GRID;
      buildLevel = last.level + 1;
    }
    if (buildLevel > 12) return false;
  }

  if (s.pieces.some((o) => o.alive && o.kind === kind && Math.abs(o.x - x) < 0.1 && Math.abs(o.z - z) < 0.1 && o.level === buildLevel)) return false;
  const slot = s.pieces.find((o) => !o.alive);
  if (!slot) return false;
  Object.assign(slot, { kind, x, z, level: buildLevel, dir, hp: PIECE_HP, alive: true, map: false });
  if (!s.infinite) s.wood -= BUILD_COST;
  s.rev++;
  return true;
}

export function nearChest(s: State) {
  const p = s.player;
  return s.chests.find((c) => !c.open && Math.hypot(c.x - p.x, c.z - p.z) < 2.6 && p.y < 2);
}

export function openChest(s: State): boolean {
  const c = nearChest(s); if (!c) return false;
  c.open = true; s.rev++;
  const n = 1 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    s.drops.push({ x: c.x + Math.sin(a) * 1.2, y: 0, z: c.z + Math.cos(a) * 1.2, w: LOOT[Math.floor(Math.random() * LOOT.length)]!, taken: false });
  }
  return true;
}

export function selectSlot(s: State, i: number) { if (i >= 0 && i < s.inv.length && i !== s.slot) { s.slot = i; s.reload = 0; } }

export function startReload(s: State) {
  const w = s.inv[s.slot] ?? "pickaxe";
  if (w !== "pickaxe" && s.reload <= 0 && s.mags[w] < WEAPONS[w].mag) s.reload = WEAPONS[w].reload;
}

function melee(s: State) {
  const p = s.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  s.swing = 0.25;
  const inFront = (x: number, z: number, reach: number, cone: number) => {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    return d < reach && (d < 0.01 || (dx * fx + dz * fz) / d > cone);
  };
  for (const b of s.bots) {
    if (b.alive && Math.abs(b.y - p.y) < 1.5 && inFront(b.x, b.z, 2.4, 0.5)) { b.hp -= WEAPONS.pickaxe.dmg; if (b.hp <= 0) { s.kills++; kill(s, b, "Você"); } return; }
  }
  let best: Piece | null = null, bd = 3.2;
  for (const pc of s.pieces) {
    if (!pc.alive) continue;
    const cy = pc.kind === "floor" ? pc.level * LEVEL_H : pc.level * LEVEL_H + LEVEL_H / 2;
    const d = Math.hypot(pc.x - p.x, cy - (p.y + 1), pc.z - p.z);
    if (d < bd && inFront(pc.x, pc.z, 3.2, 0.2)) { bd = d; best = pc; }
  }
  if (best) {
    best.hp -= 60; s.rev++;
    if (best.map) s.wood = Math.min(MAX_WOOD, s.wood + HARVEST_PIECE);
    if (best.hp <= 0) best.alive = false;
    return;
  }
  for (const o of s.obstacles) if (o.kind !== "rock" && inFront(o.x, o.z, o.r + 1.6, 0.4)) { s.wood = Math.min(MAX_WOOD, s.wood + HARVEST_TREE); return; }
}

export function step(s: State, dt: number, inp: Input) {
  if (s.status !== "playing") return;
  s.t += dt;
  const z = s.zone;
  if (z.on) z.r = z.start + (z.end - z.start) * Math.min(1, s.t / z.time);
  const p = s.player;
  s.swing = Math.max(0, s.swing - dt);

  const ml = Math.hypot(inp.mx, inp.mz);
  if (ml > 0.05) { const f = Math.min(1, ml); p.x += (inp.mx / ml) * f * PLAYER_SPEED * dt; p.z += (inp.mz / ml) * f * PLAYER_SPEED * dt; }
  if (Math.hypot(inp.ax, inp.az) > 0.001) p.yaw = Math.atan2(inp.ax, inp.az);
  collide(s, p);
  vertical(s, p, dt, inp.jump);

  p.cd -= dt;
  const wid = s.inv[s.slot] ?? "pickaxe", w = WEAPONS[wid];
  if (s.reload > 0) { s.reload -= dt; if (s.reload <= 0) s.mags[wid] = w.mag; }
  else if (inp.firing && p.cd <= 0) {
    p.cd = w.rate;
    if (wid === "pickaxe") melee(s);
    else if (s.mags[wid] > 0) {
      for (let i = 0; i < w.pellets; i++) spawnBullet(s, 0, p.x, p.y + 1.1, p.z, inp.ax, inp.ay, inp.az, w, w.dmg);
      s.mags[wid]--;
      if (s.mags[wid] <= 0) s.reload = w.reload;
    } else s.reload = w.reload;
  }
  for (const pk of s.pickups) if (!pk.taken && p.y < 2 && Math.hypot(pk.x - p.x, pk.z - p.z) < 1.4 && p.hp < 100) { pk.taken = true; p.hp = Math.min(100, p.hp + 40); }
  for (const d of s.drops) {
    if (d.taken || Math.hypot(d.x - p.x, d.z - p.z) > 1.4 || Math.abs(d.y - p.y) > 2) continue;
    if (s.inv.includes(d.w)) { d.taken = true; s.mags[d.w] = WEAPONS[d.w].mag; continue; }
    if (s.inv.length < 4) { d.taken = true; s.inv.push(d.w); s.mags[d.w] = WEAPONS[d.w].mag; s.slot = s.inv.length - 1; s.reload = 0; }
  }

  const all = alive(s);
  for (const b of s.bots) {
    if (!b.alive || b.remote) continue;
    let target: Unit | null = null, best = BOT_RANGE;
    for (const o of all) { if (o === b || !o.alive) continue; const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < best) { best = d; target = o; } }
    if (Math.hypot(b.tx - b.x, b.tz - b.z) < 2 || Math.hypot(b.tx - z.x, b.tz - z.z) > Math.min(z.r, 60) * 0.8) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * Math.min(z.r, 60) * 0.7;
      b.tx = z.x + Math.sin(a) * rr; b.tz = z.z + Math.cos(a) * rr;
    }
    let dx = b.tx - b.x, dz = b.tz - b.z;
    if (target) { dx = target.x - b.x; dz = target.z - b.z; if (best < 10) { const t = dx; dx = -dz; dz = t; } }
    const dl = Math.hypot(dx, dz) || 1, sp = BOT_SPEED * dt * (target ? 0.6 : 1);
    b.x += (dx / dl) * sp; b.z += (dz / dl) * sp;
    collide(s, b);
    vertical(s, b, dt, false);
    b.cd -= dt;
    if (target) {
      b.yaw = Math.atan2(target.x - b.x, target.z - b.z);
      if (b.cd <= 0) { spawnBullet(s, b.id, b.x, b.y + 1.1, b.z, target.x - b.x, target.y - b.y, target.z - b.z, { speed: 55, life: 0.7, spread: 0.2 }, BOT_DMG); b.cd = BOT_FIRE + Math.random() * 0.5; }
    } else b.yaw = Math.atan2(dx, dz);
  }

  let maxSpeed = 0; for (const bl of s.bullets) if (bl.active) maxSpeed = Math.max(maxSpeed, Math.hypot(bl.vx, bl.vy, bl.vz));
  const subs = Math.max(1, Math.ceil((maxSpeed * dt) / 0.4)), sdt = dt / subs;
  for (let si = 0; si < subs; si++) for (const bl of s.bullets) {
    if (!bl.active) continue;
    bl.x += bl.vx * sdt; bl.y += bl.vy * sdt; bl.z += bl.vz * sdt; bl.life -= sdt;
    if (bl.life <= 0 || bl.y < 0) { bl.active = false; continue; }
    const pc = s.pieces.find((q) => q.alive && (q.kind === "wall" ? wallHit(q, bl.x, bl.y, bl.z, 0.3) : (() => { const h = surfaceOf(q, bl.x, bl.z); return h !== null && Math.abs(h - bl.y) < 0.3; })()));
    if (pc) { bl.active = false; pc.hp -= bl.dmg; s.rev++; if (pc.hp <= 0) pc.alive = false; continue; }
    if (bl.y < 3 && s.obstacles.some((o) => Math.hypot(o.x - bl.x, o.z - bl.z) < o.r)) { bl.active = false; continue; }
    for (const u of all) {
      if (!u.alive || u.id === bl.owner) continue;
      if (Math.hypot(u.x - bl.x, u.z - bl.z) < 0.6 && Math.abs(bl.y - (u.y + 0.9)) < 1) {
        bl.active = false; u.hp -= bl.dmg;
        if (u.hp <= 0) { const killer = bl.owner === 0 ? "Você" : s.bots[bl.owner - 1]?.name ?? "?"; if (bl.owner === 0) s.kills++; kill(s, u, killer); }
        break;
      }
    }
  }
  if (z.on) for (const u of alive(s)) if (!u.remote && Math.hypot(u.x - z.x, u.z - z.z) > z.r) { u.hp -= ZONE_DPS * dt; if (u.hp <= 0) kill(s, u, "A zona"); }
}
