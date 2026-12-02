import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useAccount } from "./Account";
import { Button } from "@/components/ui/button";
import { OnlinePanel } from "./OnlinePanel";
import { createOnlineState, movement, type Match } from "./online";
import { useOnlineRoom, type OnlineRoom } from "./useOnlineRoom";
import {
  createState, step, alive, build, nearChest, openChest, selectSlot, startReload,
  GRID, LEVEL_H, BUILD_COST, WEAPONS, DIRS, type State, type Input, type Mode, type WeaponId, type PieceKind,
} from "./sim";

// Feel constants
const CAM_DIST = 5.4;
const CAM_HEIGHT = 2.4;
const SHOULDER = 0.55;
const MOUSE_SENS = 0.0025;
const TOUCH_SENS = 0.0045;
const AIM_ASSIST = 0.12;

const WEAPON_ICON: Record<WeaponId, string> = { pickaxe: "⛏️", rifle: "🔫", shotgun: "💥", sniper: "🎯" };
const WEAPON_COLOR: Record<WeaponId, string> = { pickaxe: "#9aa0a6", rifle: "#3b82f6", shotgun: "#a855f7", sniper: "#f59e0b" };
const MODES: { id: Mode; name: string; desc: string }[] = [
  { id: "normal", name: "Normal", desc: "12 jogadores · zona · baús" },
  { id: "criativo", name: "Modo Plano", desc: "Mapa liso · construção infinita" },
  { id: "x1", name: "1x1 contra Bot", desc: "Arena · você vs 1 bot" },
];

const input: Input & { keys: Set<string>; joy: { x: number; y: number }; yaw: number; pitch: number; touchFire: boolean; mouseFire: boolean; touch: boolean; jumpBtn: boolean } = {
  mx: 0, mz: 0, ax: 0, ay: 0, az: 1, firing: false, jump: false, keys: new Set(), joy: { x: 0, y: 0 }, yaw: 0, pitch: 0.15, touchFire: false, mouseFire: false, touch: false, jumpBtn: false,
};

function resetInput() {
  input.keys.clear(); input.joy.x = 0; input.joy.y = 0;
  input.touchFire = false; input.mouseFire = false; input.jumpBtn = false; input.firing = false;
}

function grassTexture(flat: boolean, pixelated = false) {
  const c = document.createElement("canvas");
  c.width = c.height = pixelated ? 1 : 128;
  const g = c.getContext("2d");
  if (!g) return new THREE.CanvasTexture(c);
  if (pixelated) {
    g.fillStyle = flat ? "#7fb5e6" : "#6f9a3c";
    g.fillRect(0, 0, 1, 1);
  } else if (flat) {
    g.fillStyle = "#7fb5e6"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "#5d97cf"; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  } else {
    g.fillStyle = "#6f9a3c"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `hsl(${80 + Math.random() * 25},${40 + Math.random() * 20}%,${28 + Math.random() * 18}%)`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(flat ? 37.5 : 40, flat ? 37.5 : 40); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();
function useInstances(count: number, fill: (i: number, o: THREE.Object3D) => void, deps: unknown[]) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    for (let i = 0; i < count; i++) { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); fill(i, dummy); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }
    m.instanceMatrix.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

function WeaponModel({ w }: { w: WeaponId }) {
  if (w === "pickaxe") return (
    <group position={[0.35, 1.05, 0.3]} rotation={[0.6, 0, 0]}>
      <mesh><boxGeometry args={[0.07, 0.07, 0.9]} /><meshLambertMaterial color="#7a4f2a" /></mesh>
      <mesh position={[0, 0, 0.45]}><boxGeometry args={[0.6, 0.1, 0.1]} /><meshLambertMaterial color="#9aa0a6" /></mesh>
    </group>
  );
  const len = w === "sniper" ? 1.2 : w === "shotgun" ? 0.75 : 0.9;
  return <mesh position={[0.3, 1.1, 0.4]}><boxGeometry args={[0.1, 0.15, len]} /><meshLambertMaterial color={WEAPON_COLOR[w]} /></mesh>;
}

function Soldier({ color, weapon, refCb }: { color: string; weapon: WeaponId; refCb?: (g: THREE.Group | null) => void }) {
  return (
    <group ref={refCb ?? null}>
      <mesh position={[-0.15, 0.4, 0]}><boxGeometry args={[0.22, 0.8, 0.26]} /><meshLambertMaterial color="#2d3748" /></mesh>
      <mesh position={[0.15, 0.4, 0]}><boxGeometry args={[0.22, 0.8, 0.26]} /><meshLambertMaterial color="#2d3748" /></mesh>
      <mesh position={[0, 1.15, 0]}><boxGeometry args={[0.62, 0.75, 0.36]} /><meshLambertMaterial color={color} /></mesh>
      <mesh position={[0, 1.15, -0.25]}><boxGeometry args={[0.45, 0.5, 0.18]} /><meshLambertMaterial color="#5b4636" /></mesh>
      <mesh position={[0, 1.75, 0]}><sphereGeometry args={[0.25, 10, 8]} /><meshLambertMaterial color="#e0b28a" /></mesh>
      <mesh position={[0, 1.88, -0.02]}><sphereGeometry args={[0.27, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshLambertMaterial color="#1f2937" /></mesh>
      <WeaponModel w={weapon} />
    </group>
  );
}

function Lobby({ yaw, skinColor }: { yaw: React.MutableRefObject<number>; skinColor: string }) {
  const g = useRef<THREE.Group>(null);
  const { camera } = useThree();
  useEffect(() => { camera.position.set(0, 1.6, 4.6); camera.lookAt(0, 1.1, 0); }, [camera]);
  useFrame(({ clock }) => {
    if (!g.current) return;
    g.current.rotation.y += (yaw.current - g.current.rotation.y) * 0.2;
    document.getElementById("game-wrap")?.setAttribute("data-scene-ready", "1");
    g.current.position.y = Math.sin(clock.elapsedTime * 2) * 0.03;
  });
  return (
    <>
      <color attach="background" args={["#1d4ed8"]} />
      <hemisphereLight args={["#dbeafe", "#1e3a8a", 1.4]} />
      <directionalLight position={[3, 5, 4]} intensity={1.6} />
      <mesh position={[0, -0.1, 0]}><cylinderGeometry args={[1.3, 1.4, 0.2, 32]} /><meshLambertMaterial color="#60a5fa" emissive="#1e40af" emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, -0.21, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[1.5, 1.7, 48]} /><meshBasicMaterial color="#93c5fd" /></mesh>
      <group ref={g}><Soldier color={skinColor} weapon="pickaxe" /></group>
    </>
  );
}

function SupplyPlane() {
  const plane = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!plane.current) return;
    const t = clock.elapsedTime * 0.075;
    plane.current.position.set(Math.sin(t) * 105, 34, Math.cos(t) * 105);
    plane.current.rotation.y = Math.atan2(Math.cos(t), -Math.sin(t));
  });
  return (
    <group ref={plane}>
      <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.65, 0.8, 7, 8]} /><meshLambertMaterial color="#e5e7eb" /></mesh>
      <mesh position={[0, 0, 0]}><boxGeometry args={[1.1, 0.16, 17]} /><meshLambertMaterial color="#cbd5e1" /></mesh>
      <mesh position={[0, 0.15, -5.7]}><boxGeometry args={[0.65, 0.12, 4]} /><meshLambertMaterial color="#94a3b8" /></mesh>
      <mesh position={[0, 0.7, -3.1]}><boxGeometry args={[0.55, 1.4, 0.7]} /><meshLambertMaterial color="#64748b" /></mesh>
      <mesh position={[0, 0.2, 7.5]}><boxGeometry args={[0.6, 0.12, 2.5]} /><meshLambertMaterial color="#94a3b8" /></mesh>
      <mesh position={[0, 0.75, 0]}><boxGeometry args={[0.42, 0.45, 1.5]} /><meshBasicMaterial color="#7dd3fc" /></mesh>
    </group>
  );
}

