import { useState } from "react";
import { Button } from "@/components/ui/button";
import { roomCode, ROOM_CAPACITY } from "./online";
import type { OnlineRoom } from "./useOnlineRoom";

export function OnlinePanel({ online, id, onClose }: { online: OnlineRoom; id: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [invalid, setInvalid] = useState("");
  const [copied, setCopied] = useState(false);
  return <div className="absolute inset-0 z-[180] flex items-center justify-center bg-game-overlay p-3 text-game-ink" onPointerDown={(e) => e.stopPropagation()}>
    <section className="max-h-[90dvh] w-full max-w-sm overflow-auto rounded-lg border border-game-line bg-game-panel p-4">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">Jogar online</h2><Button variant="ghost" size="icon" aria-label="Fechar online" onClick={onClose}>✕</Button></div>
      {!online.room ? <>
        <Button className="mb-4 w-full" onClick={() => online.join(Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 31]).join(""))}>Criar sala</Button>
        <form onSubmit={(e) => { e.preventDefault(); if (!roomCode.safeParse(code).success) { setInvalid("Digite os 6 caracteres da sala."); return; } setInvalid(""); online.join(code); }}>
          <label className="block text-sm">Código da sala<input aria-label="Código da sala" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} maxLength={6} className="mt-1 w-full rounded-md border border-game-line bg-game-overlay px-3 py-2 font-mono" /></label>
          <Button type="submit" variant="secondary" className="mt-2 w-full">Entrar na sala</Button>
        </form>
      </> : <>
        <div className="flex items-center justify-between"><strong className="text-2xl">{online.room}</strong><Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(online.room); setCopied(true); } catch { setInvalid("Não foi possível copiar. Compartilhe o código acima."); } }}>{copied ? "Copiado" : "Copiar código"}</Button></div>
        <p className="my-3 text-sm">{online.status === "connecting" ? "Conectando…" : `${online.members.length}/${ROOM_CAPACITY} jogadores`}</p>
        <ul className="mb-4 space-y-2">{online.members.map((m, i) => <li key={m.id} className="flex justify-between border-b border-game-line py-1"><span>{m.name}</span><span className="text-sm">{i === 0 ? "Líder" : "Pronto"}</span></li>)}</ul>
        <Button disabled={online.status !== "waiting" || online.members.length < 2 || online.members[0]?.id !== id} className="w-full" onClick={online.start}>{online.members[0]?.id === id ? "Iniciar partida" : "Aguardando o líder"}</Button>
        <Button variant="ghost" className="mt-2 w-full" onClick={online.leave}>Sair da sala</Button>
      </>}
      {(invalid || online.error) && <p role="alert" className="mt-3 text-sm text-game-warning">{invalid || online.error}</p>}
      <p className="mt-3 text-xs text-game-muted">Partidas casuais entre amigos · 2–4 jogadores · sem proteção contra trapaças.</p>
    </section>
  </div>;
}