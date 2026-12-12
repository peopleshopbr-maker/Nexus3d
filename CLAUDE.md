# Nexus Actions Studio (web app)

Consolidação LabActions + Nexus3d em um único produto web. Histórico completo em `docs/UNIFICACAO.md`.
Arquivos do fork Blender "Mixar" (overlay) ficam em `blender-overlay/` — não misturar com o web app.

## Stack
- React 19 + TypeScript strict (sem `noUnusedLocals`), Vite 8, Three.js 0.187, Zustand 5, Tailwind 4
- Node >= 22 (Vite 8); instalação limpa sempre via `npm ci`
- Backend dev: `server.ts` (express+tsx, porta 3000) · Serverless: `functions/api/llm/*` (Cloudflare Pages)

## Comandos
| Comando | O que faz |
|---|---|
| `npm ci` | instalação limpa a partir do lockfile (fonte da verdade) |
| `npm run dev` | servidor web `server.ts` (porta 3000) |
| `npx tsc --noEmit` (ou `npm run lint`) | typecheck — deve ficar em 0 erros |
| `npm test` | suítes automatizadas (`scripts/runTests.ts`) |
| `npm run build` | build de produção (`dist/`, ignorado pelo git) |
| `npm run visual:verify` | baseline visual (Playwright, 22 snapshots) |
| Blender headless | `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup --python tests_blender/mograph_studio_test.py` |

## Estrutura
- `src/app/` — shell principal · `src/store/` — `projectStore` (fonte da verdade da cena) · `src/modules/` — spaces (viewport, uv, paint, rigging, director, moodboard, assets, agent)
- `src/engine/`, `src/three/`, `src/services/` — núcleo de animação/Three herdado do LabActions (stepper, revisão monotônica, deformation suite, retarget)
- `src/theatre/` — motor de motion Theatre-like **isolado** (sem integração com projectStore até a F2)
- `mograph_studio/` — add-on Blender (MoGraph via Geometry Nodes) · `tests_blender/` — testes headless reais
- `docs/` — STEPPER_RULES, fluxograma, UNIFICACAO (plano F2–F7)

## Regras
- Textos de UI só via i18n pt-BR/en (`src/i18n/`, paridade de chaves testada).
- Mudança mínima, com teste; nunca inventar API — ler o código antes de editar.
- Exportação nunca muta a cena ativa; validar antes e depois.
- Sem chaves no bundle: LLM via `functions/`; BYOK é revisão de segurança pendente (F6).
- Blender 5.3+: Layered Actions/Bone Collections; Z-up na exportação.
