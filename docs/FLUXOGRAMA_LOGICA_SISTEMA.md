# Fluxograma da Lógica do Sistema — LabActions

Este documento descreve a arquitetura real e o fluxo determinístico completo de dados, máquina de estados (`src/engine/stepperState.ts`), controle monotônico de revisão (`src/engine/revisionHistory.ts`), ingestão/auditoria 3D (`src/three/glbCharacterLoader.ts`, `src/three/al3dExternalAdapter.ts`), cliente IA MotionGen (`src/services/motionGenClient.ts`), testes de deformação (`src/engine/deformationSuite.ts`) e exportação multi-formato (`src/three/studioExporter.ts`).

---

## 1. Fluxo Principal do Sistema (`flowchart LR`, Colunas 1 → 6)

Os nós abaixo estão agrupados por proximidade de dados ao longo de seis colunas da esquerda para a direita. Os títulos das etapas não carregam sufixos de status; o significado dos estados está descrito na legenda imediatamente abaixo do diagrama.

```mermaid
flowchart LR
    subgraph Col1["1. Entrada e Orquestração"]
        User(["Usuário / UI React"])
        Files(["Arquivos (.glb/.fbx/.obj/.bvh/.blend/.hdr/.alex3d.zip)"])
        AppState["src/App.tsx\nUndoRedoStackState\n(revision, committedRevision)"]
        RevHist["src/engine/revisionHistory.ts\nadvanceRevision / Undo / Redo"]
        Stepper["src/engine/stepperState.ts\nderiveStepperState(signals)"]
    end

    subgraph Col2["2. Etapa 01 — Modelo"]
        Preload["glbCharacterLoader.ts + characterPreprocessor.ts\nsanitizeAndPreloadModel(1.78m)"]
        BlendAudit["al3dExternalAdapter.ts\ninspectBlendFile() — Formato 17 + Zstd"]
        Etapa01["Etapa 01 — Modelo"]
        Wizard["LeftColumn.tsx\nWizard Dots -> Skeleton -> Bound"]
    end

    subgraph Col3["3. Etapa 02 — Ação"]
        MotionCli["motionGenClient.ts\nMotionGenClient (localhost:8000 / VITE_MOTION_GEN_URL)"]
        Retarget["retargetSomaMotionWithReport()\nUE5 | Mixamo | Unity | Blender | ActionForge | Custom"]
        ReviewUI["Modals.tsx\nBoneMappingReviewModal (manualOverrides)"]
        BvhLib["TimelineDock.tsx / RightColumn.tsx\nClipes, Poses, NLA Strips e .bvh"]
        Etapa02["Etapa 02 — Ação"]
    end

    subgraph Col4["4. Etapa 03 — Ajuste"]
        AnimEval["animationEngine.ts\nevaluateFullPoseAtFrame() + IK/Mirror"]
        Viewport["Viewport3D.tsx + armPhysicsSolver.ts\nMannequin / Rig WebGL + Física"]
        DeformSuite["deformationSuite.ts\nrunRigDeformationSuite(12 estágios)"]
        Etapa03["Etapa 03 — Ajuste"]
    end

    subgraph Col5["5. Etapa 04 — Exportar"]
        Policy["animatedExportPolicy\n(allowed | warn_optional_or_outdated |\nblocked_failed_needs_confirm | blocked)"]
        Etapa04["Etapa 04 — Exportar"]
        Checklist["buildExportChecklistInfo()\ncomputeExportUnitScale(Unreal/Unity/Blender)"]
        CleanExport["withCleanExportHierarchy()\n+ validateRigForExport()"]
    end

    subgraph Col6["6. Saída e Verificação"]
        Exporter["studioExporter.ts\nGLB / GLTF+BIN ZIP / FBX JSON /\nSTUDIO ZIP + ponte blender_5_3_plus"]
        PostCheck["verifyExportedGlbIntegrity()\nReimportação + 0 helpers vazados"]
        ExportReport["ExportReportModal + Download"]
    end

    %% Coluna 1 <-> Estado & Motor
    User -->|interação UI| AppState
    Files -->|drop / import| Preload
    Files -->|auditoria .blend| BlendAudit
    AppState -->|sinais| Stepper
    AppState -->|edição / Undo / Redo| RevHist
    RevHist -->|incrementa revision| AppState

    %% Coluna 2: Etapa 01
    BlendAudit -->|relatório de blocos| AppState
    Preload -->|pré-rigado: READY| Etapa01
    Preload -->|sem esqueleto: NEEDS RIGGING| Wizard
    Wizard -->|bind concluído| Etapa01
    Etapa01 -->|sinal concluida| Stepper

    %% Transição Etapa 01 -> Etapa 02 ou Rest Pose
    Etapa01 -->|Etapa 01 concluída| Etapa02
    Etapa01 -->|canExportRestPose| Policy

    %% Coluna 3: Etapa 02 & MotionGen
    AppState -->|GET /health e POST /jobs| MotionCli
    MotionCli -->|clip BVH gerado/retargetado| Retarget
    Retarget -->|lowConfidence = true| ReviewUI
    ReviewUI -->|manualOverrides| Retarget
    Retarget -->|AnimationClipDef validado| Etapa02
    BvhLib -->|clipe ou strip ativa| Etapa02

    %% Transições de Etapa 02 (incluindo skip explícito de Etapa 03)
    Etapa02 -->|com ajuste / QA| Etapa03
    Etapa02 -->|sem ajuste| Etapa04
    Etapa02 -->|canExportAnimated| Policy

    %% Coluna 4: Etapa 03 & Viewport
    AppState -->|pose e parâmetros| AnimEval
    AnimEval -->|PoseData| Viewport
    Etapa03 -->|executa validação| DeformSuite
    DeformSuite -->|commitRevisionForDeformationTests| AppState
    DeformSuite -->|resultado 12 testes| Policy

    %% Coluna 5 & 6: Etapa 04 & Verificação
    Etapa03 -->|status opcional / passou / falhou / desatualizada| Policy
    Policy -->|liberado ou confirmado| Etapa04
    Etapa04 -->|parâmetros de destino| Checklist
    Checklist -->|escala e convenção| CleanExport
    CleanExport -->|hierarquia sem auxiliares| Exporter
    Exporter -->|buffer binário GLB| PostCheck
    PostCheck -->|commitRevisionForExport| AppState
    PostCheck -->|relatório final| ExportReport
```