const World = memo(function World({ s, onHud, cur, performanceMode, skinColor, net, paused }: { s: State; onHud: () => void; cur: WeaponId; performanceMode: boolean; skinColor: string; net: React.MutableRefObject<OnlineRoom | null>; paused: boolean }) {
  const { camera } = useThree();
  const player = useRef<THREE.Group | null>(null);
  const bots = useRef<(THREE.Group | null)[]>([]);
  const zone = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => grassTexture(s.mode !== "normal", performanceMode), [s.mode, performanceMode]);
  useEffect(() => () => tex.dispose(), [tex]);
  const hudT = useRef(0);
  const ready = useRef(false);
  const camTarget = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  const trees = s.obstacles.filter((o) => o.kind === "tree");
  const rocks = s.obstacles.filter((o) => o.kind === "rock");
  const crates = s.obstacles.filter((o) => o.kind === "crate");
  const trunk = useInstances(trees.length, (i, o) => { const t = trees[i]!; o.position.set(t.x, 1, t.z); }, [s]);
  const leaf = useInstances(trees.length, (i, o) => { const t = trees[i]!; o.position.set(t.x, 3, t.z); o.scale.setScalar(t.r * 1.4); }, [s]);
  const rock = useInstances(rocks.length, (i, o) => { const t = rocks[i]!; o.position.set(t.x, 0.6, t.z); o.scale.setScalar(t.r); o.rotation.y = i; }, [s]);
  const crate = useInstances(crates.length, (i, o) => { const t = crates[i]!; o.position.set(t.x, 0.9, t.z); }, [s]);
  const bullets = useRef<THREE.InstancedMesh>(null);
  const walls = useRef<THREE.InstancedMesh>(null);
  const floors = useRef<THREE.InstancedMesh>(null);
  const ramps = useRef<THREE.InstancedMesh>(null);
  const picks = useRef<THREE.InstancedMesh>(null);
  const chests = useRef<THREE.InstancedMesh>(null);
  const drops = useRef<THREE.InstancedMesh>(null);
  const weaponGroup = useRef<THREE.Group>(null);
  const lastRev = useRef(-1);
  const RAMP_LEN = Math.hypot(GRID, LEVEL_H);

  useFrame((_, d) => {
    const dt = Math.min(d, 0.05);
    const k = input.keys;
    const fwd = (k.has("w") ? 1 : 0) - (k.has("s") ? 1 : 0) - input.joy.y;
    const side = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0) + input.joy.x;
    const y = input.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -fz, rz = fx;
    Object.assign(input, movement(y, fwd, side));
    const p = s.player;
    const cp = Math.cos(input.pitch);
    look.set(p.x + fx * 8 + rx * SHOULDER, p.y + 1.45 - Math.sin(input.pitch) * 3, p.z + fz * 8 + rz * SHOULDER);
    let ax = look.x - p.x, ay = look.y - (p.y + 1.1), az = look.z - p.z;
    if (input.touch) {
      let best = AIM_ASSIST;
      for (const b of s.bots) {
        if (!b.alive) continue;
        const dx = b.x - p.x, dz = b.z - p.z; if (Math.hypot(dx, dz) > 30) continue;
        let da = Math.atan2(dx, dz) - y; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < best) { best = Math.abs(da); ax = dx; ay = b.y - p.y - 0.2; az = dz; }
      }
    }
    input.ax = ax; input.ay = ay; input.az = az;
    input.firing = input.touchFire || input.mouseFire;
    input.jump = k.has(" ") || input.jumpBtn;
    if (net.current) net.current.beforeStep(s);
    if (!paused || net.current) step(s, dt, paused ? { ...input, mx: 0, mz: 0, firing: false, jump: false } : input);
    if (net.current) net.current.afterStep(s);

    if (player.current) { player.current.position.set(p.x, p.y, p.z); player.current.rotation.y = y; player.current.visible = p.alive; }
    if (weaponGroup.current) weaponGroup.current.rotation.x = s.swing > 0 ? Math.sin((s.swing / 0.25) * Math.PI) * 1.2 : 0;
    s.bots.forEach((b, i) => { const g = bots.current[i]; if (g) { if (b.remote && g.position.distanceToSquared(new THREE.Vector3(b.x, b.y, b.z)) < 100) g.position.lerp(new THREE.Vector3(b.x, b.y, b.z), 1 - Math.exp(-12 * dt)); else g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw; g.visible = b.alive && Math.abs(b.x - p.x) + Math.abs(b.z - p.z) < 90; } });
    const bm = bullets.current;
    if (bm) { s.bullets.forEach((b, i) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0); dummy.scale.setScalar(b.active ? 1 : 0); dummy.updateMatrix(); bm.setMatrixAt(i, dummy.matrix); }); bm.instanceMatrix.needsUpdate = true; }
    const meshes: [THREE.InstancedMesh | null, PieceKind][] = [[walls.current, "wall"], [floors.current, "floor"], [ramps.current, "ramp"]];
    const piecesChanged = lastRev.current !== s.rev; lastRev.current = s.rev;
    if (piecesChanged) for (const [m, kind] of meshes) {
      if (!m) continue;
      s.pieces.forEach((pc, i) => {
        const show = pc.alive && pc.kind === kind;
        const base = pc.level * LEVEL_H;
        if (kind === "wall") { dummy.position.set(pc.x, base + LEVEL_H / 2, pc.z); dummy.rotation.set(0, pc.dir % 2 === 0 ? 0 : Math.PI / 2, 0); }
        else if (kind === "floor") { dummy.position.set(pc.x, base - 0.05, pc.z); dummy.rotation.set(0, 0, 0); }
        else {
          dummy.position.set(pc.x, base + LEVEL_H / 2, pc.z);
          // Align the ramp's long axis with the exact uphill vector used by surfaceOf().
          const [rdx, rdz] = DIRS[pc.dir]!;
          dummy.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(rdx * GRID, LEVEL_H, rdz * GRID).normalize(),
          );
        }
        dummy.scale.setScalar(show ? 1 : 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
        if (show) { const hpk = Math.max(0.35, pc.hp / 220); m.setColorAt(i, tmpColor.set(pc.map ? "#b98b5a" : "#5ba8e8").multiplyScalar(0.6 + hpk * 0.4)); }
      });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    const pm = picks.current;
    if (pm) { s.pickups.forEach((pk, i) => { dummy.position.set(pk.x, 0.5, pk.z); dummy.rotation.set(0, s.t * 2, 0); dummy.scale.setScalar(pk.taken ? 0 : 1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix); }); pm.instanceMatrix.needsUpdate = true; }
    const cm = chests.current;
    if (cm && piecesChanged) { s.chests.forEach((c, i) => { dummy.position.set(c.x, 0.4, c.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, c.open ? 0.5 : 1, 1); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); cm.setColorAt(i, tmpColor.set(c.open ? "#6b5a2e" : "#f5c542")); }); cm.instanceMatrix.needsUpdate = true; if (cm.instanceColor) cm.instanceColor.needsUpdate = true; }
    const dm = drops.current;
    if (dm) { for (let i = 0; i < 40; i++) { const dr = s.drops[i]; const show = !!dr && !dr.taken; dummy.position.set(dr?.x ?? 0, (dr?.y ?? 0) + 0.6 + Math.sin(s.t * 3 + i) * 0.1, dr?.z ?? 0); dummy.rotation.set(0, s.t * 2, 0); dummy.scale.setScalar(show ? 1 : 0); dummy.updateMatrix(); dm.setMatrixAt(i, dummy.matrix); if (dr) dm.setColorAt(i, tmpColor.set(WEAPON_COLOR[dr.w])); } dm.instanceMatrix.needsUpdate = true; if (dm.instanceColor) dm.instanceColor.needsUpdate = true; }
    if (zone.current) { zone.current.visible = s.zone.on; zone.current.position.set(s.zone.x, 0, s.zone.z); zone.current.scale.set(s.zone.r, 1, s.zone.r); }

    camTarget.set(p.x - fx * CAM_DIST * cp + rx * SHOULDER, p.y + CAM_HEIGHT + Math.sin(input.pitch) * CAM_DIST, p.z - fz * CAM_DIST * cp + rz * SHOULDER);
    camera.position.lerp(camTarget, 1 - Math.exp(-18 * dt));
    camera.lookAt(look);

    hudT.current += dt; if (hudT.current > 0.2) { hudT.current = 0; onHud(); }
    if (!ready.current) { ready.current = true; document.getElementById("game-wrap")?.setAttribute("data-scene-ready", "1"); }
  });

  const n = s.pieces.length;
  return (
    <>
      <color attach="background" args={["#a9d8ef"]} />
      <fog attach="fog" args={["#a9d8ef", 45, s.mode === "normal" ? 210 : 70]} />
      <hemisphereLight args={["#fff4dc", "#4a6b2a", 1.1]} />
      <directionalLight position={[30, 50, 20]} intensity={1.8} color="#ffe6b8" />
      <mesh rotation-x={-Math.PI / 2}><planeGeometry args={s.mode === "normal" ? [260, 260] : [150, 150]} /><meshLambertMaterial map={tex} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}><planeGeometry args={[600, 600]} /><meshLambertMaterial color={s.mode === "normal" ? "#e7d29a" : "#5d97cf"} /></mesh>
      {s.mode === "normal" && <SupplyPlane />}
      {trees.length > 0 && <instancedMesh ref={trunk} args={[undefined, undefined, trees.length]}><cylinderGeometry args={[0.2, 0.3, 2, 5]} /><meshLambertMaterial color="#6b4423" /></instancedMesh>}
      {trees.length > 0 && <instancedMesh ref={leaf} args={[undefined, undefined, trees.length]}><coneGeometry args={[1, 3.2, 6]} /><meshLambertMaterial color="#2f6b2a" flatShading /></instancedMesh>}
      {rocks.length > 0 && <instancedMesh ref={rock} args={[undefined, undefined, rocks.length]}><dodecahedronGeometry args={[1, 0]} /><meshLambertMaterial color="#8a8a82" flatShading /></instancedMesh>}
      {crates.length > 0 && <instancedMesh ref={crate} args={[undefined, undefined, crates.length]}><boxGeometry args={[1.8, 1.8, 1.8]} /><meshLambertMaterial color="#a8743d" /></instancedMesh>}
      {s.pickups.length > 0 && <instancedMesh ref={picks} args={[undefined, undefined, s.pickups.length]}><boxGeometry args={[0.6, 0.6, 0.6]} /><meshLambertMaterial color="#fff" emissive="#e33" emissiveIntensity={0.4} /></instancedMesh>}
      {s.chests.length > 0 && <instancedMesh ref={chests} args={[undefined, undefined, s.chests.length]}><boxGeometry args={[1.1, 0.8, 0.7]} /><meshLambertMaterial color="#fff" emissive="#4a3500" /></instancedMesh>}
      <instancedMesh ref={drops} args={[undefined, undefined, 40]} frustumCulled={false}><boxGeometry args={[0.25, 0.25, 0.9]} /><meshLambertMaterial color="#fff" emissive="#333" /></instancedMesh>
      <instancedMesh ref={walls} args={[undefined, undefined, n]} frustumCulled={false}><boxGeometry args={[GRID, LEVEL_H, 0.25]} /><meshLambertMaterial color="#fff" /></instancedMesh>
      <instancedMesh ref={floors} args={[undefined, undefined, n]} frustumCulled={false}><boxGeometry args={[GRID, 0.2, GRID]} /><meshLambertMaterial color="#fff" /></instancedMesh>
      <instancedMesh ref={ramps} args={[undefined, undefined, n]} frustumCulled={false}><boxGeometry args={[GRID, 0.2, RAMP_LEN]} /><meshLambertMaterial color="#fff" /></instancedMesh>
      <instancedMesh ref={bullets} args={[undefined, undefined, s.bullets.length]} frustumCulled={false}><boxGeometry args={[0.06, 0.06, 0.8]} /><meshBasicMaterial color="#ffd54a" /></instancedMesh>
      <group ref={(g) => { player.current = g; }}>
        <group ref={weaponGroup} position={[0, 0, 0]}><Soldier color={skinColor} weapon={cur} /></group>
      </group>
      {s.bots.map((b, i) => <Soldier key={b.id} weapon="rifle" color={["#3b7bbf", "#7d3fa8", "#c23b3b", "#2f8f7a"][i % 4]!} refCb={(g) => { bots.current[i] = g; }} />)}
      <mesh ref={zone}><cylinderGeometry args={[1, 1, 40, 40, 1, true]} /><meshBasicMaterial color="#3fa9ff" transparent opacity={0.25} side={THREE.DoubleSide} depthWrite={false} fog={false} /></mesh>
    </>
  );
});

