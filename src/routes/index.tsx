import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import Game from "../game/Game";
import { AccountProvider } from "../game/Account";

function FullscreenGame() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const update = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggleFullscreen = async () => {
    const root = document.getElementById("game-fullscreen-root");
    if (!root) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen?.();
    } catch (error) {
      console.error("Fullscreen request failed:", error);
    }
  };

  return (
    <main
      id="game-fullscreen-root"
      className="fixed inset-0 z-[9999] h-[100dvh] w-screen overflow-hidden bg-black"
    >
      <AccountProvider><Game /></AccountProvider>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia"}
        className="absolute right-3 top-3 z-[10000] rounded-lg border border-white/30 bg-black/70 px-3 py-2 text-sm font-semibold text-white shadow-lg"
      >
        {isFullscreen ? "⛶ Sair da tela cheia" : "⛶ Tela cheia"}
      </button>
    </main>
  );
}

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Ilha Brasa — Battle Royale" },
      { name: "description", content: "Battle royale 3D com construção, modos contra bots e salas online casuais para jogar com amigos." },
      { property: "og:title", content: "Ilha Brasa — Battle Royale" },
      { property: "og:description", content: "Battle royale 3D no navegador: seja o último de pé." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FullscreenGame,
});
