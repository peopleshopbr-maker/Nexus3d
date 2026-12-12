# Regras Oficiais da Máquina de Estados do Stepper — LabActions

Este documento especifica as regras determinísticas implementadas em `src/engine/stepperState.ts` (`deriveStepperState`), integradas ao controle de revisão monotônica em `src/engine/revisionHistory.ts` e aos pipelines de `src/App.tsx`, `src/services/motionGenClient.ts`, `src/engine/deformationSuite.ts` e `src/three/studioExporter.ts`.

---

## Seção A — Estados Derivados e Regra de Bloqueio

### 1. Conjuntos de Estados
- **Etapas 1, 2 e 4 (`StepGeneralStatus`):** `bloqueada` | `pendente` | `em_andamento` | `erro` | `concluida`
- **Etapa 3 (`Step3Status` — Opcional por Desenho):** `bloqueada` | `em_andamento` | `opcional` | `passou` | `falhou` | `desatualizada`

### 2. Regra Estrita de Bloqueio Sequencial
- A **Etapa `N`** só é avaliada quando a etapa pré-requisito estiver `concluida`:
  - **Etapa 2** exige **`Etapa 1 === 'concluida'`**. Caso contrário, resolve imediatamente para `bloqueada` com `blockedReasonKey = 'stepper.step2.blockedReason'` (nunca exibe erros órfãos de BVH/IA enquanto o modelo não estiver pronto).
  - **Etapa 3** exige **`Etapa 1 === 'concluida' && Etapa 2 === 'concluida'`**. Caso contrário, resolve para `bloqueada` com `blockedReasonKey = 'stepper.step3.blockedReason'`.
  - **Etapa 4** exige **`Etapa 1 === 'concluida' && Etapa 2 === 'concluida'`**. Caso contrário, resolve para `bloqueada` (a **Etapa 3 é opcional por desenho** e nunca bloqueia a avaliação da Etapa 4, apenas aplica a política de aviso/confirmação).
- Todas as decisões registram explicitamente `StepDecision[]` com respostas **`Sim`** ou **`Não`**.

---

## Seção B — Inventário Real de Sinais (`StepperSignals`)

| Sinal | Origem Real | Papel na Máquina de Estados |
|---|---|---|
| `activeCharacter`, `isRiggingActive`, `autoImportProgressActive` | `src/App.tsx` | Estado do personagem ativo, wizard de rig (`dots → skeleton → bound`) e progresso de auto-sanitização. |
| `glbLoading`, `glbLoadError` | `Viewport3D.tsx` → `App.tsx` (`onGlbLoadStateChange`) | Estado em tempo real do carregamento Three.js do GLB na viewport. |
| `modelImportError` | `src/App.tsx` (`handleAddCharacterFile` / `handleAutoRigAndPreview`) | Falha na leitura local ou sanitização do modelo 3D. |
| `actionConfirmedForModel`, `activeClip`, `timelineSourceMode`, `tracks`, `strips` | `src/App.tsx` | Garante ação intencional confirmada e clipe/strip NLA ativa em trilha não mutada. |
| `isImportingAnimation`, `animImportError` | `src/App.tsx` | Importação assíncrona e validação estrita de arquivos `.bvh` / animações. |
| `isGeneratingMotion`, `motionGenError` | `Modals.tsx` / `motionGenClient.ts` → `App.tsx` | Estado e erros tipados da geração IA MotionGen (`OFFLINE`, `TIMEOUT`, `CANCELLED`, `INVALID_BVH`, `JOB_FAILED`). |
| `hasAdjustEdits`, `isDeformationValidating`, `deformationTestStatus`, `lastDeformationRevision` | `deformationSuite.ts` / `Viewport3D.tsx` → `App.tsx` | Execução e resultado dos 12 testes de deformação vinculados à revisão em que rodaram. |
| `isExporting`, `lastExportError`, `lastExportValidation`, `lastExportKind`, `lastValidatedExportRevision` | `studioExporter.ts` / `Viewport3D.tsx` → `App.tsx` | Resultado da validação pré/pós-exportação (`verifyExportedGlbIntegrity`) e diferenciação entre `'animated'` e `'rest-pose'`. |
| `revision`, `committedRevision` | `src/engine/revisionHistory.ts` (`UndoRedoStackState`) | Versão monotônica atual da cena vs. versão de referência dos últimos testes/exportação. |
| `confirmFailedExport` | `src/App.tsx` / `TopBar.tsx` | Confirmação explícita do usuário para exportar mesmo quando a Etapa 3 atual está em `falhou`. |

---

## Seção C — Regras Detalhadas por Etapa

### Etapa 1 — `1. Modelo`
1. `modelImportError !== null || glbLoadError !== null` → **`erro`**
2. `autoImportProgressActive || glbLoading || isRiggingActive || charNeedsRig` → **`em_andamento`**
   - Onde `charNeedsRig` é verdadeiro se `activeCharacter.status === 'NEEDS RIGGING'` ou `(!hasSkeleton && rigStage !== 'bound')`.