function FpsMonitor({ onUpdate }: { onUpdate: (fps: number) => void }) {
  const frames = useRef(0);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    frames.current++;
    elapsed.current += delta;
    if (elapsed.current >= 0.5) {
      onUpdate(Math.round(frames.current / elapsed.current));
      frames.current = 0;
      elapsed.current = 0;
    }
  });
  return null;
}

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const move = (e: React.PointerEvent) => {
    const o = origin.current; if (!o || o.id !== e.pointerId) return;
    let dx = e.clientX - o.x, dy = e.clientY - o.y; const l = Math.hypot(dx, dy), m = 45;
    if (l > m) { dx = (dx / l) * m; dy = (dy / l) * m; }
    setKnob({ x: dx, y: dy }); input.joy.x = dx / m; input.joy.y = dy / m;
  };
  const end = () => { origin.current = null; setKnob({ x: 0, y: 0 }); input.joy.x = 0; input.joy.y = 0; };
  return (
    <div className="relative h-28 w-28 touch-none rounded-full border-2 border-white/40 bg-black/20"
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); input.touch = true; const r = e.currentTarget.getBoundingClientRect(); origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/70" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

function Btn({ label, className, onDown, onUp, children }: { label: string; className: string; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} className={`touch-none rounded-full border-2 border-white/60 text-white active:scale-95 ${className}`}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); if (e.pointerType !== "mouse") input.touch = true; onDown(); }}
      onPointerUp={(e) => { e.stopPropagation(); if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); onUp?.(); }}
      onPointerCancel={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); onUp?.(); }}>{children}</button>
  );
}

