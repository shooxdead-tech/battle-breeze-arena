import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { applyHit, dropKey, NET_INTERVAL, packetSchema, pieceKey, ROOM_CAPACITY, type Match, type Packet, type Roster } from "./online";
import type { State } from "./sim";

type Member = { id: string; name: string; phase: string };
export function useOnlineRoom(id: string, name: string, onStart: (match: Match) => void, onEnd: (reason: string) => void) {
  const [room, setRoom] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const channel = useRef<RealtimeChannel | null>(null);
  const roster = useRef<Member[]>([]);
  const match = useRef<Match | null>(null);
  const state = useRef<State | null>(null);
  const handlers = useRef({ onStart, onEnd }); handlers.current = { onStart, onEnd };
  const pieces = useRef(new Map<string, string>());
  const opened = useRef(new Set<string>());
  const taken = useRef(new Set<string>());
  const sequences = useRef(new Map<string, number>());
  const before = useRef<{ hp: number; alive: boolean }[]>([]);
  const sequence = useRef(0);
  const emit = (packet: Packet) => { if (channel.current) void channel.current.send({ type: "broadcast", event: "game", payload: packet }); };
  const end = (reason: string) => {
    match.current = null; state.current = null;
    setRoom(""); setMembers([]); setStatus("idle"); setError(reason);
    handlers.current.onEnd(reason);
  };
  const begin = (m: Match) => {
    match.current = m; sequences.current.clear();
    setStatus("playing");
    void channel.current?.track({ name, phase: "playing" });
    handlers.current.onStart(m);
  };
  useEffect(() => {
    if (!room) return;
    let disposed = false;
    const c = supabase.channel(`ilha-brasa:${room}`, { config: { broadcast: { self: false, ack: true }, presence: { key: id } } });
    channel.current = c;
    c.on("presence", { event: "sync" }, () => {
      if (disposed) return;
      const list = Object.entries(c.presenceState<{ name: string; phase: string }>()).map(([pid, values]) => ({ id: pid, name: (values[0]?.name ?? "Jogador").slice(0, 20), phase: values[0]?.phase ?? "waiting" })).sort((a, b) => a.id.localeCompare(b.id));
      roster.current = list; setMembers(list);
      const ownIndex = list.findIndex((p) => p.id === id);
      if (!match.current && ownIndex >= 0 && (ownIndex >= ROOM_CAPACITY || list.some((p) => p.id !== id && p.phase === "playing"))) {
        end("Sala cheia ou partida já iniciada. Entre em outra sala."); return;
      }
      if (match.current && match.current.players.some((p) => !list.some((m) => m.id === p.id))) end("Um jogador saiu. A partida foi encerrada; crie outra sala.");
    });
    c.on("broadcast", { event: "game" }, ({ payload }) => {
      if (disposed) return;
      const parsed = packetSchema.safeParse(payload); if (!parsed.success) return;
      const p = parsed.data;
      if (p.from === id || !roster.current.some((m) => m.id === p.from)) return;
      if (p.type === "start") {
        if (match.current || roster.current[0]?.id !== p.from || !p.players.some((m) => m.id === id) || p.players.length !== roster.current.length || p.players.some((m) => !roster.current.some((r) => r.id === m.id))) return;
        begin({ seed: p.seed, players: p.players }); return;
      }
      const s = state.current; const m = match.current;
      if (!s || !m || !m.players.some((member) => member.id === p.from)) return;
      if (p.type === "hit") {
        if (p.target === id) applyHit(s, p.damage, m.players.find((member) => member.id === p.from)?.name ?? "Jogador");
      } else if (p.type === "state") {
        if (p.seq <= (sequences.current.get(p.from) ?? -1)) return;
        sequences.current.set(p.from, p.seq);
        const index = m.players.findIndex((member) => member.id === p.from) + 1;
        const u = s.bots.find((bot) => bot.id === index); if (!u) return;
        if (u.alive && p.hp === 0) s.kills += u.hp < 100 ? 1 : 0;
        Object.assign(u, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: p.hp, alive: p.hp > 0 });
        if (s.player.alive && s.bots.every((bot) => !bot.alive)) { s.status = "won"; s.place = 1; }
      } else if (p.type === "world") {
        for (const incoming of p.pieces) {
          const key = pieceKey(incoming);
          const existing = s.pieces.find((pc) => pieceKey(pc) === key && (pc.alive || pieces.current.has(key)));
          const slot = existing ?? s.pieces.find((pc) => !pc.alive && !pieces.current.has(pieceKey(pc)));
          if (!slot) continue;
          Object.assign(slot, incoming, existing ? { hp: Math.min(existing.hp, incoming.hp), alive: existing.alive && incoming.alive } : {});
          pieces.current.set(key, JSON.stringify(slot));
        }
        for (const chest of p.chests) {
          const key = `${chest.x}:${chest.z}`;
          const local = s.chests.find((ch) => ch.x === chest.x && ch.z === chest.z);
          if (!local || local.open) continue;
          local.open = true; opened.current.add(key);
          s.drops.push(...chest.drops);
        }
        for (const key of p.taken) { taken.current.add(key); const d = s.drops.find((drop) => dropKey(drop) === key); if (d) d.taken = true; }
        s.rev++;
      }
    });
    c.subscribe((result) => {
      if (disposed) return;
      if (result === "SUBSCRIBED") { setStatus("waiting"); void c.track({ name, phase: "waiting" }); }
      if (result === "CHANNEL_ERROR" || result === "TIMED_OUT" || result === "CLOSED") end("Conexão online perdida. Tente entrar novamente.");
    });
    const timer = window.setInterval(() => {
      const s = state.current; if (document.hidden || !s || !match.current) return;
      const p = s.player;
      const packet: Packet = { type: "state", from: id, seq: sequence.current++, x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: Math.max(0, p.hp), w: s.inv[s.slot] ?? "pickaxe" };
      emit(packet);
      const changed: Extract<Packet, { type: "world" }>["pieces"] = [];
      for (const pc of s.pieces) {
        const key = pieceKey(pc); if (!pc.alive && !pieces.current.has(key)) continue;
        const value = JSON.stringify(pc);
        if (pieces.current.get(key) !== value) { changed.push({ ...pc }); pieces.current.set(key, value); }
      }
      const chests: Extract<Packet, { type: "world" }>["chests"] = [];
      for (const chest of s.chests) {
        const key = `${chest.x}:${chest.z}`;
        if (chest.open && !opened.current.has(key)) {
          opened.current.add(key);
          chests.push({ ...chest, open: true, drops: s.drops.filter((d) => Math.hypot(d.x - chest.x, d.z - chest.z) < 1.3).slice(0, 2) });
        }
      }
      const collected = s.drops.filter((d) => d.taken && !taken.current.has(dropKey(d))).map(dropKey);
      collected.forEach((key) => taken.current.add(key));
      if (changed.length || chests.length || collected.length) emit({ type: "world", from: id, pieces: changed, chests, taken: collected });
    }, NET_INTERVAL);
    return () => { disposed = true; window.clearInterval(timer); channel.current = null; roster.current = []; void supabase.removeChannel(c); };
  }, [room, id, name]);

  return {
    room, members, status, error,
    join: (code: string) => { setError(""); setStatus("connecting"); setRoom(code); },
    leave: () => end(""),
    start: () => {
      if (status !== "waiting" || roster.current[0]?.id !== id || roster.current.length < 2 || roster.current.length > ROOM_CAPACITY) return;
      const players: Roster = roster.current.map(({ id: pid, name: pname }) => ({ id: pid, name: pname }));
      const seed = Math.floor(Math.random() * 99999) + 1;
      emit({ type: "start", from: id, seed, players }); begin({ seed, players });
    },
    attach: (s: State) => {
      state.current = s; pieces.current = new Map(s.pieces.filter((pc) => pc.alive).map((pc) => [pieceKey(pc), JSON.stringify(pc)])); opened.current.clear(); taken.current.clear();
    },
    beforeStep: (s: State) => { before.current = s.bots.map((b) => ({ hp: b.hp, alive: b.alive })); },
    afterStep: (s: State) => {
      const m = match.current; if (!m) return;
      s.bots.forEach((b, i) => {
        const previous = before.current[i]; if (!previous) return;
        const target = m.players[b.id - 1];
        if (target && previous.hp > b.hp) emit({ type: "hit", from: id, target: target.id, damage: Math.min(100, previous.hp - b.hp) });
        b.hp = previous.hp; b.alive = previous.alive;
      });
      if (s.status === "won" && s.bots.some((b) => b.alive)) { s.status = "playing"; s.place = s.bots.length + 1; }
    },
  };
}
export type OnlineRoom = ReturnType<typeof useOnlineRoom>;