3. `activeCharacter.status === 'READY' && activeCharacter.hasSkeleton === true` → **`concluida`**
   - **Caminho Rápido Pré-Rigado:** Modelos que já chegam com esqueleto válido recebem `status = 'READY'`, `hasSkeleton = true`, `rigStage = 'bound'` diretamente após `sanitizeAndPreloadModel()`, concluindo a Etapa 1 sem passar pelo wizard manual.
   - **Caminho Manual (`Dots → Rig`):** Modelos sem esqueleto iniciam `NEEDS RIGGING` e avançam em `LeftColumn.tsx` pelas etapas `dots → skeleton → bound` (`onBindAndWear` em `src/App.tsx`).
   - Conclusão da Etapa 1 habilita **`canExportRestPose = true`**.
4. Caso contrário (`!activeCharacter`) → **`pendente`**.

### Etapa 2 — `2. Ação`
1. `etapa1 !== 'concluida'` → **`bloqueada`**
2. `animImportError !== null || motionGenError !== null` → **`erro`**
3. `isImportingAnimation || isGeneratingMotion` → **`em_andamento`**
4. `actionConfirmedForModel && (timelineSourceMode === 'strips' ? hasActiveUnmutedStrip : Boolean(activeClip))` → **`concluida`**
   - Habilita **`canExportAnimated = true`** (sujeito à política de exportação abaixo).
5. Caso contrário → **`pendente`**.

### Etapa 3 — `3. Ajuste (Opcional)`
1. `etapa1 !== 'concluida' || etapa2 !== 'concluida'` → **`bloqueada`**
2. `isDeformationValidating === true` → **`em_andamento`**
3. `deformationTestStatus === 'idle' && lastDeformationRevision === null` → **`opcional`** (nunca rodou ainda)
4. `revision !== committedRevision || (lastDeformationRevision !== null && lastDeformationRevision !== revision)` → **`desatualizada`**
5. `deformationTestStatus === 'passed'` → **`passou`**
6. Caso contrário (`deformationTestStatus === 'failed'` na revisão atual) → **`falhou`**

### Etapa 4 — `4. Exportar`
1. `etapa1 !== 'concluida' || etapa2 !== 'concluida'` → **`bloqueada`**
   - Nota: Se o usuário já exportou apenas o modelo em **Rest Pose** (`lastExportKind === 'rest-pose'`) na revisão atual enquanto `Etapa 1 === 'concluida'`, o menu Download preserva esse status sem concluir falsamente o fluxo animado.
2. `isExporting === true` → **`em_andamento`**
3. Na revisão atual, `lastExportError !== null || lastExportValidation?.valid === false` → **`erro`**
4. Na revisão atual, `lastExportValidation?.valid === true && lastExportKind === 'animated'` → **`concluida`**
5. Caso contrário → **`pendente`** (exibindo indicador de re-exportação pendente quando `hasPendingReexport === true`).

---

## Seção D — Política de Exportação e Semântica de Revisão / Undo-Redo

### Política de Exportação
| Condição | `canExportRestPose` | `canExportAnimated` | Comportamento na UI (`TopBar.tsx`) |
|---|---|---|---|
| `Etapa 1 !== 'concluida'` | `false` | `false` | Tudo bloqueado. |
| `Etapa 1 === 'concluida'` e `Etapa 2 !== 'concluida'` | `true` | `false` | Botão **Rest Pose** livre; botões animados bloqueados. |
| `Etapa 3 === 'falhou'` e `!confirmFailedExport` | `true` | `false` (`blocked_failed_needs_confirm`) | Bloqueia download animado até corrigir ou confirmar explicitamente no painel de aviso. |
| `Etapa 3` em `opcional` / `desatualizada` / `em_andamento` | `true` | `true` (`warn_optional_or_outdated`) | Exibe banner de aviso contextual com botão **"Continuar mesmo assim"**. |
| `Etapa 3 === 'passou'` ou falha confirmada pelo usuário | `true` | `true` (`allowed`) | Exportação direta seguida de verificação pós-GLB e `ExportReportModal`. |

### Semântica de `revision` vs. `committedRevision` (FASE 2)
- **`revision`** (`UndoRedoStackState.revisionState.revision`): incrementa `+1` de forma estritamente monotônica em **toda** alteração confirmada (edição de keyframes, strips NLA, layers, sliders Adjust, rig/IK, troca de clipe/personagem) **e também em `Undo` / `Redo`**. Nunca diminui.
- **`committedRevision`**: só é atualizado para `revision` por `commitRevisionForDeformationTests()` ou `commitRevisionForExport()` após execução real e válida da suíte de 12 testes ou da exportação verificada.
- **Consequência de Undo/Redo:** ao desfazer ou refazer, `revision` supera `committedRevision`, invalidando testes (`desatualizada`) e exportações anteriores (`hasPendingReexport = true`) e resetando `confirmFailedExport = false`.