type Ctrl = "joy" | "fire" | "jump" | "reload" | "wall" | "floor" | "ramp" | "slots";
type Layout = Record<Ctrl, { x: number; y: number; s: number }>;
const CTRL_NAMES: Record<Ctrl, string> = { joy: "Joystick", fire: "Atirar", jump: "Pular", reload: "Recarregar", wall: "Parede", floor: "Piso", ramp: "Escada", slots: "Armas" };
const DEFAULT_LAYOUT: Layout = {
  joy: { x: 12, y: 74, s: 1 }, fire: { x: 91, y: 78, s: 1 }, jump: { x: 80, y: 58, s: 1 }, reload: { x: 78, y: 86, s: 1 },
  wall: { x: 95, y: 22, s: 1 }, floor: { x: 95, y: 38, s: 1 }, ramp: { x: 95, y: 54, s: 1 }, slots: { x: 50, y: 74, s: 1 },
};
const activeAccount = () => localStorage.getItem("bba-active-user") || "guest";
const layoutKey = () => "ilha-brasa-layout-" + activeAccount();
const settingsKey = () => "ilha-brasa-settings-" + activeAccount();
function loadLayout(): Layout {
  try { const raw = localStorage.getItem(layoutKey()); if (raw) return { ...DEFAULT_LAYOUT, ...(JSON.parse(raw) as Partial<Layout>) }; } catch { /* ignore */ }
  return DEFAULT_LAYOUT;
}
function saveLayout(l: Layout) { try { localStorage.setItem(layoutKey(), JSON.stringify(l)); } catch { /* ignore */ } }

