import type { I18nKey } from '../i18n/types';
import type {
  AnimationClipDef,
  CharacterAsset,
  TimelineStrip,
  TimelineTrack,
} from '../types/studio';

export type StepGeneralStatus =
  | 'bloqueada'
  | 'pendente'
  | 'em_andamento'
  | 'erro'
  | 'concluida';

export type Step3Status =
  | 'bloqueada'
  | 'em_andamento'
  | 'opcional'
  | 'passou'
  | 'falhou'
  | 'desatualizada';

export type StepStatus = StepGeneralStatus | Step3Status;

export type DecisionAnswer = 'Sim' | 'Não';

export interface StepDecision {
  question: string;
  answer: DecisionAnswer;
}

export type AnimatedExportPolicy =
  | 'blocked'
  | 'blocked_failed_needs_confirm'
  | 'warn_optional_or_outdated'
  | 'allowed';

export interface StepItemState {
  step: 1 | 2 | 3 | 4;
  titleKey: I18nKey;
  status: StepStatus;
  statusTextKey: I18nKey;
  detailKey?: I18nKey;
  blockedReasonKey?: I18nKey;
  isOptional?: boolean;
  decisions: StepDecision[];
}

export interface StepperSignals {
  activeCharacter: CharacterAsset | undefined | null;
  isRiggingActive: boolean;
  autoImportProgressActive: boolean;
  glbLoading: boolean;
  glbLoadError: string | null;
  modelImportError: string | null;

  actionConfirmedForModel: boolean;
  activeClip: AnimationClipDef | undefined | null;
  timelineSourceMode: 'clip' | 'strips';
  tracks: TimelineTrack[];
  strips: TimelineStrip[];
  isImportingAnimation: boolean;
  animImportError: string | null;
  isGeneratingMotion?: boolean;
  motionGenError?: string | null;

  hasAdjustEdits: boolean;
  isDeformationValidating: boolean;
  deformationTestStatus: 'idle' | 'passed' | 'failed';
  lastDeformationRevision: number | null;

  isExporting: boolean;
  lastExportError: string | null;
  lastExportValidation: { valid: boolean } | null;
  lastExportKind: 'animated' | 'rest-pose' | null;
  lastValidatedExportRevision: number | null;

  /** Revisão atual da cena/edições. */
  revision: number;
  /** Revisão confirmada usada como referência de validação de testes/exportação. */
  committedRevision: number;
  /** Confirmação explícita do usuário para exportar mesmo com falha na Etapa 3. */
  confirmFailedExport?: boolean;
}

export interface DerivedStepperState {
  steps: [StepItemState, StepItemState, StepItemState, StepItemState];
  activeStep: 1 | 2 | 3 | 4;
  canExportRestPose: boolean;
  canExportAnimated: boolean;
  animatedExportPolicy: AnimatedExportPolicy;
  exportPolicyMessageKey?: I18nKey;
  requiresWarningContinue: boolean;
  requiresFailureConfirmation: boolean;
  hasPendingReexport: boolean;
}

/**
 * Pure deterministic stepper state derivation.
 * Regra de bloqueio: Etapa N só é avaliada se a Etapa N-1 requerida estiver 'concluida'
 * (Etapa 4 exige Etapa 2 concluída, pois a Etapa 3 é opcional por desenho).
 */
