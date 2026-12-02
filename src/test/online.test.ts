import { describe, expect, it } from "vitest";
import { applyHit, createOnlineState, movement, packetSchema, roomCode, type Match } from "../game/online";
import { step } from "../game/sim";
const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const match: Match = { seed: 42, players: [{ id: a, name: "Um" }, { id: b, name: "Dois" }] };
const idle = { mx: 0, mz: 0, ax: 0, ay: 0, az: 1, firing: false, jump: false };
describe("online rules", () => {
  it("two clients share scenery but have distinct spawns and no AI enemies", () => {
    const first = createOnlineState(match, a); const second = createOnlineState(match, b);
    expect(first.pieces).toEqual(second.pieces);
    expect(first.chests).toEqual(second.chests);
    expect(first.player.x).not.toBe(second.player.x);
    expect(first.bots).toHaveLength(1);
    expect(first.bots[0]?.remote).toBe(true);
    expect(first.inv).toEqual(["pickaxe"]);
  });
  it("remote players never run bot AI or receive local zone damage", () => {
    const s = createOnlineState(match, a); const remote = s.bots[0]; if (!remote) throw new Error("Missing remote");
    remote.x = 120; remote.z = 120; const before = { ...remote };
    step(s, 0.05, idle); expect(remote).toEqual(before);
  });
  it("network damage eliminates the victim with the correct place", () => {
    const s = createOnlineState(match, a); applyHit(s, 100, "Dois");
    expect(s.player.hp).toBe(0); expect(s.status).toBe("dead"); expect(s.place).toBe(2);
    applyHit(s, 10, "Dois"); expect(s.player.hp).toBe(0);
  });
  it("forward and right map to the same camera axes for keyboard and joystick", () => {
    expect(movement(0, 1, 0)).toEqual({ mx: 0, mz: 1 });
    expect(movement(0, 0, 1)).toEqual({ mx: -1, mz: 0 });
    expect(movement(Math.PI / 2, 1, 0).mx).toBeCloseTo(1);
  });
  it("rejects nonfinite or out-of-bounds movement and malformed room codes", () => {
    const packet = { type: "state", from: a, seq: 1, x: 0, y: 0, z: 0, yaw: 0, hp: 100, w: "pickaxe" };
    expect(packetSchema.safeParse(packet).success).toBe(true);
    expect(packetSchema.safeParse({ ...packet, x: Infinity }).success).toBe(false);
    expect(packetSchema.safeParse({ ...packet, x: 999 }).success).toBe(false);
    expect(roomCode.safeParse("AB12CD").success).toBe(true);
    expect(roomCode.safeParse("../room").success).toBe(false);
  });
});