function Movable({ id, layout, editing, selected, onSelect, onMove, children }: { id: Ctrl; layout: Layout; editing?: boolean; selected?: boolean; onSelect?: (id: Ctrl) => void; onMove?: (id: Ctrl, x: number, y: number) => void; children: React.ReactNode }) {
  const l = layout[id];
  const pos = (e: React.PointerEvent) => { const root = document.getElementById("game-wrap"); const r = root?.getBoundingClientRect(); if (!r) return; onMove?.(id, Math.max(3, Math.min(97, ((e.clientX - r.left) / r.width) * 100)), Math.max(5, Math.min(95, ((e.clientY - r.top) / r.height) * 100))); };
  return (
    <div className="absolute" style={{ left: `${l.x}%`, top: `${l.y}%`, transform: `translate(-50%, -50%) scale(${l.s})` }}
      {...(editing ? {
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); onSelect?.(id); },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pos(e); },
      } : {})}>
      <div className={editing ? "pointer-events-none" : ""}>{children}</div>
      {editing && <div className={`pointer-events-none absolute -inset-1.5 rounded-xl border-2 ${selected ? "border-yellow-300" : "border-dashed border-white/50"}`} />}
    </div>
  );
}

function ControlSet({ layout, s, canBuild, doBuild, refresh, edit }: { layout: Layout; s: State | null; canBuild: boolean; doBuild: (k: PieceKind) => void; refresh: () => void; edit?: { selected: Ctrl | null; onSelect: (c: Ctrl) => void; onMove: (c: Ctrl, x: number, y: number) => void } }) {
  const rampTimer = useRef<number | null>(null);
  const stopRamp = () => { if (rampTimer.current !== null) { window.clearInterval(rampTimer.current); rampTimer.current = null; } };
  useEffect(() => () => stopRamp(), []);
  const m = (id: Ctrl, child: React.ReactNode) => (
    <Movable key={id} id={id} layout={layout} editing={!!edit} selected={edit?.selected === id} {...(edit ? { onSelect: edit.onSelect, onMove: edit.onMove } : {})}>{child}</Movable>
  );
  const cur = s?.inv[s.slot] ?? "pickaxe";
  return (
    <>
      {m("joy", <Joystick />)}
      {m("fire", <Btn label="Atirar" className="h-20 w-20 bg-orange-500/80 text-2xl" onDown={() => { input.touchFire = true; }} onUp={() => { input.touchFire = false; }}>{WEAPON_ICON[cur]}</Btn>)}
      {m("jump", <Btn label="Pular" className="h-14 w-14 bg-black/50 text-xl" onDown={() => { input.jumpBtn = true; }} onUp={() => { input.jumpBtn = false; }}>⤒</Btn>)}
      {m("reload", <Btn label="Recarregar" className="h-12 w-12 bg-black/50 text-sm" onDown={() => { if (s) startReload(s); }}>R</Btn>)}
      {([["wall", "🧱", "Parede"], ["floor", "⬛", "Piso"], ["ramp", "📐", "Escada"]] as const).map(([k, icon, name]) => m(k,
        <Btn label={name} className={`flex h-12 w-12 flex-col items-center justify-center text-lg leading-none ${canBuild ? "bg-sky-600/80" : "bg-neutral-600/70"}`}
          onDown={() => {
            if (k === "ramp") {
              stopRamp();
              doBuild("ramp");
              rampTimer.current = window.setInterval(() => doBuild("ramp"), 240);
            } else doBuild(k);
          }}
          {...(k === "ramp" ? { onUp: stopRamp } : {})}>
          {icon}<span className="text-[8px] font-bold">{name}</span>
        </Btn>))}
      {m("slots", <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => { const w = s?.inv[i] ?? (s ? undefined : (["pickaxe", "rifle", "shotgun", "sniper"] as const)[i]); return (
          <button key={i} aria-label={w ? WEAPONS[w].name : "Vazio"} onPointerDown={(e) => { e.stopPropagation(); if (s) { selectSlot(s, i); refresh(); } }}
            className={`h-11 w-11 rounded-md border-2 text-lg ${i === (s?.slot ?? 0) ? "border-yellow-300 bg-black/60" : "border-white/30 bg-black/35"}`}>{w ? WEAPON_ICON[w] : ""}</button>
        ); })}
      </div>)}
    </>
  );
}

