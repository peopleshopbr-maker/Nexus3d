# Pendências Registradas (Execução em Fases Posteriores)

> Este documento registra achados e pré-requisitos obrigatórios que **não** devem ser alterados durante a Fase 2.

---

## 1. Botão `"Back to the view"` / Scene 2D Map sob o `TopBar` (Fase 5/6)

- **Achado:** O overlay `Scene 2D Map` em `src/components/Viewport3D.tsx:1912` utiliza `z-30` dentro do container da viewport (`z-0`), fazendo com que o `TopBar` (`z-40`) cubra o botão `"Back to the view"` no topo do overlay e intercepte cliques sobre ele.
- **Fase alvo:** **Fase 5/6** (Viewport / Camadas de empilhamento / Z-index).
- **Regra atual:** **Não corrigir agora** (registrado apenas para rastreamento).

---

## 2. Expansão Obrigatória do Baseline Visual (Antes da Fase 3c)

- **Pré-requisito:** Antes de iniciar a **Fase 3c**, acrescentar ao baseline (`scripts/visualBaseline.ts` e `tests/visual-baseline/snapshots/`) as capturas abaixo e validar 2 execuções consecutivas dentro da tolerância:
  1. Editor expandido da timeline: modo `Strips`
  2. Editor expandido da timeline: modo `Graph`
  3. Editor expandido da timeline: modo `Keys`
  4. Painel esquerdo (`LeftColumn`): aba `Outliner`
  5. Painel direito (`RightColumn`): aba `Library`
- **Fase alvo:** **Pré-Fase 3c**.

---

## 3. Protocolo de Rollback e Alterações de Layout

- **Rollback completo de uma fase:** nunca usar `<ultimo_commit>..HEAD` (intervalo vazio). Usar o intervalo inclusivo a partir do pai do primeiro commit da fase: `git revert <primeiro-commit-da-fase>^..HEAD` (ex.: `git revert 6d5b2da^..HEAD` no histórico original da Fase 2).
- **Mudanças de layout fora do escopo:** qualquer ajuste de layout colateral (como ajuste de quebra de linha no cabeçalho do `Outliner` após adicionar badge) deve ser sinalizado ao usuário antes de prosseguir.

