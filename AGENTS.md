<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Game
- Game rules live in src/game/sim.ts (no React/three imports); src/game/Game.tsx only draws state and reads input. Why: physics/rules stay testable in src/test/sim.test.ts.
- Characters and art are original and procedural; never copy Free Fire names, assets or catchphrases. Why: avoid trademark/copyright issues.
- Performance: static scenery, bullets, walls and pickups use InstancedMesh; Lambert materials, no shadows, no antialias, capped dpr. Why: the game must run light on phones.
- Online play uses a single Supabase Broadcast/Presence channel per room, capped at four casual players and eight updates per second; no credentials or persistent economy data travel over it. Why: bound costs and avoid implying competitive anti-cheat.
- Network validation and seeded match creation live in online.ts; useOnlineRoom owns channel lifecycle and shared events. Why: keep multiplayer rules testable without rendering.
- Dev-only window.__game exposes state, online status and sim(seconds); game-wrap carries data-scene-ready after drawing. Why: verify real state and motion despite slow sandbox rendering.
