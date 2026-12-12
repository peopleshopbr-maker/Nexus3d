import type { I18nKey, StudioLocale } from './types';

export const DEFAULT_LOCALE: StudioLocale = 'pt-BR';

export const TRANSLATIONS: Record<StudioLocale, Record<I18nKey, string>> = {
  'pt-BR': {
    // Badges & Honest State Labels
    'badge.comingSoon': 'Em breve',
    'badge.experimental': 'Experimental',
    'badge.unverified': 'Não verificado',
    // Theatre-like Motion Studio
    'theatre.tab': 'Animação',
    'theatre.title': 'Motion Studio',
    'theatre.autokey': 'Auto-Key',
    'theatre.play': 'Reproduzir',
    'theatre.pause': 'Pausar',
    'theatre.loop': 'Loop',
    'theatre.stepBack': 'Frame anterior',
    'theatre.stepForward': 'Próximo frame',
    'theatre.exportJson': 'Exportar JSON',
    'theatre.importJson': 'Importar JSON',
    'theatre.dopeSheet': 'Dope Sheet',
    'theatre.graphEditor': 'Graph Editor',
    'theatre.easing': 'Suavização',
    'theatre.toggleKey': 'Alternar keyframe no frame atual',
    'theatre.removeKey': 'Remover keyframe',
    'theatre.noObjectSelected': 'Nenhum objeto selecionado',
    'theatre.objects': 'Objetos da sequência',
    'theatre.frame': 'Frame',
    'theatre.rangeIn': 'In',
    'theatre.rangeOut': 'Out',
    'honest.libraryFolder.button': 'Escolher pasta…',
    'honest.libraryFolder.desc': 'Pasta local indisponível nesta versão',
    'honest.libraryFolder.tooltip':
      'Em breve: seleção e backup automático em pasta local não estão disponíveis nesta versão.',
    'honest.offline.button': 'Cache offline',
    'honest.offline.tooltip':
      'Em breve: cache offline persistente do estúdio e da biblioteca não está disponível nesta versão.',
    'honest.fbxFormat.tooltip':
      'Experimental: exportação FBX binária não disponível nesta versão. Este modo gera apenas um pacote JSON (.fbx.json).',
    'honest.fbxDownload.button': 'Download (.fbx.json · Experimental)',
    'honest.fbxDownload.tooltip':
      'Exportação FBX binária não disponível nesta versão; baixa arquivo JSON experimental (.fbx.json).',
    'honest.rigFingers.tooltip':
      'Em breve: a contagem de dedos do rig automático ainda não altera o solver nesta versão.',
    'honest.rigMirror.tooltip':
      'Em breve: espelhamento automático de pontos esquerdo/direito não está disponível nesta versão.',
    'honest.rigCloth.tooltip':
      'Em breve: marcação de tecido e acessórios (Cloth & Props) não altera a exportação nesta versão.',
    'honest.rigEnvelopes.tooltip':
      'Em breve: visualização de envelopes de deformação na viewport não está disponível nesta versão.',
    'honest.outlinerFingers.tooltip':
      'Em breve: hierarquia interativa de dedos não está disponível nesta versão.',
    'honest.outlinerFingers.placeholder': 'Sub-ossos de dedos (em breve)',
    'honest.pickerHand.tooltip':
      'Experimental: seletor detalhado de dedos não disponível nesta versão; seleciona apenas a mão (hand_l / hand_r).',
    'honest.pickerHand.note':
      'Seletor de falanges em breve — selecione apenas a mão abaixo.',
    'honest.shotPip.checkboxTooltip':
      'Em breve: janela Picture-in-Picture com renderização secundária da câmera não está disponível nesta versão.',
    'honest.shotPip.cardNote': 'Prévia secundária indisponível nesta versão',
    'honest.shotPip.cardTooltip':
      'Experimental: a câmera secundária em janela PIP não renderiza uma segunda cena nesta versão.',
    'honest.shareLink.button': 'Copiar link da página',
    'honest.shareLink.tooltip':
      'Copia o endereço atual da página (não inclui o estado serializado da cena).',
    'honest.shareLink.toast': 'Link da página copiado',
    'honest.graphChannel.tooltip': 'Rótulo de seção: eixo/canal do keyframe selecionado',
    'honest.graphKey.tooltip': 'Rótulo de seção: propriedades Frame e Value do keyframe',
    'honest.graphPivot.tooltip':
      'Em breve: transformação de curvas por modo de pivô no Graph Editor não está disponível nesta versão.',

    // Preferences & Language
    'prefs.language.title': '10. Idioma / Language',
    'prefs.language.desc': 'Idioma dos rótulos, avisos e fluxo do estúdio',
    'prefs.language.ptBR': 'Português (BR)',
    'prefs.language.en': 'English',
    'prefs.theme.studioLight': 'Studio Light',

    // TopBar & Unified Import
    'topbar.import.label': 'Importar',
    'topbar.import.tooltip':
      'Ponto único de importação: personagens 3D, animações, nova ação e geração IA',
    'topbar.import.autoRig': 'Auto-Rig / Smart Import',
    'topbar.import.autoRigDesc': 'Detecta .glb, .fbx, .obj, .hdr, .zip',
    'topbar.import.rigged': 'Personagem já rigado',
    'topbar.import.riggedDesc': 'Mantém o esqueleto original',
    'topbar.import.unrigged': 'Modelo sem rig',
    'topbar.import.unriggedDesc': 'Abre marcadores de rig aqui',
    'topbar.import.animation': 'Importar animação (.bvh / .glb / .json)',
    'topbar.import.animationDesc': 'Adiciona clipe à aba Meus clipes',
    'topbar.import.newAnimation': 'Nova animação',
    'topbar.import.newAnimationDesc': 'Cria clipe vazio ou a partir da pose atual',
    'topbar.import.aiMotion': 'Gerar movimento (MotionBricks IA)',
    'topbar.import.aiMotionDesc': 'In-betweening pose a pose & Smart Primitives (SOMA 30)',
    'topbar.exportAgain': 'Exportar Novamente',
    'topbar.download.restPoseDone': 'Rest Pose exportada ✓',

    // Stepper
    'stepper.step1.title': '1. Modelo',
    'stepper.step2.title': '2. Ação',
    'stepper.step3.title': '3. Ajuste (Opcional)',
    'stepper.step4.title': '4. Exportar',
    'stepper.state.error': 'Erro',
    'stepper.state.inProgress': 'Em andamento',
    'stepper.state.completed': 'Concluída',
    'stepper.state.blocked': 'Bloqueada',
    'stepper.state.pending': 'Pendente',
    'stepper.state.optional': 'Opcional',
    'stepper.state.passed': 'Passou',
    'stepper.state.failed': 'Falhou',
    'stepper.state.outdated': 'Desatualizada',
    'stepper.step1.skeletonDetected': 'Esqueleto detectado',
    'stepper.step1.demoModel': 'Modelo de demonstração',
    'stepper.step2.blockedReason':
      'Conclua a etapa 1. Modelo (personagem READY com esqueleto) para habilitar ações.',
    'stepper.step2.compatibilityNote': 'Compatibilidade clipe × esqueleto: não verificada',
    'stepper.step3.blockedReason':
      'Conclua 1. Modelo e 2. Ação para habilitar ajustes opcionais.',
    'stepper.step4.blockedNoModel': 'Conclua 1. Modelo antes de exportar.',
    'stepper.step4.blockedNoAction':
      'Selecione ou aplique uma ação na Etapa 2 para exportar com animação. (Para exportar apenas o modelo estático, use Exportar Rest Pose no menu Download.)',
    'stepper.step4.blockedFailedTests':
      'Último teste de deformação da revisão atual falhou. Corrija os ajustes ou confirme explicitamente abaixo para liberar a exportação.',
    'stepper.step4.warnOptional':
      'Aviso: os testes de deformação (Etapa 3) não foram executados nesta revisão.',
    'stepper.step4.warnOutdated':
      'Aviso: os testes de deformação (Etapa 3) estão desatualizados após alterações recentes.',
    'stepper.step4.continueWithWarning': 'Continuar mesmo assim',
    'stepper.step4.goToStep3': 'Ir para Etapa 3',
    'stepper.step4.confirmFailedExport': 'Confirmar exportação mesmo com falha nos testes',
    'stepper.step4.restPoseDone': 'Exportado (rest pose)',
    'stepper.step4.pendingReexport': 'Alterações pendentes de nova exportação',

    // MotionBricks AI Panel & Modal
    'motion.cta.panelButton': 'Gerar movimento (IA)',
    'motion.cta.panelTooltip':
      'MotionBricks (NVIDIA aberto · Apache-2.0 / Open Model): gera transições pose a pose, Idle/Walk/Jog/Run e estilos SOMA-30.',
    'motion.cta.transitionButton': 'Gerar transição entre clipes (IA)',
    'motion.badge.experimental': 'Experimental',
    'motion.badge.somaCompatible': 'SOMA compatível',
    'motion.badge.somaPartial': 'SOMA parcial',
    'motion.badge.somaIncompatible': 'Esqueleto incompatível',
    'motion.badge.unverified': 'Não verificado',
    'motion.status.online': 'Serviço local MotionBricks conectado',
    'motion.status.offline': 'Serviço local offline (localhost:8000)',
    'motion.status.checking': 'Verificando serviço MotionBricks…',
    'motion.disabled.offline':
      'Inicie o serviço local MotionBricks (services/motion-gen) para habilitar a geração.',
    'motion.disabled.nonHumanoid':
      'MotionBricks cobre apenas humanoides bípedes (SOMA-30 / Unitree G1), não quadrúpedes ou criaturas.',
    'motion.disabled.incompatibleSkeleton':
      'Esqueleto atual incompatível com mapeamento mínimo SOMA-30.',
    'motion.modal.title': 'Gerar Movimento · MotionBricks (SOMA-30)',
    'motion.modal.subtitle':
      'Modelo generativo latente em tempo real (Apache-2.0 · NVIDIA Open Model Agreement)',
    'motion.modal.modeInbetween': 'Transição Pose → Pose (In-betweening)',
    'motion.modal.modeStyle': 'Locomoção & Estilo (Smart Primitives)',
    'motion.modal.presetLabel': 'Comportamento / Primitiva',
    'motion.modal.styleLabel': 'Estilo de movimento',
    'motion.modal.promptLabel': 'Descrição ou intenção de movimento',
    'motion.modal.promptPlaceholder':
      'Ex.: Transição de agachado (Crouch Idle) para golpe rápido (Punch Jab) com passo à frente...',
    'motion.modal.durationLabel': 'Duração (s)',
    'motion.modal.seedLabel': 'Seed',
    'motion.modal.samplesLabel': 'Variações',
    'motion.modal.modelLabel': 'Modelo / Backend',
    'motion.modal.targetPoseLabel': 'Pose / Clipe de destino',
    'motion.modal.bridgeClipsNote':
      'Usa a pose atual do personagem (4 frames de contexto a 30 fps) até a pose alvo escolhida.',
    'motion.modal.generate': 'Gerar com MotionBricks',
    'motion.modal.generating': 'Gerando movimento…',
    'motion.modal.cancel': 'Cancelar',
    'motion.modal.close': 'Fechar',
    'motion.modal.previewPlay': 'Prévia na viewport',
    'motion.modal.addToMyClips': 'Adicionar a Meus clipes',
    'motion.modal.applyToCharacter': 'Aplicar ao personagem',
    'motion.modal.compatibilityTitle': 'Compatibilidade SOMA-30 × Rig ativo',
    'motion.modal.missingBones': 'Ossos ausentes',
    'motion.modal.errorAction':
      'Verifique se o servidor local MotionBricks está em execução na porta 8000 e tente novamente.',
    'motion.modal.humanoidOnlyNotice':
      'Suporta apenas esqueletos humanoides (SOMA-30 e Unitree G1). Quadrúpedes e criaturas não são suportados.',
    'motion.modal.openSourceNotice':
      'Código Apache-2.0 + Pesos NVIDIA Open Model Agreement (sem dependência fechada).',
    'motion.retarget.title': 'Revisar Mapeamento de Ossos (SOMA → Rig)',
    'motion.retarget.subtitle':
      'Confiança de retargeting abaixo do ideal. Ajuste ossos não mapeados antes de confirmar.',
    'motion.retarget.targetRig': 'Esqueleto de destino detectado',
    'motion.retarget.confidence': 'Confiança do mapeamento',
    'motion.retarget.lowConfidenceWarn':
      'Baixa confiança ou ossos centrais ausentes detectados. Revise os pares abaixo.',
    'motion.retarget.unmappedTitle': 'Juntas de origem sem mapeamento automático',
    'motion.retarget.confirm': 'Confirmar Retarget',
    'motion.retarget.cancel': 'Cancelar',
    'pipeline.error.dismiss': 'Fechar alerta',
    'export.checklist.title': 'Checklist Pré-Exportação',
    'export.checklist.scale': 'Escala',
    'export.checklist.axis': 'Eixo',
    'export.checklist.fps': 'FPS',
    'export.checklist.bones': 'Ossos',
    'export.preserveOriginalScale': 'Restaurar altura original do modelo',
    'export.multiFormat.title': 'Exportação Múltipla (Seleção)',
    'export.multiFormat.action': 'Exportar Formatos Selecionados',
    'export.report.title': 'Relatório Final de Exportação',
    'export.report.subtitle': 'Verificação de integridade pós-exportação e metadados da cena',
    'export.report.verifyOk': 'Reimportação GLB verificada com sucesso',
    'export.report.verifyFail': 'Falha na verificação pós-exportação',
    'export.report.helperClean': 'Cena de edição preservada (0 helpers vazados, escala restaurada)',
    'export.report.helperMutated': 'Atenção: alteração detectada na hierarquia de helpers',
    'export.report.copyJson': 'Copiar JSON do Relatório',
    'export.report.copied': 'Copiado ✓',
    'export.report.close': 'Fechar',
    // LabActions Studio (sub-tabs)
    'lab.tab.model': 'Modelo',
    'lab.tab.action': 'Ação',
    'lab.tab.adjust': 'Ajuste',
    'lab.tab.export': 'Exportar',
    // Unified Timeline
    'timeline.stepBack': 'Início',
    'timeline.stepBackOne': 'Frame anterior',
    'timeline.stepForwardOne': 'Próximo frame',
    'timeline.stepForward': 'Fim',
    'timeline.loop': 'Loop',
    'timeline.rangeIn': 'In',
    'timeline.rangeOut': 'Out',
    'timeline.strips': 'Strips',
    'timeline.graph': 'Graph',
    'timeline.keys': 'Keys',
    'timeline.theatre': 'Theatre',
    'timeline.autoKey': 'Auto-Key',
    'timeline.clearKeys': 'Limpar chaves',
    'timeline.tracks': 'Trilhas',
    'timeline.noTracks': 'Nenhuma trilha — selecione um objeto',
    'timeline.interpolation': 'Interpolação',
    'timeline.bezier': 'Bézier',
    'timeline.linear': 'Linear',
    'timeline.constant': 'Constante',
  },
  en: {
    // Badges & Honest State Labels
    'badge.comingSoon': 'Coming soon',
    'badge.experimental': 'Experimental',
    'badge.unverified': 'Unverified',
    // Theatre-like Motion Studio
    'theatre.tab': 'Animation',
    'theatre.title': 'Motion Studio',
    'theatre.autokey': 'Auto-Key',
    'theatre.play': 'Play',
    'theatre.pause': 'Pause',
    'theatre.loop': 'Loop',
    'theatre.stepBack': 'Previous frame',
    'theatre.stepForward': 'Next frame',
    'theatre.exportJson': 'Export JSON',
    'theatre.importJson': 'Import JSON',
    'theatre.dopeSheet': 'Dope Sheet',
    'theatre.graphEditor': 'Graph Editor',
    'theatre.easing': 'Easing',
    'theatre.toggleKey': 'Toggle keyframe at current frame',
    'theatre.removeKey': 'Remove keyframe',
    'theatre.noObjectSelected': 'No object selected',
    'theatre.objects': 'Sequence objects',
    'theatre.frame': 'Frame',
    'theatre.rangeIn': 'In',
    'theatre.rangeOut': 'Out',
    // LabActions Studio (sub-tabs)
    'lab.tab.model': 'Model',
    'lab.tab.action': 'Action',
    'lab.tab.adjust': 'Adjust',
    'lab.tab.export': 'Export',
    // Unified Timeline
    'timeline.stepBack': 'First frame',
    'timeline.stepBackOne': 'Previous frame',
    'timeline.stepForwardOne': 'Next frame',
    'timeline.stepForward': 'Last frame',
    'timeline.loop': 'Loop',
    'timeline.rangeIn': 'In',
    'timeline.rangeOut': 'Out',
    'timeline.strips': 'Strips',
    'timeline.graph': 'Graph',
    'timeline.keys': 'Keys',
    'timeline.theatre': 'Theatre',
    'timeline.autoKey': 'Auto-Key',
    'timeline.clearKeys': 'Clear keys',
    'timeline.tracks': 'Tracks',
    'timeline.noTracks': 'No tracks — select an object',
    'timeline.interpolation': 'Interpolation',
    'timeline.bezier': 'Bézier',
    'timeline.linear': 'Linear',
    'timeline.constant': 'Constant',
    'honest.libraryFolder.button': 'Choose a folder…',
    'honest.libraryFolder.desc': 'Local folder sync is not available in this version',
    'honest.libraryFolder.tooltip':
      'Coming soon: choosing and syncing a local computer folder is not available in this version.',
    'honest.offline.button': 'Offline cache',
    'honest.offline.tooltip':
      'Coming soon: persistent offline caching for the studio and library is not available in this version.',
    'honest.fbxFormat.tooltip':
      'Experimental: binary FBX export is not available in this version. This mode exports a JSON take package (.fbx.json) only.',
    'honest.fbxDownload.button': 'Download (.fbx.json · Experimental)',
    'honest.fbxDownload.tooltip':
      'Binary FBX export is not available in this version; downloads an experimental JSON package (.fbx.json).',
    'honest.rigFingers.tooltip':
      'Coming soon: rig finger-count preset does not affect the solver in this version.',
    'honest.rigMirror.tooltip':
      'Coming soon: automatic left/right dot mirroring is not available in this version.',
    'honest.rigCloth.tooltip':
      'Coming soon: Cloth & Props tagging does not alter rigging or export in this version.',
    'honest.rigEnvelopes.tooltip':
      'Coming soon: deformation envelope overlay is not available in this version.',
    'honest.outlinerFingers.tooltip':
      'Coming soon: interactive finger bone sub-hierarchy is not available in this version.',
    'honest.outlinerFingers.placeholder': 'Finger sub-bones (coming soon)',
    'honest.pickerHand.tooltip':
      'Experimental: per-finger picker is not available in this version; selects the hand bone only.',
    'honest.pickerHand.note':
      'Individual finger picker coming soon — select the hand bone below.',
    'honest.shotPip.checkboxTooltip':
      'Coming soon: secondary camera render in Picture-in-Picture is not available in this version.',
    'honest.shotPip.cardNote': 'Secondary camera preview unavailable in this version',
    'honest.shotPip.cardTooltip':
      'Experimental: Shot PIP does not render a secondary live viewport in this version.',
    'honest.shareLink.button': 'Copy page link',
    'honest.shareLink.tooltip':
      'Copies the current page URL (does not serialize scene state).',
    'honest.shareLink.toast': 'Page link copied',
    'honest.graphChannel.tooltip': 'Section label: selected keyframe channel',
    'honest.graphKey.tooltip': 'Section label: selected keyframe Frame and Value',
    'honest.graphPivot.tooltip':
      'Coming soon: Graph Editor curve transform pivot modes are not available in this version.',

    // Preferences & Language
    'prefs.language.title': '10. Language / Idioma',
    'prefs.language.desc': 'Studio interface and pipeline status language',
    'prefs.language.ptBR': 'Português (BR)',
    'prefs.language.en': 'English',
    'prefs.theme.studioLight': 'Studio Light',

    // TopBar & Unified Import
    'topbar.import.label': 'Import',
    'topbar.import.tooltip':
      'Single import hub: 3D characters, animations, new clip, and AI motion generation',
    'topbar.import.autoRig': 'Auto-Rig / Smart Import',
    'topbar.import.autoRigDesc': 'Detects .glb, .fbx, .obj, .hdr, .zip',
    'topbar.import.rigged': 'Rigged character',
    'topbar.import.riggedDesc': 'Keeps original skeleton hierarchy',
    'topbar.import.unrigged': 'Unrigged model',
    'topbar.import.unriggedDesc': 'Opens rig placement dots here',
    'topbar.import.animation': 'Import animation (.bvh / .glb / .json)',
    'topbar.import.animationDesc': 'Adds clip to My Clips',
    'topbar.import.newAnimation': 'New animation',
    'topbar.import.newAnimationDesc': 'Create blank clip or from current screen pose',
    'topbar.import.aiMotion': 'Generate motion (MotionBricks AI)',
    'topbar.import.aiMotionDesc': 'Pose-to-pose inbetweening & Smart Primitives (SOMA 30)',
    'topbar.exportAgain': 'Export Again',
    'topbar.download.restPoseDone': 'Rest Pose exported ✓',

    // Stepper
    'stepper.step1.title': '1. Model',
    'stepper.step2.title': '2. Action',
    'stepper.step3.title': '3. Adjust (Optional)',
    'stepper.step4.title': '4. Export',
    'stepper.state.error': 'Error',
    'stepper.state.inProgress': 'In progress',
    'stepper.state.completed': 'Completed',
    'stepper.state.blocked': 'Blocked',
    'stepper.state.pending': 'Pending',
    'stepper.state.optional': 'Optional',
    'stepper.state.passed': 'Passed',
    'stepper.state.failed': 'Failed',
    'stepper.state.outdated': 'Outdated',
    'stepper.step1.skeletonDetected': 'Skeleton detected',
    'stepper.step1.demoModel': 'Demo model',
    'stepper.step2.blockedReason':
      'Complete 1. Model (READY character with skeleton) to enable actions.',
    'stepper.step2.compatibilityNote': 'Clip × skeleton compatibility: unverified',
    'stepper.step3.blockedReason':
      'Complete 1. Model and 2. Action to enable optional adjustments.',
    'stepper.step4.blockedNoModel': 'Complete 1. Model before exporting.',
    'stepper.step4.blockedNoAction':
      'Select or apply an action in Step 2 to export with animation. (To export static rest pose only, use Character only in Download.)',
    'stepper.step4.blockedFailedTests':
      'Latest deformation test for this revision failed. Fix adjustments or explicitly confirm below to unlock export.',
    'stepper.step4.warnOptional':
      'Warning: deformation tests (Step 3) have not been run for this revision.',
    'stepper.step4.warnOutdated':
      'Warning: Step 3 deformation tests are outdated after recent edits.',
    'stepper.step4.continueWithWarning': 'Continue anyway',
    'stepper.step4.goToStep3': 'Go to Step 3',
    'stepper.step4.confirmFailedExport': 'Confirm export despite failed tests',
    'stepper.step4.restPoseDone': 'Exported (rest pose)',
    'stepper.step4.pendingReexport': 'Changes pending re-export',

    // MotionBricks AI Panel & Modal
    'motion.cta.panelButton': 'Generate motion (AI)',
    'motion.cta.panelTooltip':
      'MotionBricks (NVIDIA open-source · Apache-2.0 / Open Model): real-time pose-to-pose transitions, Idle/Walk/Jog/Run, and SOMA-30 styles.',
    'motion.cta.transitionButton': 'Generate clip transition (AI)',
    'motion.badge.experimental': 'Experimental',
    'motion.badge.somaCompatible': 'SOMA compatible',
    'motion.badge.somaPartial': 'SOMA partial',
    'motion.badge.somaIncompatible': 'Incompatible skeleton',
    'motion.badge.unverified': 'Unverified',
    'motion.status.online': 'Local MotionBricks service connected',
    'motion.status.offline': 'Local service offline (localhost:8000)',
    'motion.status.checking': 'Checking MotionBricks service…',
    'motion.disabled.offline':
      'Start the local MotionBricks service (services/motion-gen) to enable generation.',
    'motion.disabled.nonHumanoid':
      'MotionBricks supports bipedal humanoids only (SOMA-30 / Unitree G1), not quadrupeds or creatures.',
    'motion.disabled.incompatibleSkeleton':
      'Current rig is incompatible with minimum SOMA-30 joint mapping.',
    'motion.modal.title': 'Generate Motion · MotionBricks (SOMA-30)',
    'motion.modal.subtitle':
      'Real-time modular latent generative model (Apache-2.0 · NVIDIA Open Model Agreement)',
    'motion.modal.modeInbetween': 'Pose → Pose Transition (In-betweening)',
    'motion.modal.modeStyle': 'Locomotion & Style (Smart Primitives)',
    'motion.modal.presetLabel': 'Behavior / Smart Primitive',
    'motion.modal.styleLabel': 'Motion style',
    'motion.modal.promptLabel': 'Motion description or goal intent',
    'motion.modal.promptPlaceholder':
      'E.g., Smooth transition from Crouch Idle into quick Punch Jab with forward step...',
    'motion.modal.durationLabel': 'Duration (s)',
    'motion.modal.seedLabel': 'Seed',
    'motion.modal.samplesLabel': 'Samples',
    'motion.modal.modelLabel': 'Model / Backend',
    'motion.modal.targetPoseLabel': 'Target pose / destination clip',
    'motion.modal.bridgeClipsNote':
      'Uses the current character pose (4 context frames @ 30 fps) toward the selected target pose.',
    'motion.modal.generate': 'Generate with MotionBricks',
    'motion.modal.generating': 'Generating motion…',
    'motion.modal.cancel': 'Cancel',
    'motion.modal.close': 'Close',
    'motion.modal.previewPlay': 'Preview in viewport',
    'motion.modal.addToMyClips': 'Add to My Clips',
    'motion.modal.applyToCharacter': 'Apply to character',
    'motion.modal.compatibilityTitle': 'SOMA-30 × Active Rig Compatibility',
    'motion.modal.missingBones': 'Missing bones',
    'motion.modal.errorAction':
      'Verify that the local MotionBricks server is running on port 8000 and retry.',
    'motion.modal.humanoidOnlyNotice':
      'Supports humanoid skeletons only (SOMA-30 and Unitree G1). Quadrupeds and creatures are not supported.',
    'motion.modal.openSourceNotice':
      'Apache-2.0 code + NVIDIA Open Model Agreement weights (no gated third-party weights).',
    'motion.retarget.title': 'Review Bone Mapping (SOMA → Rig)',
    'motion.retarget.subtitle':
      'Retargeting confidence is low. Review or remap unmapped source joints before applying.',
    'motion.retarget.targetRig': 'Detected target rig',
    'motion.retarget.confidence': 'Mapping confidence',
    'motion.retarget.lowConfidenceWarn':
      'Low mapping confidence or missing core joints detected. Review the pairs below.',
    'motion.retarget.unmappedTitle': 'Unmapped source joints',
    'motion.retarget.confirm': 'Confirm Retarget',
    'motion.retarget.cancel': 'Cancel',
    'pipeline.error.dismiss': 'Dismiss alert',
    'export.checklist.title': 'Pre-Export Checklist',
    'export.checklist.scale': 'Scale',
    'export.checklist.axis': 'Axis',
    'export.checklist.fps': 'FPS',
    'export.checklist.bones': 'Bones',
    'export.preserveOriginalScale': 'Restore original model height',
    'export.multiFormat.title': 'Multi-Format Batch Selection',
    'export.multiFormat.action': 'Export Selected Formats',
    'export.report.title': 'Final Export Report',
    'export.report.subtitle': 'Post-export integrity check and scene metadata',
    'export.report.verifyOk': 'GLB re-import integrity verified',
    'export.report.verifyFail': 'Post-export verification failed',
    'export.report.helperClean': 'Live scene untouched (0 helper leaks, scale restored)',
    'export.report.helperMutated': 'Warning: helper hierarchy mutation detected',
    'export.report.copyJson': 'Copy Report JSON',
    'export.report.copied': 'Copied ✓',
    'export.report.close': 'Close',
  },
};