function Controls(props: { layout: Layout; s: State; canBuild: boolean; doBuild: (k: PieceKind) => void; refresh: () => void }) {
  return <ControlSet {...props} />;
}

function LayoutEditor({ initial, onClose }: { initial: Layout; onClose: (l: Layout | null) => void }) {
  const [l, setL] = useState<Layout>(initial);
  const [sel, setSel] = useState<Ctrl | null>(null);
  const size = (d: number) => { if (sel) setL((o) => ({ ...o, [sel]: { ...o[sel], s: Math.max(0.6, Math.min(1.8, +(o[sel].s + d).toFixed(2))) } })); };
  return (
    <div className="absolute inset-0 z-40 bg-slate-800/95" onPointerDown={(e) => e.stopPropagation()}>
      <div className="absolute left-1/2 top-2 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl bg-black/60 p-1.5 text-xs font-bold text-white">
        <span className="px-2">{sel ? CTRL_NAMES[sel] : "Arraste os botões"}</span>
        <button onClick={() => size(-0.1)} disabled={!sel} className="rounded bg-white/15 px-2.5 py-1 disabled:opacity-40">− Menor</button>
        <button onClick={() => size(0.1)} disabled={!sel} className="rounded bg-white/15 px-2.5 py-1 disabled:opacity-40">+ Maior</button>
        <button onClick={() => setL(DEFAULT_LAYOUT)} className="rounded bg-white/15 px-2.5 py-1">Redefinir</button>
        <button onClick={() => onClose(null)} className="rounded bg-white/15 px-2.5 py-1">Cancelar</button>
        <button onClick={() => onClose(l)} className="rounded bg-yellow-400 px-3 py-1 text-blue-900">Salvar</button>
      </div>
      <ControlSet layout={l} s={null} canBuild doBuild={() => {}} refresh={() => {}}
        edit={{ selected: sel, onSelect: setSel, onMove: (c, x, y) => setL((o) => ({ ...o, [c]: { ...o[c], x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } })) }} />
    </div>
  );
}

