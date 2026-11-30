import { describe, it, expect } from "vitest";
import { createState, step, ZONE_END, ZONE_TIME } from "../game/sim";
const idle = { mx: 0, mz: 0, ax: 0, az: 0, firing: false };
describe("sim", () => {
  it("zone shrinks to its final radius", () => {
    const s = createState(7); s.player.hp = 1e9; s.bots.forEach((b) => (b.alive = false)); s.bots[0]!.alive = true; s.bots[0]!.hp = 1e9;
    for (let i = 0; i < (ZONE_TIME + 5) * 20; i++) step(s, 0.05, idle);
    expect(s.zone.r).toBeCloseTo(ZONE_END);
  });
  it("player wins when last bot dies", () => {
    const s = createState(3); s.bots.forEach((b) => { b.alive = false; }); s.bots[0]!.alive = true; s.bots[0]!.hp = 1;
    s.t = ZONE_TIME; s.player.x = s.zone.x; s.player.z = s.zone.z; s.bots[0]!.x = s.zone.x + 40; s.bots[0]!.z = s.zone.z; s.bots[0]!.tx = s.bots[0]!.x; step(s, 0.5, idle);
    expect(s.status).toBe("won");
  });
});
import { build, WALL_COST } from "../game/sim";
describe("build", () => {
  it("costs wood and blocks bullets", () => {
    const s = createState(5); s.bots.forEach((b) => (b.alive = false)); s.bots[0]!.alive = true;
    s.player.x = 0; s.player.z = 0; s.player.yaw = 0; s.obstacles = [];
    const w0 = s.wood; expect(build(s)).toBe(true); expect(s.wood).toBe(w0 - WALL_COST);
    const b = s.bots[0]!; b.x = 0; b.z = 6; b.tx = 0; b.tz = 6; b.hp = 100;
    for (let i = 0; i < 10; i++) step(s, 0.05, { mx: 0, mz: 0, ax: 0, az: 1, firing: true });
    expect(b.hp).toBe(100);
  });
});
