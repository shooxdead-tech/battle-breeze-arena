import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createState, step, alive, type State, type Input } from "./sim";

const input: Input & { keys: Set<string>; joy: { x: number; z: number }; touchFire: boolean; mouse: boolean } = {
  mx: 0, mz: 0, ax: 0, az: 0, firing: false, keys: new Set(), joy: { x: 0, z: 0 }, touchFire: false, mouse: false,
};

function grassTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!; g.fillStyle = "#6f9a3c"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${80 + Math.random() * 25},${40 + Math.random() * 20}%,${28 + Math.random() * 18}%)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function Soldier({ color, refCb }: { color: string; refCb: (g: THREE.Group | null) => void }) {
  return (
    <group ref={refCb}>
      <mesh position={[0, 0.55, 0]} castShadow><capsuleGeometry args={[0.35, 0.5, 4, 10]} /><meshStandardMaterial color={color} roughness={0.7} /></mesh>
      <mesh position={[0, 1.25, 0]} castShadow><sphereGeometry args={[0.25, 14, 10]} /><meshStandardMaterial color="#e0b28a" /></mesh>
      <mesh position={[0, 1.4, 0]}><sphereGeometry args={[0.27, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#2b2b2b" /></mesh>
      <mesh position={[0.25, 0.75, 0.45]} castShadow><boxGeometry args={[0.1, 0.12, 0.8]} /><meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} /></mesh>
    </group>
  );
}

function World({ s, onHud }: { s: State; onHud: () => void }) {
  const { camera, pointer, raycaster } = useThree();
  const player = useRef<THREE.Group | null>(null);
  const bots = useRef<(THREE.Group | null)[]>([]);
  const bullets = useRef<(THREE.Mesh | null)[]>([]);
  const zone = useRef<THREE.Mesh>(null);
  const pick = useRef<(THREE.Mesh | null)[]>([]);
  const tex = useMemo(grassTexture, []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const hudT = useRef(0);
  const ready = useRef(false);

  useFrame((_, d) => {
    const dt = Math.min(d, 0.05);
    const k = input.keys;
    let mx = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0) + input.joy.x;
    let mz = (k.has("s") ? 1 : 0) - (k.has("w") ? 1 : 0) + input.joy.z;
    input.mx = mx; input.mz = mz;
    const p = s.player;
    input.ax = 0; input.az = 0;
    if (input.mouse) {
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(plane, hit)) { input.ax = hit.x - p.x; input.az = hit.z - p.z; }
    } else {
      let best = 26, t: { x: number; z: number } | null = null;
      for (const b of s.bots) if (b.alive) { const dd = Math.hypot(b.x - p.x, b.z - p.z); if (dd < best) { best = dd; t = b; } }
      if (t) { input.ax = t.x - p.x; input.az = t.z - p.z; }
    }
    input.firing = input.firing || input.touchFire;
    step(s, dt, input);
    if (!input.mouse) input.firing = false;
    mx = 0; mz = 0;
    if (player.current) { player.current.position.set(p.x, 0, p.z); player.current.rotation.y = p.yaw; player.current.visible = p.alive; }
    s.bots.forEach((b, i) => { const g = bots.current[i]; if (g) { g.position.set(b.x, 0, b.z); g.rotation.y = b.yaw; g.visible = b.alive; } });
    s.bullets.forEach((b, i) => { const m = bullets.current[i]; if (m) { m.visible = b.active; m.position.set(b.x, 0.8, b.z); m.rotation.y = Math.atan2(b.vx, b.vz); } });
    s.pickups.forEach((pk, i) => { const m = pick.current[i]; if (m) { m.visible = !pk.taken; m.rotation.y += dt * 2; } });
    if (zone.current) { zone.current.position.set(s.zone.x, 0, s.zone.z); zone.current.scale.set(s.zone.r, 1, s.zone.r); }
    camera.position.lerp(new THREE.Vector3(p.x, 22, p.z + 14), 1 - Math.exp(-6 * dt));
    camera.lookAt(p.x, 0, p.z);
    hudT.current += dt; if (hudT.current > 0.15) { hudT.current = 0; onHud(); }
    if (!ready.current) { ready.current = true; document.getElementById("game-wrap")?.setAttribute("data-scene-ready", "1"); }
  });

  return (
    <>
      <color attach="background" args={["#9fd3ec"]} />
      <fog attach="fog" args={["#9fd3ec", 40, 90]} />
      <hemisphereLight args={["#fff4dc", "#4a6b2a", 0.7]} />
      <directionalLight position={[30, 50, 20]} intensity={2.2} color="#ffe6b8" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} />
      <Environment><Lightformer intensity={2} position={[0, 5, 0]} scale={[10, 10, 1]} /><Lightformer intensity={1} color="#bde" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} /></Environment>
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[150, 150]} /><meshStandardMaterial map={tex} roughness={1} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}><planeGeometry args={[600, 600]} /><meshStandardMaterial color="#e7d29a" /></mesh>
      {s.obstacles.map((o, i) => o.kind === "tree" ? (
        <group key={i} position={[o.x, 0, o.z]}>
          <mesh position-y={1} castShadow><cylinderGeometry args={[0.2, 0.3, 2, 6]} /><meshStandardMaterial color="#6b4423" /></mesh>
          <mesh position-y={3} castShadow><coneGeometry args={[o.r * 1.4, 3.2, 7]} /><meshStandardMaterial color="#2f6b2a" flatShading /></mesh>
        </group>
      ) : o.kind === "rock" ? (
        <mesh key={i} position={[o.x, 0.6, o.z]} castShadow receiveShadow><dodecahedronGeometry args={[o.r, 0]} /><meshStandardMaterial color="#8a8a82" flatShading /></mesh>
      ) : (
        <mesh key={i} position={[o.x, 0.9, o.z]} castShadow receiveShadow><boxGeometry args={[1.8, 1.8, 1.8]} /><meshStandardMaterial color="#a8743d" roughness={0.9} /></mesh>
      ))}
      {s.pickups.map((pk, i) => (
        <mesh key={i} ref={(m) => { pick.current[i] = m; }} position={[pk.x, 0.5, pk.z]}><boxGeometry args={[0.6, 0.6, 0.6]} /><meshStandardMaterial color="#fff" emissive="#e33" emissiveIntensity={0.4} /></mesh>
      ))}
      <Soldier color="#f08a24" refCb={(g) => { player.current = g; }} />
      {s.bots.map((b, i) => <Soldier key={b.id} color={["#3b7bbf", "#7d3fa8", "#c23b3b", "#2f8f7a"][i % 4]!} refCb={(g) => { bots.current[i] = g; }} />)}
      {s.bullets.map((_, i) => (
        <mesh key={i} ref={(m) => { bullets.current[i] = m; }} visible={false}><boxGeometry args={[0.08, 0.08, 0.7]} /><meshBasicMaterial color="#ffd54a" /></mesh>
      ))}
      <mesh ref={zone}><cylinderGeometry args={[1, 1, 30, 64, 1, true]} /><meshBasicMaterial color="#3fa9ff" transparent opacity={0.25} side={THREE.DoubleSide} depthWrite={false} /></mesh>
    </>
  );
}

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const move = (e: React.PointerEvent) => {
    const o = origin.current; if (!o || o.id !== e.pointerId) return;
    let dx = e.clientX - o.x, dy = e.clientY - o.y; const l = Math.hypot(dx, dy), m = 50;
    if (l > m) { dx = (dx / l) * m; dy = (dy / l) * m; }
    setKnob({ x: dx, y: dy }); input.joy.x = dx / m; input.joy.z = dy / m;
  };
  const end = () => { origin.current = null; setKnob({ x: 0, y: 0 }); input.joy.x = 0; input.joy.z = 0; };
  return (
    <div className="absolute bottom-8 left-6 h-32 w-32 touch-none rounded-full border-2 border-white/40 bg-black/20"
      onPointerDown={(e) => { input.mouse = false; const r = e.currentTarget.getBoundingClientRect(); origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <div className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/70" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

export default function Game() {
  const [seed, setSeed] = useState(1);
  const s = useMemo(() => createState(), [seed]);
  const [, tick] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { input.keys.add(e.key.toLowerCase()); input.mouse = true; if (e.key.toLowerCase() === "r" && s.ammo < 30 && s.reload <= 0) s.reload = 1.6; };
    const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [s]);

  const p = s.player;
  const left = alive(s).length;
  return (
    <div id="game-wrap" className="relative h-dvh w-full select-none overflow-hidden bg-sky-300 font-sans">
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 50, position: [0, 22, 14] }}
        onPointerDown={(e) => { if (e.pointerType === "mouse") { input.mouse = true; input.firing = true; } }}
        onPointerUp={(e) => { if (e.pointerType === "mouse") input.firing = false; }}>
        {started && <World key={seed} s={s} onHud={() => tick((n) => n + 1)} />}
      </Canvas>

      {started && s.status === "playing" && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3 text-white">
            <div className="rounded-lg bg-black/45 px-3 py-2 text-sm font-bold">👥 {left} vivos · 💀 {s.kills}</div>
            <div className="space-y-1 text-right text-xs">{s.feed.map((f, i) => <div key={i} className="rounded bg-black/40 px-2 py-1">{f.text}</div>)}</div>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-1/2 w-64 -translate-x-1/2 text-center text-white">
            <div className="mb-1 text-xs font-bold drop-shadow">{s.reload > 0 ? "Recarregando..." : `Munição ${s.ammo}/30`}</div>
            <div className="h-3 overflow-hidden rounded-full bg-black/50"><div className="h-full bg-lime-400 transition-all" style={{ width: `${Math.max(0, p.hp)}%` }} /></div>
            {Math.hypot(p.x - s.zone.x, p.z - s.zone.z) > s.zone.r && <div className="mt-1 text-xs font-bold text-red-300">Fora da zona! Corra para o círculo azul</div>}
          </div>
          <Joystick />
          <button aria-label="Atirar" className="absolute bottom-10 right-6 h-24 w-24 touch-none rounded-full border-4 border-white/60 bg-orange-500/80 text-3xl text-white active:scale-95"
            onPointerDown={(e) => { if (e.pointerType !== "mouse") { e.stopPropagation(); input.mouse = false; input.touchFire = true; } }}
            onPointerUp={() => { input.touchFire = false; }} onPointerCancel={() => { input.touchFire = false; }}>🔫</button>
        </>
      )}

      {(!started || s.status !== "playing") && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 p-6">
          <div className="w-full max-w-sm rounded-2xl bg-white/95 p-6 text-center shadow-2xl">
            <h1 className="text-4xl font-black tracking-tight text-orange-600">ILHA BRASA</h1>
            {!started ? <p className="mt-2 text-sm text-neutral-700">12 sobreviventes, 1 ilha. A zona azul fecha — seja o último de pé.</p>
              : s.status === "won" ? <p className="mt-3 text-2xl font-black text-green-600">🏆 Último de pé! Você venceu!</p>
              : <p className="mt-3 text-xl font-bold text-red-600">Eliminado! Colocação #{s.place}</p>}
            {started && <p className="mt-1 text-sm text-neutral-600">Abates: {s.kills}</p>}
            <button className="mt-5 w-full rounded-xl bg-orange-500 py-3 text-lg font-bold text-white hover:bg-orange-600"
              onClick={() => { if (started) setSeed((n) => n + 1); setStarted(true); }}>{started ? "Jogar de novo" : "Jogar"}</button>
            <p className="mt-4 text-xs text-neutral-500">PC: WASD move · mouse mira · clique atira · R recarrega<br />Celular: joystick à esquerda · botão laranja atira com mira automática<br />Caixas brancas curam.</p>
          </div>
        </div>
      )}
    </div>
  );
}
