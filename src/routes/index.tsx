import { createFileRoute } from "@tanstack/react-router";
import Game from "../game/Game";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Ilha Brasa — Battle Royale" },
      { name: "description", content: "Battle royale 3D no navegador: 12 sobreviventes, uma ilha e uma zona que fecha." },
      { property: "og:title", content: "Ilha Brasa — Battle Royale" },
      { property: "og:description", content: "Battle royale 3D no navegador: seja o último de pé." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
