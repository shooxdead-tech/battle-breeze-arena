import { z } from "zod";
import { createState, type State, type Unit } from "./sim";

export const ROOM_CAPACITY = 4;
export const NET_INTERVAL = 125;
export const roomCode = z.string().regex(/^[A-Z0-9]{6}$/);
const weapon = z.enum(["pickaxe", "rifle", "shotgun", "sniper"]);
const coordinate = z.number().finite().min(-250).max(250);
export const rosterSchema = z.array(z.object({ id: z.string().uuid(), name: z.string().min(1).max(20) })).min(2).max(ROOM_CAPACITY);
export type Roster = z.infer<typeof rosterSchema>;
export const pieceSchema = z.object({ kind: z.enum(["wall", "floor", "ramp"]), x: coordinate, z: coordinate, level: z.number().int().min(0).max(12), dir: z.number().int().min(0).max(3), hp: z.number().min(0).max(220), alive: z.boolean(), map: z.boolean() });
export const packetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), from: z.string().uuid(), seed: z.number().int().min(1).max(100000), players: rosterSchema }),
  z.object({ type: z.literal("state"), from: z.string().uuid(), seq: z.number().int().nonnegative(), x: coordinate, y: z.number().min(0).max(60), z: coordinate, yaw: z.number().finite(), hp: z.number().min(0).max(100), w: weapon }),
  z.object({ type: z.literal("hit"), from: z.string().uuid(), target: z.string().uuid(), damage: z.number().positive().max(100) }),
  z.object({ type: z.literal("world"), from: z.string().uuid(), pieces: z.array(pieceSchema).max(520), chests: z.array(z.object({ x: coordinate, z: coordinate, open: z.literal(true), drops: z.array(z.object({ x: coordinate, y: z.number().min(0).max(60), z: coordinate, w: weapon, taken: z.boolean() })).max(2) })).max(100), taken: z.array(z.string().max(80)).max(200) }),
]);
export type Packet = z.infer<typeof packetSchema>;
export type Match = { seed: number; players: Roster };
export const pieceKey = (p: { kind: string; x: number; z: number; level: number }) => `${p.kind}:${p.x}:${p.z}:${p.level}`;
export const dropKey = (p: { x: number; z: number; w: string }) => `${p.w}:${p.x}:${p.z}`;

export function createOnlineState(match: Match, id: string): State {
  const s = createState("normal", match.seed);
  const units = match.players.map((p, i): Unit => ({ ...s.player, id: i + 1, name: p.name, x: (i % 2) * 5 - 2.5, z: Math.floor(i / 2) * 5 - 2.5, y: 0, hp: 100, alive: true, remote: true }));
  const mine = units[match.players.findIndex((p) => p.id === id)];
  if (!mine) throw new Error("Jogador ausente da sala.");
  s.player = { ...mine, id: 0, remote: false };
  s.bots = units.filter((u) => u !== mine);
  s.obstacles = s.obstacles.filter((o) => Math.hypot(o.x, o.z) > 12);
  s.place = units.length;
  return s;
}

export function movement(yaw: number, forward: number, side: number) {
  return { mx: Math.sin(yaw) * forward - Math.cos(yaw) * side, mz: Math.cos(yaw) * forward + Math.sin(yaw) * side };
}

export function applyHit(s: State, damage: number, name: string) {
  if (s.status !== "playing") return;
  s.player.hp = Math.max(0, s.player.hp - damage);
  if (s.player.hp === 0) {
    s.player.alive = false;
    s.status = "dead";
    s.place = s.bots.filter((b) => b.alive).length + 1;
    s.feed.unshift({ text: `${name} eliminou você`, t: s.t });
  }
}