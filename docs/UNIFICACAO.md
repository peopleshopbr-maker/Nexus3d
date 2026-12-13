# Unificação LabActions + Nexus3d → Nexus Actions Studio

Base única a partir do estado atual do Nexus3d (superset do LabActions). Decisões F0/F1:
nenhum arquivo do LabActions precisou ser copiado; `src/theatre/` (motor Theatre-like próprio)
permanece isolado, sem integração com `projectStore` até a F2; `@theatre/studio` (AGPL-3.0) é
proibido no bundle.

## Mapa de duplicidades (auditoria F0, hash MD5 de `src/`)

- **42/51 arquivos do LabActions já idênticos no Nexus3d** — todo o núcleo (stepper, revisão
  monotônica, deformation suite, IK, retarget, loaders, exporter, timeline, WASM) já estava
  verbatim na working tree do Nexus.
- **9 diferentes** (Nexus = superset): `App.tsx`, `i18n/translations.ts` (+177), `three/al3dExternalAdapter.ts` (+58),
  `components/ui/*`, `index.css`, `main.tsx`.
- **78 arquivos só-Nexus**: `store/*`, `modules/agent/*`, viewport/outliner/properties, UV, paint,
  director, moodboard, assets, LLM, generation, publish, `app/App.tsx`, `StubSpaces.tsx`.
- **Árvores duplas dentro do Nexus atual** (assunto da F2): dois Apps (`src/App.tsx` Lab embutido
  em `src/app/App.tsx`), dois `Viewport3D`, duas timelines (`components/TimelineDock` ×
  `modules/animation/AnimationTimelineDock`), estado interno do App Lab × `projectStore`.

## F1 — Base unificada (concluída)

1. Snapshot de segurança: branch `backup/pre-f1`, tag `pre-f1` (estado pós-F0, incluindo a
   working tree suja; zips/`__pycache__`/`.wrangler` ficaram fora do commit).
2. Raiz limpa: 24 arquivos do fork Blender "Mixar" movidos (via `git mv`, histórico preservado)
   para `blender-overlay/`; zips (14–70 MB) e `.aistudio/` movidos para `blender-overlay/archives/`
   e `blender-overlay/.aistudio/` (fora do versionamento via `.gitignore`); `.wrangler/tmp` e
   `dist/` removidos (caches regeneráveis); `.gitignore` expandido; `CLAUDE.md` novo do web app
   (o antigo preservado em `blender-overlay/CLAUDE.md`).
3. Lockfile regenerado do zero; `npm ci` limpo OK (296 pacotes); pacote renomeado para
   `nexus-actions-studio`; `@cloudflare/workers-types` como devDependency; `functions/tsconfig.json`.
4. `tsc --noEmit` em **0 erros** (eram 22): 11 de `functions/` resolvidos pelos tipos do
   Cloudflare; `validateHumanoidRig`/`resolveBoneRoles`/`findBoneForRole` implementados no
   `riggingEngine`; `MaterialGeometryGroup` + `GeometrySpec.materialGroups` +
   `SceneObject.materialSlots` nos tipos; `applyMaterialGroups`/`coalesceMaterialGroups` no
   builder; slots múltiplos no exporter `.py` (`material_index` por face); ação real
   `mergeCharacterPartsForRig` no `projectStore`. Teste `tests/characterRigPipeline.test.ts`: 18/18.
5. Add-on: `blender_version_min` 4.2.0 → **5.3.0** (manifest + `bl_info`), coerente com o uso de
   `channelbags`/Layered Actions e com o alvo declarado 5.3+; headless real 19/19.
6. Docs do LabActions (`STEPPER_RULES.md`, `FLUXOGRAMA_LOGICA_SISTEMA.{md,pdf}`, `PENDING_FIXES.md`)
   já estavam em `docs/` com conteúdo idêntico ao zip (só line-endings diferiam) — verificados por
   diff e mantidos; este arquivo criado.

Critério de UI na F1: nenhum comportamento visual alterado além do já entregue na F0
(aba Animação/Theatre). O baseline visual legado foi substituído e validado na F7 (27 capturas); ver o resultado acima e `docs/PENDING_FIXES.md` §2.

## Plano F2–F7 (resumo; detalhe no briefing original)

- **F2 Store único:** migrar o estado do App Lab para `core/` com revisão monotônica; stepper e
  ferramentas do agente passam a ler/escrever no mesmo store; eliminar árvore dupla (um App, um
  Viewport3D, uma timeline); bridge `src/theatre/` ↔ viewport/store.
- **F3 Módulos:** UV, Texturas, Pintura, Director e Moodboard como etapas/abas do pipeline;
  remover `StubSpaces.tsx`; aplicar a spec visual registrada na F0 (tokens escuros) com baseline atualizado.
- **F4 Agente:** ferramentas ligadas às funções reais do motor (rig já funcional desde a F1);
  novas `run_deformation_suite`, `export_validated`, `retarget_motion` — todas com schema, teste e undo.
- **F5 Blender:** add-on unificado (mínimo 5.3.0 já declarado); export `.py/.glb` com testes
  headless em Blender real (19/19 já rodando).
- **F6 Segurança/performance:** dispose de recursos Three.js, perda de contexto WebGL, workers,
  WASM; revisão BYOK/endpoint LLM (hoje: chave em header sem validação de origem/rate/body size,
  JWK extractable em IndexedDB e fallback plaintext em `cryptoByok.ts`).
- **F7 Qualidade — concluída (2026-12-13):** shell visual baseline pós-unificação (27 capturas) recapturado e verificado em duas passadas determinísticas: 27/27 PASS, 0 diffs; `visual:verify` também 27/27 PASS, 0 diffs. Cobertura: nove workspaces, Outliner/Properties/MixieChat/Preferências, viewport em perspectiva/Front/Top/seleção, seis temas e timeline Strips/Graph/Keys. Gate `npm run verify`: G1–G4 PASS (incluindo Blender 5.3 headless). Seletor de tema acessível e persistido; modos da timeline renderizados no workspace Animação e timeline unificada conectada ao projectStore em LabActions. Os detalhes repetíveis ficam em `docs/PENDING_FIXES.md` §2 e `tests/visual-baseline/baseline-manifest.json`.

## Rollback

- Voltar ao estado pré-F1: `git reset --hard pre-f1` (branch `backup/pre-f1` aponta para o mesmo commit).
- Reverter só a F1 em fatias: `git revert <primeiro-commit-da-fase>^..HEAD` (ver `docs/PENDING_FIXES.md` §3).