export default function Game() {
  const { profile, saveSettings } = useAccount();
  const skinColors: Record<string, string> = { peixoto: "#2496d2", gatito: "#e99b36", goldem: "#f5c542", rick: "#36c9a5", esqueleto: "#d7dce5" };
  const skinColor = skinColors[profile?.equippedSkin ?? ""] ?? "#f08a24";
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [onlineMatch, setOnlineMatch] = useState<Match | null>(null);
  const online = useOnlineRoom(profile?.id ?? "", profile?.username ?? "Jogador", (match) => {
    resetInput(); setOnlineMatch(match); setStarted(true); setOnlineOpen(false);
  }, () => { setStarted(false); setOnlineMatch(null); });
  const net = useRef<OnlineRoom | null>(null);
  net.current = onlineMatch ? online : null;
  const [mode, setMode] = useState<Mode>("normal");
  const [run, setRun] = useState(0);
  const [started, setStarted] = useState(false);
  const s = useMemo(() => onlineMatch ? createOnlineState(onlineMatch, profile?.id ?? "") : createState(mode), [mode, run, onlineMatch, profile?.id]);
  useEffect(() => { if (onlineMatch) online.attach(s); }, [s, onlineMatch]);
  const [, tick] = useState(0);
  const onHud = useCallback(() => tick((n) => n + 1), []);
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);
  const [editing, setEditing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [performanceMode, setPerformanceMode] = useState(false);
  const [showFps, setShowFps] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [fps, setFps] = useState(0);
  const settingsSync = useRef("");
  useEffect(() => {
    try {
      const remote = profile?.settings as { performanceMode?: boolean; showFps?: boolean; mode?: Mode; layout?: Layout } | undefined;
      const raw = localStorage.getItem(settingsKey());
      const saved = remote && Object.keys(remote).length ? remote : raw ? JSON.parse(raw) as { performanceMode?: boolean; showFps?: boolean; mode?: Mode; layout?: Layout } : {};
      setLayout(saved.layout ?? loadLayout());
      setPerformanceMode(!!saved.performanceMode);
      setShowFps(!!saved.showFps);
      if (saved.mode) setMode(saved.mode);
    } catch { setLayout(loadLayout()); }
    setSettingsLoaded(true);
  }, [profile?.id]);
  useEffect(() => {
    if (!settingsLoaded) return;
    const settings = { performanceMode, showFps, mode, layout };
    try { localStorage.setItem(settingsKey(), JSON.stringify(settings)); } catch { /* Storage may be disabled. */ }
    const serialized = JSON.stringify(settings);
    if (profile && serialized !== settingsSync.current) {
      settingsSync.current = serialized;
      void saveSettings(settings).catch((error) => console.warn("Não foi possível sincronizar as configurações:", error));
    }
  }, [settingsLoaded, profile?.id, performanceMode, showFps, mode, layout, saveSettings]);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const lobbyYaw = useRef(0);
  const lobbyDrag = useRef<{ id: number; x: number } | null>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || settingsOpen || editing || onlineOpen) return;
      const key = e.key.toLowerCase();
      if ([" ", "w", "a", "s", "d"].includes(key)) e.preventDefault();
      input.keys.add(key); input.touch = false;
      if (!started || e.repeat) return;
      if (key === "r") startReload(s);
      if (key === "q" || key === "z") build(s, "wall");
      if (key === "x") build(s, "floor");
      if (key === "c") build(s, "ramp");
      if (key === "e") openChest(s);
      if (key >= "1" && key <= "4") selectSlot(s, Number(key) - 1);
      tick((n) => n + 1);
    };
    const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
    const mm = (e: MouseEvent) => { if (document.pointerLockElement) { input.yaw -= e.movementX * MOUSE_SENS; input.pitch = Math.max(-0.45, Math.min(0.7, input.pitch + e.movementY * MOUSE_SENS)); } };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("mousemove", mm);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("mousemove", mm); };
  }, [s, started, settingsOpen, editing, onlineOpen]);

  useEffect(() => { if ((!started || s.status !== "playing") && document.pointerLockElement) document.exitPointerLock(); });

  const p = s.player;
  const playing = started && s.status === "playing";
  const chest = playing ? nearChest(s) : undefined;
  const canBuild = s.infinite || s.wood >= BUILD_COST;
  const toLobby = () => { if (onlineMatch) online.leave(); setStarted(false); setOnlineMatch(null); setRun((n) => n + 1); resetInput(); };
  const play = () => {
    if (online.room) online.leave();
    resetInput(); input.yaw = 0; input.pitch = 0.15; setRun((n) => n + 1); setStarted(true);
    const root = document.getElementById("game-fullscreen-root");
    if (root && !document.fullscreenElement) void root.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    const clear = () => { resetInput(); look.current = null; lobbyDrag.current = null; };
    const hidden = () => { if (document.hidden) clear(); };
    window.addEventListener("blur", clear); document.addEventListener("visibilitychange", hidden);
    return () => { clear(); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  useEffect(() => { if (editing || settingsOpen) { resetInput(); if (document.pointerLockElement) document.exitPointerLock(); } }, [editing, settingsOpen]);
  useEffect(() => { window.dispatchEvent(new CustomEvent("game-playing", { detail: started })); }, [started]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const target = window as unknown as { __game?: unknown };
    target.__game = { state: s, online: { room: online.room, status: online.status }, sim: (seconds: number) => { for (let i = 0; i < Math.min(seconds, 60) * 20; i++) { net.current?.beforeStep(s); step(s, 0.05, input); net.current?.afterStep(s); } onHud(); } };
    return () => { delete target.__game; };
  }, [s, online.room, online.status, onHud]);
  const doBuild = (k: PieceKind) => { build(s, k); tick((n) => n + 1); };
  void DIRS;

  return (
    <div id="game-wrap" className="relative h-dvh w-full select-none touch-none overscroll-none overflow-hidden bg-blue-700 font-sans"
      onPointerDown={(e) => {
        if (!started) { lobbyDrag.current = { id: e.pointerId, x: e.clientX }; return; }
        if (!playing || editing || settingsOpen) return;
        if (e.pointerType === "mouse") { input.touch = false; if (!document.pointerLockElement) e.currentTarget.requestPointerLock?.(); else input.mouseFire = true; return; }
        e.preventDefault();
        input.touch = true;
        if (!look.current) { e.currentTarget.setPointerCapture(e.pointerId); look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
      }}
      onPointerMove={(e) => {
        const ld = lobbyDrag.current;
        if (ld && ld.id === e.pointerId) { lobbyYaw.current += (e.clientX - ld.x) * 0.012; ld.x = e.clientX; return; }
        const l = look.current; if (!l || l.id !== e.pointerId) return;
        e.preventDefault();
        input.yaw -= (e.clientX - l.x) * TOUCH_SENS; input.pitch = Math.max(-0.45, Math.min(0.7, input.pitch + (e.clientY - l.y) * TOUCH_SENS));
        l.x = e.clientX; l.y = e.clientY;
      }}
      onPointerUp={(e) => { lobbyDrag.current = null; if (e.pointerType === "mouse") input.mouseFire = false; if (look.current?.id === e.pointerId) look.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
      onPointerCancel={(e) => { resetInput(); look.current = null; lobbyDrag.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}>
      <Canvas dpr={performanceMode ? [0.5, 1] : [0.75, 1.5]} gl={{ antialias: false, powerPreference: "high-performance" }} camera={{ fov: 70, near: 0.1, far: 120, position: [0, 3, -5] }}>
        {started ? <World key={run} s={s} onHud={onHud} cur={s.inv[s.slot] ?? "pickaxe"} performanceMode={performanceMode} skinColor={skinColor} net={net} paused={editing || settingsOpen} /> : <Lobby yaw={lobbyYaw} skinColor={skinColor} />}
        {showFps && <FpsMonitor onUpdate={setFps} />}
      </Canvas>
      {showFps && started && <div className="pointer-events-none absolute right-3 top-16 z-30 rounded-md bg-black/70 px-2 py-1 font-mono text-xs font-bold text-lime-300">FPS: {fps}</div>}

      {!started && (
        <>
          <div className="pointer-events-none absolute left-5 top-4 text-white">
            <h1 className="text-3xl font-black tracking-tight drop-shadow">ILHA BRASA</h1>
            <p className="text-xs font-semibold text-blue-100">Arraste para girar o personagem</p>
          </div>
          <div className="absolute bottom-4 right-4 flex w-56 flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
            {MODES.map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)}
                className={`rounded-lg border-2 px-3 py-1.5 text-left text-white transition ${mode === m.id ? "border-yellow-300 bg-blue-500" : "border-white/20 bg-blue-900/60"}`}>
                <div className="text-sm font-black">{m.name}</div><div className="text-[10px] text-blue-100">{m.desc}</div>
              </button>
            ))}
            <button onClick={() => setSettingsOpen(true)} className="rounded-lg border-2 border-white/20 bg-blue-900/60 py-1.5 text-sm font-bold text-white">⚙️ Configurações</button>
            <button onClick={() => setEditing(true)} className="rounded-lg border-2 border-white/20 bg-blue-900/60 py-1.5 text-sm font-bold text-white">🎮 Ajustar botões</button>
            <Button variant="secondary" onClick={() => setOnlineOpen(true)} className="w-full">🌐 Jogar online</Button>
            <button onClick={play} className="mt-1 rounded-xl bg-yellow-400 py-3 text-2xl font-black text-blue-900 shadow-lg hover:bg-yellow-300 active:scale-95">JOGAR</button>
          </div>
        </>
      )}

      {playing && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2">
            <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/90" /><div className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-white/90" />
          </div>
          <div className="absolute inset-x-0 top-0 flex items-start justify-between py-2 pl-2 pr-40 text-white">
            <div className="flex items-center gap-2">
              <button onPointerDown={(e) => e.stopPropagation()} onClick={() => setSettingsOpen(true)} className="rounded-lg bg-black/50 px-2 py-1.5 text-xs font-bold">⚙️</button>
              <button onPointerDown={(e) => e.stopPropagation()} onClick={toLobby} className="rounded-lg bg-black/50 px-2 py-1.5 text-xs font-bold">✕ Sair</button>
              <div className="pointer-events-none rounded-lg bg-black/45 px-3 py-1.5 text-sm font-bold">{s.bots.length > 0 && `👥 ${alive(s).length} · 💀 ${s.kills} · `}🪵 {s.infinite ? "∞" : s.wood}</div>
            </div>
            <div className="pointer-events-none space-y-1 text-right text-xs">{s.feed.slice(0, 3).map((f, i) => <div key={i} className="rounded bg-black/40 px-2 py-0.5">{f.text}</div>)}</div>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-1/2 w-56 -translate-x-1/2 text-center text-white">
            <div className="mb-1 text-[11px] font-bold drop-shadow">{(() => { const w = s.inv[s.slot] ?? "pickaxe"; return s.reload > 0 ? "Recarregando..." : w === "pickaxe" ? "Picareta · quebre casas e árvores" : `${WEAPONS[w].name} ${s.mags[w]}/${WEAPONS[w].mag}`; })()}</div>
            <div className="h-2 overflow-hidden rounded-full bg-black/50"><div className="h-full bg-lime-400" style={{ width: `${Math.max(0, p.hp)}%` }} /></div>
            {s.zone.on && Math.hypot(p.x - s.zone.x, p.z - s.zone.z) > s.zone.r && <div className="mt-1 text-xs font-bold text-red-300">Fora da zona!</div>}
          </div>
          {chest && <Btn label="Abrir baú" className="absolute left-1/2 top-[58%] -translate-x-1/2 bg-yellow-500/90 px-4 py-2 text-sm font-black" onDown={() => { openChest(s); tick((n) => n + 1); }}>📦 Abrir baú</Btn>}
          <Controls layout={layout} s={s} canBuild={canBuild} doBuild={doBuild} refresh={onHud} />
        </>
      )}

      {started && s.status !== "playing" && (
        <div className="absolute inset-0 flex items-center justify-center bg-blue-950/70 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 text-center shadow-2xl">
            {s.status === "won" ? <p className="text-xl font-black text-green-600">🏆 Último de pé! Você venceu!</p> : <p className="text-lg font-bold text-red-600">Eliminado! Colocação #{s.place}</p>}
            <p className="text-sm text-neutral-600">Abates: {s.kills}</p>
            <button onClick={toLobby} className="mt-4 w-full rounded-xl bg-yellow-400 py-2.5 text-lg font-black text-blue-900">Voltar ao lobby</button>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/75 p-4" onPointerDown={(e) => e.stopPropagation()}>
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-slate-900 p-4 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black">⚙️ Configurações</h2>
              <button onClick={() => setSettingsOpen(false)} className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-bold">Fechar</button>
            </div>
            <label className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-white/10 p-3">
              <span><b>🚀 Desempenho máximo</b><small className="block text-xs text-slate-300">Textura 1×1 e resolução reduzida para priorizar FPS.</small></span>
              <input type="checkbox" checked={performanceMode} onChange={(e) => setPerformanceMode(e.target.checked)} className="h-5 w-5 accent-lime-400" />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-white/10 p-3">
              <span><b>📊 Mostrar FPS</b><small className="block text-xs text-slate-300">Exibe a taxa de quadros durante a partida.</small></span>
              <input type="checkbox" checked={showFps} onChange={(e) => setShowFps(e.target.checked)} className="h-5 w-5 accent-lime-400" />
            </label>
            <p className="mt-3 text-[11px] text-slate-400">O ganho depende do aparelho e da cena; não é possível garantir aumento de 1000×.</p>
          </div>
        </div>
      )}
      {onlineOpen && <OnlinePanel online={online} id={profile?.id ?? ""} onClose={() => setOnlineOpen(false)} />}
      {!onlineOpen && online.error && <div role="alert" className="absolute bottom-3 left-3 max-w-[50%] bg-game-overlay p-2 text-sm text-game-warning">{online.error}</div>}
      {editing && <LayoutEditor initial={layout} onClose={(l) => { if (l) { setLayout(l); saveLayout(l); } setEditing(false); }} />}

      <div className="absolute inset-0 z-50 hidden flex-col items-center justify-center gap-3 bg-blue-900 text-white pointer-coarse:portrait:flex">
        <div className="text-5xl">📱↻</div>
        <p className="px-8 text-center font-bold">Gire o celular para jogar deitado</p>
      </div>
    </div>
  );
}