---

## 2. Legenda de Estados do Stepper (`src/engine/stepperState.ts`)

| Escopo | Valores Reais (`StepStatus`) | Significado Determinístico |
|---|---|---|
| **Etapas Gerais** (`Etapa 01`, `Etapa 02`, `Etapa 04`) — `StepGeneralStatus` | `bloqueada` \| `pendente` \| `em_andamento` \| `erro` \| `concluida` | Controla bloqueio por pré-requisito, espera de entrada, execução assíncrona, erro acionável e conclusão na revisão atual. |
| **Etapa Opcional** (`Etapa 03 — Ajuste`) — `Step3Status` | `bloqueada` \| `em_andamento` \| `opcional` \| `passou` \| `falhou` \| `desatualizada` | Invalida automaticamente para `desatualizada` sempre que `revision !== committedRevision` (após edição, Undo ou Redo). |

---

## 3. Regra de Bloqueio Sequencial e Skip da Etapa 03

Conforme `deriveStepperState()` em `src/engine/stepperState.ts` e `docs/STEPPER_RULES.md`:

1. **Etapa 01 — Modelo:** Avaliada sempre com prioridade para erro (`modelImportError || glbLoadError → erro`), processamento/rig (`autoImportProgressActive || glbLoading || isRiggingActive || charNeedsRig → em_andamento`), prontidão (`status === 'READY' && hasSkeleton === true → concluida`, liberando `canExportRestPose = true`), ou `pendente`.
2. **Etapa 02 — Ação:** Só é avaliada se `Etapa 01 === 'concluida'`. Caso contrário, permanece `bloqueada` (impedindo erros órfãos de BVH/IA). Quando desbloqueada, resolve `erro` (`animImportError || motionGenError`), `em_andamento` (`isImportingAnimation || isGeneratingMotion`), `concluida` (`actionConfirmedForModel` com clipe ativo ou strip não-mutada), ou `pendente`.
3. **Skip Opcional (`Etapa 02 -->|sem ajuste| Etapa 04`):** A **Etapa 03** é opcional por desenho: ela exige `Etapa 01 === 'concluida' && Etapa 02 === 'concluida'` para sair de `bloqueada`, mas **nunca bloqueia a avaliação da Etapa 04**. O usuário pode seguir diretamente de `Etapa 02` para `Etapa 04`.
4. **Política de Exportação Animada (`animatedExportPolicy`):**
   - `Etapa 03 === 'opcional' | 'desatualizada' | 'em_andamento'` → `warn_optional_or_outdated` (`canExportAnimated = true` com aviso e opção *Continuar*).
   - `Etapa 03 === 'falhou'` e `!confirmFailedExport` → `blocked_failed_needs_confirm` (`canExportAnimated = false` até corrigir ou confirmar explicitamente).
   - `Etapa 03 === 'passou'` (ou `confirmFailedExport === true`) → `allowed` (`canExportAnimated = true`).
