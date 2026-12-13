# Pendências Registradas (Execução em Fases Posteriores)

> Este documento registra achados e pré-requisitos obrigatórios que **não** devem ser alterados durante a Fase 2.

---

## 1. Botão `"Back to the view"` / Scene 2D Map sob o `TopBar` (Fase 5/6)

- **Achado:** O overlay `Scene 2D Map` em `src/components/Viewport3D.tsx:1912` utiliza `z-30` dentro do container da viewport (`z-0`), fazendo com que o `TopBar` (`z-40`) cubra o botão `"Back to the view"` no topo do overlay e intercepte cliques sobre ele.
- **Fase alvo:** **Fase 5/6** (Viewport / Camadas de empilhamento / Z-index).
- **Regra atual:** **Não corrigir agora** (registrado apenas para rastreamento).

---

## 2. Baseline Visual F7 — concluído (2026-12-13)

- A matriz legada (stepper, `LeftColumn`/`RightColumn` e modais descontinuados) foi substituída por 27 capturas da UI real pós-unificação: nove workspaces, Outliner/Properties/MixieChat/Preferências/menu do projeto, vistas da viewport, seis temas e três modos de timeline.
- `npm run visual:baseline`: duas capturas determinísticas consecutivas, **27/27 PASS, 0 diffs**; só após a comparação os snapshots e `baseline-manifest.json` foram atualizados.
- `npm run visual:verify`: **27/27 PASS, 0 diffs** contra o baseline recém-gerado.
- O runner usa Chromium instalado, URL/porta explícita e `visual-baseline-work/` para os temporários; nenhum screenshot de debug fica no diretório oficial.
- Ficam removidas como requisitos as antigas capturas de `LeftColumn`/`RightColumn` e o stepper `SETUP/ANIMATE/BROWSE/SCENE`; cobertura equivalente está nos painéis e workspaces atuais.
- **Fase alvo:** F7 — concluída.

---

## 3. Protocolo de Rollback e Alterações de Layout

- **Rollback completo de uma fase:** nunca usar `<ultimo_commit>..HEAD` (intervalo vazio). Usar o intervalo inclusivo a partir do pai do primeiro commit da fase: `git revert <primeiro-commit-da-fase>^..HEAD` (ex.: `git revert 6d5b2da^..HEAD` no histórico original da Fase 2).
- **Mudanças de layout fora do escopo:** qualquer ajuste de layout colateral (como ajuste de quebra de linha no cabeçalho do `Outliner` após adicionar badge) deve ser sinalizado ao usuário antes de prosseguir.

---

## 4. Resolvido na F1 (2026-12-12)

- `functions/api/*` sem tipos: resolvido com `@cloudflare/workers-types` (devDependency) + `types` no `tsconfig.json` raiz e `functions/tsconfig.json` dedicado. `tsc -p functions` e `tsc` raiz: 0 erros.
- Ferramentas de rig do agente (`validateHumanoidRig`, `mergeCharacterPartsForRig`): **implementadas** em `riggingEngine`, `threeMeshBuilder`, `store/types` e `projectStore` — a alternativa de desativar a ferramenta foi descartada porque o contrato já estava especificado pelo teste `tests/characterRigPipeline.test.ts` (18/18, `npm run test:rig`).

## 5. Pendências abertas registradas na F1

- **Licença do web app:** a `LICENSE` GPL-3.0 na raiz era do fork Blender e foi movida para `blender-overlay/`. O repo web está temporariamente sem arquivo de licença — decisão jurídica do proprietário (não inventar licença em código).
- **`bun.lock` obsoleto:** mantido na raiz, mas a fonte da verdade é o `package-lock.json` (`npm ci`). Remover ou regenerar o `bun.lock` quando o Bun deixar de ser usado.
- **Baseline visual:** resolvido na F7 (2026-12-13); 27 snapshots atuais no shell Nexus, repetibilidade e `visual:verify` em 0 diffs. Ver §2.
- **`blender-overlay/.gitmodules`:** preservado como registro histórico do fork; dentro do web repo não tem efeito (submodules só são lidos da raiz).