export function deriveStepperState(signals: StepperSignals): DerivedStepperState {
  const {
    activeCharacter,
    isRiggingActive,
    autoImportProgressActive,
    glbLoading,
    glbLoadError,
    modelImportError,
    actionConfirmedForModel,
    activeClip,
    timelineSourceMode,
    tracks,
    strips,
    isImportingAnimation,
    animImportError,
    isGeneratingMotion = false,
    motionGenError = null,
    isDeformationValidating,
    deformationTestStatus,
    lastDeformationRevision,
    isExporting,
    lastExportError,
    lastExportValidation,
    lastExportKind,
    lastValidatedExportRevision,
    revision,
    committedRevision,
    confirmFailedExport = false,
  } = signals;

  // =========================================================================
  // Step 1: 1. Modelo
  // =========================================================================
  let step1: StepItemState;
  const step1Decisions: StepDecision[] = [];
  const hasModelError = modelImportError !== null || glbLoadError !== null;
  const charNeedsRig =
    Boolean(activeCharacter) &&
    (activeCharacter!.status === 'NEEDS RIGGING' ||
      (!activeCharacter!.hasSkeleton && activeCharacter!.rigStage !== 'bound'));
  const isModelWorking =
    autoImportProgressActive || glbLoading || isRiggingActive || charNeedsRig;
  const isModelReady =
    Boolean(activeCharacter) &&
    activeCharacter!.status === 'READY' &&
    activeCharacter!.hasSkeleton === true;

  step1Decisions.push({
    question: 'Erro de importação ou GLB?',
    answer: hasModelError ? 'Sim' : 'Não',
  });

  if (hasModelError) {
    step1 = {
      step: 1,
      titleKey: 'stepper.step1.title',
      status: 'erro',
      statusTextKey: 'stepper.state.error',
      decisions: step1Decisions,
    };
  } else {
    step1Decisions.push({
      question: 'Carregando ou rigging ativo?',
      answer: isModelWorking ? 'Sim' : 'Não',
    });

    if (isModelWorking) {
      step1 = {
        step: 1,
        titleKey: 'stepper.step1.title',
        status: 'em_andamento',
        statusTextKey: 'stepper.state.inProgress',
        decisions: step1Decisions,
      };
    } else {
      step1Decisions.push({
        question: 'Personagem READY com esqueleto (hasSkeleton)?',
        answer: isModelReady ? 'Sim' : 'Não',
      });

      if (isModelReady) {
        step1 = {
          step: 1,
          titleKey: 'stepper.step1.title',
          status: 'concluida',
          statusTextKey: 'stepper.state.completed',
          detailKey: activeCharacter!.builtIn
            ? 'stepper.step1.demoModel'
            : 'stepper.step1.skeletonDetected',
          decisions: step1Decisions,
        };
      } else {
        step1 = {
          step: 1,
          titleKey: 'stepper.step1.title',
          status: 'pendente',
          statusTextKey: 'stepper.state.pending',
          decisions: step1Decisions,
        };
      }
    }
  }

  // =========================================================================
  // Step 2: 2. Ação (só avaliada se Etapa 1 === 'concluida')
  // =========================================================================
  let step2: StepItemState;
  const step2Decisions: StepDecision[] = [];
  const step1Done = step1.status === 'concluida';
  const hasActiveUnmutedStrip = strips.some(
    (s) => !tracks.find((tr) => tr.id === s.trackId)?.muted,
  );
  const hasValidActionTarget =
    timelineSourceMode === 'strips' ? hasActiveUnmutedStrip : Boolean(activeClip);

  step2Decisions.push({
    question: 'Etapa 1 concluída?',
    answer: step1Done ? 'Sim' : 'Não',
  });

  if (!step1Done) {
    step2 = {
      step: 2,
      titleKey: 'stepper.step2.title',
      status: 'bloqueada',
      statusTextKey: 'stepper.state.blocked',
      blockedReasonKey: 'stepper.step2.blockedReason',
      decisions: step2Decisions,
    };
  } else {
    const hasActionError = animImportError !== null || motionGenError !== null;
    step2Decisions.push({
      question: 'Erro de BVH ou geração IA?',
      answer: hasActionError ? 'Sim' : 'Não',
    });

    if (hasActionError) {
      step2 = {
        step: 2,
        titleKey: 'stepper.step2.title',
        status: 'erro',
        statusTextKey: 'stepper.state.error',
        decisions: step2Decisions,
      };
    } else {
      const isActionWorking = isImportingAnimation || isGeneratingMotion;
      step2Decisions.push({
        question: 'Importando BVH ou gerando IA?',
        answer: isActionWorking ? 'Sim' : 'Não',
      });

      if (isActionWorking) {
        step2 = {
          step: 2,
          titleKey: 'stepper.step2.title',
          status: 'em_andamento',
          statusTextKey: 'stepper.state.inProgress',
          decisions: step2Decisions,
        };
      } else {
        const isActionReady = actionConfirmedForModel && hasValidActionTarget;
        step2Decisions.push({
          question: 'Ação confirmada e clipe ou strip ativa?',
          answer: isActionReady ? 'Sim' : 'Não',
        });

        if (isActionReady) {
          step2 = {
            step: 2,
            titleKey: 'stepper.step2.title',
            status: 'concluida',
            statusTextKey: 'stepper.state.completed',
            detailKey: 'stepper.step2.compatibilityNote',
            decisions: step2Decisions,
          };
        } else {
          step2 = {
            step: 2,
            titleKey: 'stepper.step2.title',
            status: 'pendente',
            statusTextKey: 'stepper.state.pending',
            detailKey: 'stepper.step2.compatibilityNote',
            decisions: step2Decisions,
          };
        }
      }
    }
  }

  // =========================================================================
  // Step 3: 3. Ajuste (Opcional por desenho; só avaliada se Etapa 2 === 'concluida')
  // =========================================================================
  let step3: StepItemState;
  const step3Decisions: StepDecision[] = [];
  const step1And2Done = step1.status === 'concluida' && step2.status === 'concluida';

  step3Decisions.push({
    question: 'Etapa 2 concluída?',
    answer: step1And2Done ? 'Sim' : 'Não',
  });

  if (!step1And2Done) {
    step3 = {
      step: 3,
      titleKey: 'stepper.step3.title',
      status: 'bloqueada',
      statusTextKey: 'stepper.state.blocked',
      blockedReasonKey: 'stepper.step3.blockedReason',
      isOptional: true,
      decisions: step3Decisions,
    };
  } else {
    step3Decisions.push({
      question: 'Testes de deformação em execução?',
      answer: isDeformationValidating ? 'Sim' : 'Não',
    });

    if (isDeformationValidating) {
      step3 = {
        step: 3,
        titleKey: 'stepper.step3.title',
        status: 'em_andamento',
        statusTextKey: 'stepper.state.inProgress',
        isOptional: true,
        decisions: step3Decisions,
      };
    } else {
      const hasNeverRunTests =
        deformationTestStatus === 'idle' && lastDeformationRevision === null;
      step3Decisions.push({
        question: 'Testes já foram executados ao menos uma vez?',
        answer: hasNeverRunTests ? 'Não' : 'Sim',
      });

      if (hasNeverRunTests) {
        step3 = {
          step: 3,
          titleKey: 'stepper.step3.title',
          status: 'opcional',
          statusTextKey: 'stepper.state.optional',
          isOptional: true,
          decisions: step3Decisions,
        };
      } else {
        const isRevisionCurrent =
          revision === committedRevision &&
          (lastDeformationRevision === null || lastDeformationRevision === revision);
        step3Decisions.push({
          question: 'Revisão atual igual à revisão dos testes (revision === committedRevision)?',
          answer: isRevisionCurrent ? 'Sim' : 'Não',
        });

        if (!isRevisionCurrent) {
          step3 = {
            step: 3,
            titleKey: 'stepper.step3.title',
            status: 'desatualizada',
            statusTextKey: 'stepper.state.outdated',
            isOptional: true,
            decisions: step3Decisions,
          };
        } else {
          const allPassed = deformationTestStatus === 'passed';
          step3Decisions.push({
            question: 'Todos os testes válidos passaram?',
            answer: allPassed ? 'Sim' : 'Não',
          });

          if (allPassed) {
            step3 = {
              step: 3,
              titleKey: 'stepper.step3.title',
              status: 'passou',
              statusTextKey: 'stepper.state.passed',
              isOptional: true,
              decisions: step3Decisions,
            };
          } else {
            step3 = {
              step: 3,
              titleKey: 'stepper.step3.title',
              status: 'falhou',
              statusTextKey: 'stepper.state.failed',
              isOptional: true,
              decisions: step3Decisions,
            };
          }
        }
      }
    }
  }

  // =========================================================================
  // Step 4: 4. Exportar (requer Etapa 2 concluída; Etapa 3 é opcional)
  // =========================================================================
  let step4: StepItemState;
  const step4Decisions: StepDecision[] = [];
  const restPoseRevisionMatch =
    revision === committedRevision &&
    lastValidatedExportRevision !== null &&
    lastValidatedExportRevision === revision;
  const exportRevisionMatch =
    revision === committedRevision &&
    lastValidatedExportRevision !== null &&
    lastValidatedExportRevision === revision;
  const hasPendingReexport =
    lastValidatedExportRevision !== null &&
    (lastValidatedExportRevision !== revision || revision !== committedRevision);

  step4Decisions.push({
    question: 'Etapa 1 e Etapa 2 concluídas?',
    answer: step1And2Done ? 'Sim' : 'Não',
  });

  if (!step1And2Done) {
    step4 = {
      step: 4,
      titleKey: 'stepper.step4.title',
      status: 'bloqueada',
      statusTextKey: 'stepper.state.blocked',
      blockedReasonKey:
        step1.status !== 'concluida'
          ? 'stepper.step4.blockedNoModel'
          : 'stepper.step4.blockedNoAction',
      detailKey:
        lastExportKind === 'rest-pose' && restPoseRevisionMatch
          ? 'stepper.step4.restPoseDone'
          : undefined,
      decisions: step4Decisions,
    };
  } else {
    step4Decisions.push({
      question: 'Exportação em andamento?',
      answer: isExporting ? 'Sim' : 'Não',
    });

    if (isExporting) {
      step4 = {
        step: 4,
        titleKey: 'stepper.step4.title',
        status: 'em_andamento',
        statusTextKey: 'stepper.state.inProgress',
        decisions: step4Decisions,
      };
    } else {
      const hasExportError =
        exportRevisionMatch &&
        (lastExportError !== null ||
          (lastExportValidation !== null && lastExportValidation.valid === false));

      step4Decisions.push({
        question: 'Erro ou validação reprovada na exportação atual?',
        answer: hasExportError ? 'Sim' : 'Não',
      });

      if (hasExportError) {
        step4 = {
          step: 4,
          titleKey: 'stepper.step4.title',
          status: 'erro',
          statusTextKey: 'stepper.state.error',
          decisions: step4Decisions,
        };
      } else {
        const isAnimatedExportDone =
          exportRevisionMatch &&
          lastExportValidation?.valid === true &&
          lastExportKind === 'animated';

        step4Decisions.push({
          question: 'Exportação animada validada para a revisão atual?',
          answer: isAnimatedExportDone ? 'Sim' : 'Não',
        });

        if (isAnimatedExportDone) {
          step4 = {
            step: 4,
            titleKey: 'stepper.step4.title',
            status: 'concluida',
            statusTextKey: 'stepper.state.completed',
            decisions: step4Decisions,
          };
        } else {
          step4 = {
            step: 4,
            titleKey: 'stepper.step4.title',
            status: 'pendente',
            statusTextKey: 'stepper.state.pending',
            detailKey:
              lastExportKind === 'rest-pose' && exportRevisionMatch
                ? 'stepper.step4.restPoseDone'
                : hasPendingReexport
                  ? 'stepper.step4.pendingReexport'
                  : undefined,
            decisions: step4Decisions,
          };
        }
      }
    }
  }

  // =========================================================================
  // Export Policy (Regra 7)
  // =========================================================================
  const canExportRestPose = step1.status === 'concluida';
  let animatedExportPolicy: AnimatedExportPolicy = 'blocked';
  let canExportAnimated = false;
  let exportPolicyMessageKey: I18nKey | undefined;
  let requiresWarningContinue = false;
  let requiresFailureConfirmation = false;

  if (!step1And2Done) {
    animatedExportPolicy = 'blocked';
    canExportAnimated = false;
    exportPolicyMessageKey =
      step1.status !== 'concluida'
        ? 'stepper.step4.blockedNoModel'
        : 'stepper.step4.blockedNoAction';
  } else if (step3.status === 'falhou') {
    requiresFailureConfirmation = true;
    if (confirmFailedExport) {
      animatedExportPolicy = 'allowed';
      canExportAnimated = true;
    } else {
      animatedExportPolicy = 'blocked_failed_needs_confirm';
      canExportAnimated = false;
      exportPolicyMessageKey = 'stepper.step4.blockedFailedTests';
    }
  } else if (
    step3.status === 'opcional' ||
    step3.status === 'desatualizada' ||
    step3.status === 'em_andamento'
  ) {
    animatedExportPolicy = 'warn_optional_or_outdated';
    canExportAnimated = true;
    requiresWarningContinue = true;
    exportPolicyMessageKey =
      step3.status === 'desatualizada'
        ? 'stepper.step4.warnOutdated'
        : 'stepper.step4.warnOptional';
  } else {
    animatedExportPolicy = 'allowed';
    canExportAnimated = true;
  }

  let activeStep: 1 | 2 | 3 | 4 = 1;
  if (step1.status !== 'concluida') {
    activeStep = 1;
  } else if (step2.status !== 'concluida') {
    activeStep = 2;
  } else if (
    step4.status === 'concluida' ||
    step4.status === 'em_andamento' ||
    step4.status === 'erro'
  ) {
    activeStep = 4;
  } else if (
    step3.status === 'em_andamento' ||
    step3.status === 'falhou' ||
    step3.status === 'desatualizada'
  ) {
    activeStep = 3;
  } else {
    activeStep = 3;
  }

  return {
    steps: [step1, step2, step3, step4],
    activeStep,
    canExportRestPose,
    canExportAnimated,
    animatedExportPolicy,
    exportPolicyMessageKey,
    requiresWarningContinue,
    requiresFailureConfirmation,
    hasPendingReexport,
  };
}