5. **Monotonicidade de Revisão (`src/engine/revisionHistory.ts`):** `revision` cresce monotonicamente (`+1`) em edições confirmadas **e também em Undo/Redo**. `committedRevision` só avança via `commitRevisionForDeformationTests()` ou `commitRevisionForExport()`. Logo, qualquer edição ou Undo/Redo após QA/exportação faz `revision !== committedRevision`, marcando a Etapa 03 como `desatualizada`, ativando `hasPendingReexport` na Etapa 04 e resetando `confirmFailedExport` para `false`.

---

## 4. Garantias Reais para Blender 5.3+ (Formato 17) e Exportação Sem Mutação

```mermaid
flowchart LR
    subgraph BlendIn["Auditoria Binária (.blend) — al3dExternalAdapter.ts"]
        RawBlend(["Arquivo .blend"]) -->|magic Zstd 0x28 0xb5 0x2f 0xfd| Zstd["fzstd decompress()"]
        RawBlend -->|não comprimido| Header["Verifica BLENDER + formato '17' (17B) ou legado (12B)"]
        Zstd -->|buffer descomprimido| Header
        Header -->|BHead 32B BigInt64 len (F17) / 20-24B| Blocks["Lista blocos ME, OB, AR, KE, AC, MA, IM, CA, LA"]
    end

    subgraph BlenderBridge["Ponte GLTF/GLB — studioExporter.ts"]
        ToAl3d["blender_to_al3d.py\nValida bpy.app.version >= (5,3,0)\nExporta *_for_al3d.glb"]
        Clean["withCleanExportHierarchy()\nOculta helpers + escala final"]
        Pack["GLTF_ZIP / STUDIO_ZIP\nmodelo.gltf/.bin + blender_5_3_plus/al3d_to_blender.py"]
        Verify["verifyExportedGlbIntegrity()\nRe-parse GLTFLoader + 0 helpers"]
    end

    Blocks -->|inventário técnico no modal| Clean
    ToAl3d -->|GLB exportado do Blender| Clean
    Clean -->|exportação sem mutação de cena| Pack
    Pack -->|buffer GLB validado| Verify
```

- **O que `inspectBlendFile()` garante em `.blend`:** leitura pura no navegador com suporte a compressão **Zstandard** (`fzstd`), cabeçalhos clássicos (`12` bytes, Blender 2.x–4.x) e **Blender 5.3+ Formato 17** (`17` bytes de cabeçalho, `BHead` de `32` bytes com tamanho de bloco `BigInt64`), detectando versão, tamanho de ponteiro (`4`/`8` bytes), endianness e inventário de blocos (`ME` malhas, `OB` objetos, `AR` armaduras, `KE` shape keys, `AC` actions, `MA` materiais, `IM` imagens, `CA` câmeras, `LA` luzes). A leitura binária realiza **auditoria estrutural de metadados** — para trazer a geometria/rig para a viewport WebGL ou retornar ao `.blend`, o fluxo utiliza os scripts Python da ponte `blender_5_3_plus/` (`MINIMUM_BLENDER_VERSION = (5, 3, 0)`).
- **Garantia de não-mutação na exportação:** `withCleanExportHierarchy()` salva a visibilidade de `controlGroups`, `boneVisualLines`, `hitboxMeshes`, `outlineMeshes` e `rig.root.scale`, oculta os auxiliares temporariamente para gerar o binário limpo e os restaura no bloco `finally`, validando em seguida o buffer gerado com `verifyExportedGlbIntegrity()`.