export function translate(
  key: I18nKey,
  locale: StudioLocale = DEFAULT_LOCALE,
  vars?: Record<string, string | number>,
): string {
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS[DEFAULT_LOCALE];
  let out = dict[key] ?? TRANSLATIONS[DEFAULT_LOCALE][key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

export interface TranslationCatalog {
  prefsModal: {
    title: string;
    subtitle: string;
    interfaceTab: string;
    display: string;
    resolutionScale: string;
    lineWidth: string;
    thin: string;
    auto: string;
    thick: string;
    splashScreen: string;
    tooltips: string;
    pythonTooltips: string;
    developerExtras: string;
    editors: string;
    regionOverlap: string;
    headerPosition: string;
    top: string;
    bottom: string;
    temporaryWindows: string;
    renderIn: string;
    fileBrowser: string;
    statusBar: string;
    sceneStats: string;
    memory: string;
    vram: string;
    version: string;
    textRendering: string;
    antiAliasing: string;
    subpixel: string;
    hinting: string;
    translation: string;
    enableTranslation: string;
    language: string;
    affect: string;
    affectInterface: string;
    affectTooltips: string;
    affectNewData: string;
    menus: string;
    openOnMouseOver: string;
    topLevelDelay: string;
    submenuDelay: string;
    pieMenus: string;
    animationTimeout: string;
    tapTimeout: string;
    radius: string;
    threshold: string;
    resetDefaults: string;
    copied: string;
    copyBpy: string;
    savedNotice: string;
    savePrefs: string;
  };
}

const PREFS_CATALOG_PT: TranslationCatalog['prefsModal'] = {
  title: 'Preferências de Interface (Blender 5.3+)',
  subtitle: 'Configurações de visualização, editores e Pie Menus',
  interfaceTab: 'Interface',
  display: 'Exibição',
  resolutionScale: 'Escala da Resolução',
  lineWidth: 'Espessura de Linha',
  thin: 'Fina',
  auto: 'Auto',
  thick: 'Grossa',
  splashScreen: 'Tela Inicial (Splash)',
  tooltips: 'Dicas de Ferramentas (Tooltips)',
  pythonTooltips: 'Dicas Python (bpy)',
  developerExtras: 'Extras de Desenvolvedor',
  editors: 'Editores',
  regionOverlap: 'Sobreposição de Região',
  headerPosition: 'Posição do Cabeçalho',
  top: 'Topo',
  bottom: 'Base',
  temporaryWindows: 'Janelas Temporárias',
  renderIn: 'Renderizar em',
  fileBrowser: 'Navegador de Arquivos',
  statusBar: 'Barra de Status',
  sceneStats: 'Estatísticas da Cena',
  memory: 'Memória',
  vram: 'VRAM GPU',
  version: 'Versão Blender',
  textRendering: 'Renderização de Texto',
  antiAliasing: 'Anti-Aliasing',
  subpixel: 'Subpixel',
  hinting: 'Hinting',
  translation: 'Tradução',
  enableTranslation: 'Ativar Tradução',
  language: 'Idioma',
  affect: 'Aplicar em',
  affectInterface: 'Interface',
  affectTooltips: 'Tooltips',
  affectNewData: 'Novos Dados',
  menus: 'Menus & Pie Menus',
  openOnMouseOver: 'Abrir ao passar o mouse',
  topLevelDelay: 'Atraso Menu Principal (ms)',
  submenuDelay: 'Atraso Submenu (ms)',
  pieMenus: 'Pie Menus (Atalhos Radiais)',
  animationTimeout: 'Tempo de Animação (s)',
  tapTimeout: 'Tempo de Toque (s)',
  radius: 'Raio do Pie (px)',
  threshold: 'Limiar (px)',
  resetDefaults: 'Restaurar Padrão',
  copied: 'Script bpy Copiado ✓',
  copyBpy: 'Copiar Script bpy',
  savedNotice: 'Preferências salvas',
  savePrefs: 'Salvar Preferências',
};

const PREFS_CATALOG_EN: TranslationCatalog['prefsModal'] = {
  title: 'Interface Preferences (Blender 5.3+)',
  subtitle: 'Display, editors, translation & Pie Menus',
  interfaceTab: 'Interface',
  display: 'Display',
  resolutionScale: 'Resolution Scale',
  lineWidth: 'Line Width',
  thin: 'Thin',
  auto: 'Auto',
  thick: 'Thick',
  splashScreen: 'Splash Screen',
  tooltips: 'Tooltips',
  pythonTooltips: 'Python Tooltips',
  developerExtras: 'Developer Extras',
  editors: 'Editors',
  regionOverlap: 'Region Overlap',
  headerPosition: 'Header Position',
  top: 'Top',
  bottom: 'Bottom',
  temporaryWindows: 'Temporary Windows',
  renderIn: 'Render In',
  fileBrowser: 'File Browser',
  statusBar: 'Status Bar',
  sceneStats: 'Scene Statistics',
  memory: 'System Memory',
  vram: 'GPU VRAM',
  version: 'Blender Version',
  textRendering: 'Text Rendering',
  antiAliasing: 'Anti-Aliasing',
  subpixel: 'Subpixel Positioning',
  hinting: 'Hinting',
  translation: 'Translation',
  enableTranslation: 'Enable Translation',
  language: 'Language',
  affect: 'Affect',
  affectInterface: 'Interface',
  affectTooltips: 'Tooltips',
  affectNewData: 'New Data Names',
  menus: 'Menus & Pie Menus',
  openOnMouseOver: 'Open on Mouse Over',
  topLevelDelay: 'Top Level Delay (ms)',
  submenuDelay: 'Submenu Delay (ms)',
  pieMenus: 'Pie Menus',
  animationTimeout: 'Animation Timeout (s)',
  tapTimeout: 'Tap Timeout (s)',
  radius: 'Radius (px)',
  threshold: 'Threshold (px)',
  resetDefaults: 'Reset Defaults',
  copied: 'Copied bpy Script ✓',
  copyBpy: 'Copy bpy Script',
  savedNotice: 'Preferences saved',
  savePrefs: 'Save Preferences',
};

export function resolveCatalog(prefs?: {
  useTranslation?: boolean;
  language?: string;
}): { ui: TranslationCatalog } {
  const isEn =
    prefs?.useTranslation === false || prefs?.language === 'en_US';
  return {
    ui: {
      prefsModal: isEn ? PREFS_CATALOG_EN : PREFS_CATALOG_PT,
    },
  };
}
