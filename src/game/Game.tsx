import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createState, step, alive, build, GRID, BUILD_COST as WALL_COST, LEVEL_H, WEAPONS, startReload, type State, type Input } from "./sim";

// Feel constants
const CAM_DIST = 4.2;
const CAM_HEIGHT = 2.1;
const SHOULDER = 0.9;
const MOUSE_SENS = 0.0025;
const TOUCH_SENS = 0.006;
const AIM_ASSIST = 0.12; // radians cone for mobile assist

const input: Input & { keys: Set<string>; joy: { x: number; y: number }; yaw: number; pitch: number; touchFire: boolean; mouseFire: boolean; touch: boolean } = {
  mx: 0, mz: 0, ax: 0, ay: 0, az: 1, firing: false, jump: false, keys: new Set(), joy: { x: 0, y: 0 }, yaw: 0, pitch: 0.15, touchFire: false, mouseFire: false, touch: false,
};

function grassTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!; g.fillStyle = "#6f9a3c"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `hsl(${80 + Math.random() * 25},${40 + Math.random() * 20}%,${28 + Math.random() * 18}%)`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const dummy = new THREE.Object3D();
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

function Soldier({ color, refCb }: { color: string; refCb: (g: THREE.Group | null) => void }) {
  return (
    <group ref={refCb}>
      <mesh position={[0, 0.85, 0]}><capsuleGeometry args={[0.32, 0.8, 2, 6]} /><meshLambertMaterial color={color} /></mesh>
      <mesh position={[0, 1.62, 0]}><sphereGeometry args={[0.24, 8, 6]} /><meshLambertMaterial color="#e0b28a" /></mesh>
      <mesh position={[0.28, 1.1, 0.4]}><boxGeometry args={[0.1, 0.14, 0.85]} /><meshLambertMaterial color="#222" /></mesh>
    </group>
  );
}

