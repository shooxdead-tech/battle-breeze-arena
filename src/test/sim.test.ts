import { describe, it, expect } from "vitest";
import { createState, step, build, openChest, BUILD_COST, LEVEL_H, type Input } from "../game/sim";
const idle: Input = { mx: 0, mz: 0, ax: 0, ay: 0, az: 1, firing: false, jump: false };
const run = (s: ReturnType<typeof createState>, secs: number, inp: Input = idle) => { for (let i = 0; i < secs * 20; i++) step(s, 0.05, inp); };

describe("modes", () => {
  it("normal starts with only the pickaxe and no wood", () => {
    const s = createState("normal", 3); expect(s.inv).toEqual(["pickaxe"]); expect(s.wood).toBe(0); expect(s.bots.length).toBe(11);
  });
  it("criativo has infinite building and no bots", () => {
    const s = createState("criativo", 3); expect(s.bots.length).toBe(0);
    for (let i = 0; i < 30; i++) { s.player.yaw = (i % 4) * Math.PI / 2; build(s, "wall"); }
    expect(s.wood).toBe(0); expect(s.pieces.filter((p) => p.alive).length).toBe(4);
  });
  it("x1 has exactly one bot", () => { expect(createState("x1", 3).bots.length).toBe(1); });
  it("player wins when last bot dies", () => {
    const s = createState("x1", 3); s.bots[0]!.hp = 1; s.zone.r = 5; s.bots[0]!.x = 25; s.bots[0]!.z = 0; s.bots[0]!.tx = 25; s.bots[0]!.tz = 0;
    s.player.x = 0; s.player.z = 0; s.zone.on = true; s.zone.start = 5; s.zone.end = 5;
    run(s, 0.5); expect(s.status).toBe("won");
  });
});

describe("building", () => {
  it("costs wood and the wall blocks bullets", () => {
    const s = createState("x1", 5); s.obstacles = [];
    s.player.x = 0; s.player.z = 0; s.player.yaw = 0; s.wood = 50;
    expect(build(s, "wall")).toBe(true); expect(s.wood).toBe(50 - BUILD_COST);
    const b = s.bots[0]!; b.x = 0; b.z = 6; b.tx = 0; b.tz = 6; b.hp = 100;
    s.slot = 1; run(s, 0.5, { ...idle, firing: true });
    expect(b.hp).toBe(100);
  });
  it("cannot build without wood outside criativo", () => {
    const s = createState("normal", 5); expect(build(s, "floor")).toBe(false);
  });
  it("walking up a ramp raises the player one level", () => {
    const s = createState("criativo", 5); s.player.x = 0; s.player.z = 0; s.player.yaw = 0;
    build(s, "ramp");
    run(s, 0.8, { ...idle, mz: 1 });
    expect(s.player.y).toBeGreaterThan(LEVEL_H * 0.8);
  });
});

describe("loot", () => {
  it("pickaxe on a house gives wood", () => {
    const s = createState("normal", 9); const wall = s.pieces.find((p) => p.alive && p.kind === "wall" && p.map)!;
    s.obstacles = []; s.bots.forEach((b) => (b.alive = false)); s.bots[0]!.alive = true; s.bots[0]!.x = 999;
    const along = wall.dir % 2 === 0;
    s.player.x = along ? wall.x : wall.x + (wall.dir === 1 ? 1.2 : -1.2); s.player.z = along ? wall.z + (wall.dir === 0 ? 1.2 : -1.2) : wall.z;
    run(s, 0.1, { ...idle, ax: wall.x - s.player.x, az: wall.z - s.player.z, firing: true });
    expect(s.wood).toBeGreaterThan(0);
  });
  it("opening a chest drops a weapon that the player picks up", () => {
    const s = createState("normal", 9); const c = s.chests[0]!;
    s.player.x = c.x + 1; s.player.z = c.z;
    expect(openChest(s)).toBe(true);
    const d = s.drops[0]!; s.player.x = d.x; s.player.z = d.z; s.obstacles = []; s.pieces.forEach((p) => (p.alive = false));
    s.player.x = d.x; s.player.z = d.z; step(s, 0.01, { ...idle, ax: 0, az: 0 });
    expect(s.inv.length).toBeGreaterThan(1);
  });
});
