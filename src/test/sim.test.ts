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