function World({ s, onHud }: { s: State; onHud: () => void }) {
  const { camera } = useThree();
  const player = useRef<THREE.Group | null>(null);
  const bots = useRef<(THREE.Group | null)[]>([]);
  const zone = useRef<THREE.Mesh>(null);
  const tex = useMemo(grassTexture, []);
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
  const picks = useRef<THREE.InstancedMesh>(null);

  useFrame((_, d) => {
    const dt = Math.min(d, 0.05);
    const k = input.keys;
    const fwd = (k.has("w") ? 1 : 0) - (k.has("s") ? 1 : 0) - input.joy.y;
    const side = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0) + input.joy.x;
    const y = input.yaw, fx = Math.sin(y), fz = Math.cos(y), rx = -fz, rz = fx;
    input.mx = fx * fwd + rx * side; input.mz = fz * fwd + rz * side;
    const p = s.player;
    let ax = fx, az = fz;
    if (input.touch) {
      let best = AIM_ASSIST;
      for (const b of s.bots) {
        if (!b.alive) continue;
        const dx = b.x - p.x, dz = b.z - p.z, dist = Math.hypot(dx, dz); if (dist > 30) continue;
        let da = Math.atan2(dx, dz) - y; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < best) { best = Math.abs(da); ax = dx; az = dz; }
      }
    }
    input.ax = ax; input.az = az;
    input.firing = input.touchFire || input.mouseFire;
    step(s, dt, input);
    p.yaw = Math.atan2(ax, az);

    if (player.current) { player.current.position.set(p.x, 0, p.z); player.current.rotation.y = y; player.current.visible = p.alive; }
    s.bots.forEach((b, i) => { const g = bots.current[i]; if (g) { g.position.set(b.x, 0, b.z); g.rotation.y = b.yaw; g.visible = b.alive; } });
    const bm = bullets.current;
    if (bm) { s.bullets.forEach((b, i) => { dummy.position.set(b.x, 1.1, b.z); dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0); dummy.scale.setScalar(b.active ? 1 : 0); dummy.updateMatrix(); bm.setMatrixAt(i, dummy.matrix); }); bm.instanceMatrix.needsUpdate = true; }
    const wm = walls.current;
    if (wm) { s.pieces.forEach((w, i) => { dummy.position.set(w.x, w.level * LEVEL_H + 1.6, w.z); dummy.rotation.set(0, w.dir % 2 === 0 ? 0 : Math.PI / 2, 0); dummy.scale.setScalar(w.alive && w.kind === "wall" ? 1 : 0); dummy.updateMatrix(); wm.setMatrixAt(i, dummy.matrix); }); wm.instanceMatrix.needsUpdate = true; }
    const pm = picks.current;
    if (pm) { s.pickups.forEach((pk, i) => { dummy.position.set(pk.x, 0.5, pk.z); dummy.rotation.set(0, s.t * 2, 0); dummy.scale.setScalar(pk.taken ? 0 : 1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix); }); pm.instanceMatrix.needsUpdate = true; }
    if (zone.current) { zone.current.position.set(s.zone.x, 0, s.zone.z); zone.current.scale.set(s.zone.r, 1, s.zone.r); }

    // Over-the-shoulder camera
    const cp = Math.cos(input.pitch);
    camTarget.set(p.x - fx * CAM_DIST * cp + rx * SHOULDER, CAM_HEIGHT + Math.sin(input.pitch) * CAM_DIST, p.z - fz * CAM_DIST * cp + rz * SHOULDER);
    camera.position.lerp(camTarget, 1 - Math.exp(-18 * dt));
    look.set(p.x + fx * 10 + rx * SHOULDER, 1.4 - Math.sin(input.pitch) * 4, p.z + fz * 10 + rz * SHOULDER);
    camera.lookAt(look);

    hudT.current += dt; if (hudT.current > 0.2) { hudT.current = 0; onHud(); }
    if (!ready.current) { ready.current = true; document.getElementById("game-wrap")?.setAttribute("data-scene-ready", "1"); }
  });

  return (
    <>
      <color attach="background" args={["#a9d8ef"]} />
      <fog attach="fog" args={["#a9d8ef", 25, 70]} />
      <hemisphereLight args={["#fff4dc", "#4a6b2a", 1.1]} />
      <directionalLight position={[30, 50, 20]} intensity={1.8} color="#ffe6b8" />
      <mesh rotation-x={-Math.PI / 2}><planeGeometry args={[150, 150]} /><meshLambertMaterial map={tex} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}><planeGeometry args={[400, 400]} /><meshLambertMaterial color="#e7d29a" /></mesh>
      <instancedMesh ref={trunk} args={[undefined, undefined, trees.length]}><cylinderGeometry args={[0.2, 0.3, 2, 5]} /><meshLambertMaterial color="#6b4423" /></instancedMesh>
      <instancedMesh ref={leaf} args={[undefined, undefined, trees.length]}><coneGeometry args={[1, 3.2, 6]} /><meshLambertMaterial color="#2f6b2a" flatShading /></instancedMesh>
      <instancedMesh ref={rock} args={[undefined, undefined, rocks.length]}><dodecahedronGeometry args={[1, 0]} /><meshLambertMaterial color="#8a8a82" flatShading /></instancedMesh>
      <instancedMesh ref={crate} args={[undefined, undefined, crates.length]}><boxGeometry args={[1.8, 1.8, 1.8]} /><meshLambertMaterial color="#a8743d" /></instancedMesh>
      <instancedMesh ref={picks} args={[undefined, undefined, s.pickups.length]}><boxGeometry args={[0.6, 0.6, 0.6]} /><meshLambertMaterial color="#fff" emissive="#e33" emissiveIntensity={0.4} /></instancedMesh>
      <instancedMesh ref={walls} args={[undefined, undefined, s.pieces.length]}><boxGeometry args={[GRID, 3.2, 0.25]} /><meshLambertMaterial color="#c08a4a" emissive="#3a2410" /></instancedMesh>
      <instancedMesh ref={bullets} args={[undefined, undefined, s.bullets.length]} frustumCulled={false}><boxGeometry args={[0.06, 0.06, 0.8]} /><meshBasicMaterial color="#ffd54a" /></instancedMesh>
      <Soldier color="#f08a24" refCb={(g) => { player.current = g; }} />
      {s.bots.map((b, i) => <Soldier key={b.id} color={["#3b7bbf", "#7d3fa8", "#c23b3b", "#2f8f7a"][i % 4]!} refCb={(g) => { bots.current[i] = g; }} />)}
      <mesh ref={zone}><cylinderGeometry args={[1, 1, 40, 40, 1, true]} /><meshBasicMaterial color="#3fa9ff" transparent opacity={0.25} side={THREE.DoubleSide} depthWrite={false} fog={false} /></mesh>
    </>
  );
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
    <div className="absolute bottom-5 left-5 h-28 w-28 touch-none rounded-full border-2 border-white/40 bg-black/20"
      onPointerDown={(e) => { e.stopPropagation(); input.touch = true; const r = e.currentTarget.getBoundingClientRect(); origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/70" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

function Btn({ label, className, onDown, onUp, children }: { label: string; className: string; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} className={`absolute touch-none rounded-full border-4 border-white/60 text-white active:scale-95 ${className}`}
      onPointerDown={(e) => { e.stopPropagation(); if (e.pointerType !== "mouse") input.touch = true; onDown(); }}
      onPointerUp={onUp} onPointerCancel={onUp}>{children}</button>
  );
}

export default function Game() {
  const [seed, setSeed] = useState(1);
  const s = useMemo(() => createState(), [seed]);
  const [, tick] = useState(0);
  const [started, setStarted] = useState(false);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase(); input.keys.add(key); input.touch = false;
      if (key === "r") startReload(s);
      if (key === "q" || key === "f") build(s, "wall");
    };
    const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
    const mm = (e: MouseEvent) => { if (document.pointerLockElement) { input.yaw -= e.movementX * MOUSE_SENS; input.pitch = Math.max(-0.3, Math.min(0.9, input.pitch + e.movementY * MOUSE_SENS)); } };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("mousemove", mm);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("mousemove", mm); };
  }, [s]);

  useEffect(() => { if (s.status !== "playing" && document.pointerLockElement) document.exitPointerLock(); });

  const p = s.player;
  const left = alive(s).length;
  const playing = started && s.status === "playing";
  return (
    <div id="game-wrap" className="relative h-dvh w-full select-none overflow-hidden bg-sky-300 font-sans"
      onPointerDown={(e) => {
        if (!playing) return;
        if (e.pointerType === "mouse") { input.touch = false; if (!document.pointerLockElement) e.currentTarget.requestPointerLock?.(); else input.mouseFire = true; return; }
        input.touch = true; look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const l = look.current; if (!l || l.id !== e.pointerId) return;
        input.yaw -= (e.clientX - l.x) * TOUCH_SENS; input.pitch = Math.max(-0.3, Math.min(0.9, input.pitch + (e.clientY - l.y) * TOUCH_SENS));
        l.x = e.clientX; l.y = e.clientY;
      }}
      onPointerUp={(e) => { if (e.pointerType === "mouse") input.mouseFire = false; if (look.current?.id === e.pointerId) look.current = null; }}
      onPointerCancel={() => { look.current = null; }}>
      <Canvas dpr={[0.75, 1.25]} gl={{ antialias: false, powerPreference: "high-performance" }} camera={{ fov: 70, near: 0.1, far: 120, position: [0, 3, -5] }}>
        {started && <World key={seed} s={s} onHud={() => tick((n) => n + 1)} />}
      </Canvas>

      {playing && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2">
            <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/90" /><div className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-white/90" />
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-2 text-white">
            <div className="rounded-lg bg-black/45 px-3 py-1.5 text-sm font-bold">👥 {left} · 💀 {s.kills} · 🪵 {s.wood}</div>
            <div className="space-y-1 text-right text-xs">{s.feed.slice(0, 3).map((f, i) => <div key={i} className="rounded bg-black/40 px-2 py-0.5">{f.text}</div>)}</div>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-1/2 w-56 -translate-x-1/2 text-center text-white">
            <div className="mb-1 text-xs font-bold drop-shadow">{s.reload > 0 ? "Recarregando..." : `${WEAPONS[s.inv[s.slot] ?? "pickaxe"].name} ${s.mags[s.inv[s.slot] ?? "pickaxe"]}`}</div>
            <div className="h-2.5 overflow-hidden rounded-full bg-black/50"><div className="h-full bg-lime-400" style={{ width: `${Math.max(0, p.hp)}%` }} /></div>
            {Math.hypot(p.x - s.zone.x, p.z - s.zone.z) > s.zone.r && <div className="mt-1 text-xs font-bold text-red-300">Fora da zona!</div>}
          </div>
          <Joystick />
          <Btn label="Atirar" className="bottom-6 right-5 h-20 w-20 bg-orange-500/80 text-2xl" onDown={() => { input.touchFire = true; }} onUp={() => { input.touchFire = false; }}>🔫</Btn>
          <Btn label="Construir parede" className={`bottom-28 right-24 h-14 w-14 text-xl ${s.wood >= WALL_COST ? "bg-amber-700/80" : "bg-neutral-600/70"}`} onDown={() => { build(s, "wall"); tick((n) => n + 1); }}>🧱</Btn>
          <Btn label="Recarregar" className="bottom-6 right-28 h-12 w-12 bg-black/50 text-sm" onDown={() => { startReload(s); }}>R</Btn>
        </>
      )}

      {(!started || s.status !== "playing") && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white/95 p-5 text-center shadow-2xl">
            <h1 className="text-3xl font-black tracking-tight text-orange-600">ILHA BRASA</h1>
            {!started ? <p className="mt-1 text-sm text-neutral-700">12 sobreviventes. Atire, construa paredes e seja o último de pé.</p>
              : s.status === "won" ? <p className="mt-2 text-xl font-black text-green-600">🏆 Último de pé! Você venceu!</p>
              : <p className="mt-2 text-lg font-bold text-red-600">Eliminado! Colocação #{s.place}</p>}
            {started && <p className="text-sm text-neutral-600">Abates: {s.kills}</p>}
            <button className="mt-4 w-full rounded-xl bg-orange-500 py-2.5 text-lg font-bold text-white hover:bg-orange-600"
              onClick={() => { if (started) setSeed((n) => n + 1); setStarted(true); }}>{started ? "Jogar de novo" : "Jogar"}</button>
            <p className="mt-3 text-[11px] leading-snug text-neutral-500">Celular: joystick anda · arraste a tela para mirar · 🔫 atira · 🧱 constrói<br />PC: clique para travar o mouse · WASD · clique atira · Q constrói · R recarrega<br />Atire em árvores e caixas para ganhar madeira 🪵</p>
          </div>
        </div>
      )}

      <div className="absolute inset-0 z-50 hidden flex-col items-center justify-center gap-3 bg-neutral-900 text-white pointer-coarse:portrait:flex">
        <div className="text-5xl">📱↻</div>
        <p className="px-8 text-center font-bold">Gire o celular para jogar deitado</p>
      </div>
    </div>
  );
}
