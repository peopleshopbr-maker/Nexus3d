# LabActions 3D Animation Studio

Estúdio web de animação 3D e preparação de personagens (React 19, TypeScript strict, Three.js WebGL e Vite 8) com pipeline determinístico em quatro etapas, editor NLA / Graph Editor / Keyframes, validação automática de deformação em 12 estágios e exportação multi-formato para motores e DCCs.

---

## Fluxo Principal (4 Etapas)

1. **Etapa 01 — Modelo:** Importação local de `.glb`, `.gltf`, `.fbx`, `.obj`, auditoria binária de `.blend` (Blender 2.x–5.3+ Formato 17 + Zstandard), iluminação IBL `.hdr` e restauração de projetos `.alex3d.zip`/`.json`. Modelos pré-rigados seguem pelo caminho rápido direto para a viewport (`1.78m` normalizado); modelos sem esqueleto utilizam o wizard **Dots → Skeleton → Bound**.
2. **Etapa 02 — Ação:** Aplicação de clipes e poses da biblioteca, importação estrita de arquivos `.bvh` ou geração procedural/neural de movimento via serviço local **MotionGen** com retargeting condicional para UE5, Mixamo, Unity, Blender, ActionForge ou Custom.
3. **Etapa 03 — Ajuste (Opcional):** Edição em tempo real de sliders *Adjust*, física secundária de braços (`armPhysicsSolver`), solver Two-Bone IK, espelhamento bilateral e execução da suíte headless de 12 testes de deformação vinculada à revisão monotônica da cena.
4. **Etapa 04 — Exportar:** Exportação validada sem mutação da cena ativa (`GLB`, `GLTF + BIN ZIP`, `FBX JSON`, `STUDIO ZIP` e pacotes para **Blender 5.3+** / Unreal / Unity), com verificação pós-exportação da integridade binária do GLB e relatório técnico detalhado.

---

## Capturas de Tela

| Setup & Viewport | Animate & Timeline Strips |
|---|---|
| ![Workspace Setup](tests/visual-baseline/snapshots/01-workspace-setup.png) | ![Workspace Animate](tests/visual-baseline/snapshots/02-workspace-animate.png) |

| Personagem na Viewport | NLA Strips |
|---|---|
| ![Viewport com Personagem](tests/visual-baseline/snapshots/10-viewport-with-character.png) | ![Timeline Strips](tests/visual-baseline/snapshots/18-timeline-strips.png) |

| Graph Editor (F-Curves) | Keyframes (Dope Sheet) |
|---|---|
| ![Timeline Graph](tests/visual-baseline/snapshots/19-timeline-graph.png) | ![Timeline Keys](tests/visual-baseline/snapshots/20-timeline-keys.png) |

---

## Requisitos e Execução Local

**Pré-requisitos:** Node.js 20+ e npm (dependências travadas em `package-lock.json`).

1. Instalar dependências exatamente como no lockfile:
   ```bash
   npm ci
   ```
2. Iniciar o servidor de desenvolvimento (porta `3000`):
   ```bash
   npm run dev
   ```

### Scripts Disponíveis

- `npm run dev` — Servidor Vite em `http://localhost:3000`
- `npm run build` — Build de produção em `dist/`
- `npm run lint` — Verificação de tipos TypeScript (`tsc --noEmit`)
- `npm test` — Suíte automatizada de testes (`tsx scripts/runTests.ts`)
- `npm run visual:verify` — Captura e comparação de snapshots visuais contra `tests/visual-baseline/snapshots/` (requer Chromium/Playwright)
- `npm run verify` — Gate completo de engenharia local (TypeScript `tsc --noEmit`, Vite Build, 16 suítes Node e 19 testes headless no Blender 5.3+)
- `npm run deploy` — Gera o build de produção em `dist/` e publica diretamente no Cloudflare Pages (`alexdesign-design2027`)

---

## Servidor MotionGen (Opcional)

A aplicação opera 100% no navegador sem dependências externas obrigatórias. Para habilitar a geração de movimento com IA (`MotionGenModal`), inicie o servidor local de síntese BVH na porta `8000` ou configure `VITE_MOTION_GEN_URL` no `.env.local` (veja `.env.example`):

```env
VITE_MOTION_GEN_URL="http://localhost:8000"
```

---

## MoGraph: Cloner + Effectors

Painel **MoGraph · Cloner + Effectors** (topo do painel de Propriedades).

* **Cloner**: selecione uma malha e clique em *Cloner de “…”*. Modos Linear, Grade (3D) e Radial.
  Os clones são um `InstancedMesh`: a malha original nunca é alterada.
* **Pilha de Effectors** (Aleatório, Simples, Degrau, Onda): ligar/desligar, reordenar e remover a qualquer
  momento, com *falloff* linear/esférico e mistura de cor. O resultado é sempre função de parâmetros + tempo.
* **Keyframe por parâmetro**: o losango ao lado de cada valor cria/remove uma key no quadro atual
  (◇ sem animação · ◆ key neste quadro · tracejado = animado). Botão direito limpa a animação.
  Editar um parâmetro já animado grava a key no quadro atual. Os grupos Posição/Rotação/Escala da
  transformação também têm o botão de key.
* **Blender 5.3+**: *Blender 5.3+* exporta `kinetika-mograph-blender.zip` (JSON + malhas `.glb` + script).
  No Blender: Scripting → abrir `kinetika_to_blender.py` → Run. Cada Cloner vira um modificador
  Geometry Nodes com todos os parâmetros e keyframes. O script recusa versões < 5.3, e o inspetor de `.blend`
  avisa quando o arquivo foi salvo numa versão anterior.

Testes do núcleo: `npm run test:mograph`.

### Arquitetura Híbrida Blender 5.3+ (GLB + Python Overlay)

O pacote exportado (`*_labactions_studio.zip`) utiliza a **Arquitetura B (Híbrida)** validada em **Blender 5.3.0 headless** (`19/19` testes aprovados):
- **`modelo.glb` + `scene.gltf`**: importados nativamente via `bpy.ops.import_scene.gltf`, preservando malhas, mapas UV, *vertex groups* (skin weights), *shape keys*, *armatures*, *actions* e texturas PBR.
- **`blender_5_3_plus/import_nexus_blender53.py`**: aplica sobre a cena importada as configurações de **World / HDRI** (`ShaderNodeTexEnvironment`), **câmeras com Depth of Field (DOF)**, coleções e configurações de render Cycles/EEVEE, com proteção de compatibilidade para Blender 5.3+ e 6.0 (sem chamadas depreciadas a `use_nodes`).

---

## Documentação da Arquitetura

- [Fluxograma da Lógica do Sistema](docs/FLUXOGRAMA_LOGICA_SISTEMA.md)
- [Regras Oficiais do Stepper](docs/STEPPER_RULES.md)
- [Pendências Registradas](docs/PENDING_FIXES.md)


