import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileCheck2,
  FolderOpen,
  Keyboard,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { ALL_BONES, STUDIO_SHORTCUTS } from '../data/studioPresets';
import { useI18n } from '../i18n/I18nContext';
import {
  AnimationClipDef,
  BoneName,
  CharacterAsset,
  FinalExportReport,
  MaterialSlot,
  PreferencesState,
} from '../types/studio';
import { StudioBadge, StudioButton, StudioModal } from './ui';
import {
  motionGenClient,
  MotionGenClientError,
  RetargetMappingReport,
  retargetSomaMotionWithReport,
} from '../services/motionGenClient';

/* 1.1 Preferences Modal */
export const PreferencesModal: React.FC<{
  open: boolean;
  prefs: PreferencesState;
  onUpdate: (patch: Partial<PreferencesState>) => void;
  onClose: () => void;
}> = ({ open, prefs, onUpdate, onClose }) => {
  const { locale, setLocale, t } = useI18n();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-surface-backdrop flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-surface-elevated border border-border-modal rounded shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 bg-surface-header border-b border-border-panel flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-text-primary text-sm">
            <SlidersHorizontal className="w-4 h-4 text-accent-primary" />
            <span>Preferences</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="text-text-muted hover:text-text-strong rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto">
          <label className="flex items-center justify-between p-2 rounded bg-surface-header cursor-pointer">
            <div>
              <div className="font-semibold text-text-primary">1. Snap switches at once</div>
              <div className="text-[10px] text-text-muted">
                IK | FK snap also keys the frame before for instant switch
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.snapSwitchesAtOnce}
              onChange={() => onUpdate({ snapSwitchesAtOnce: !prefs.snapSwitchesAtOnce })}
              className="accent-accent-primary"
            />
          </label>

          <div className="flex items-center justify-between p-2 rounded bg-surface-header">
            <div>
              <div className="font-semibold text-text-primary">2. Workflow</div>
              <div className="text-[10px] text-text-muted">
                Simple (FK or IK) or Complex (IK/FK blend slider)
              </div>
            </div>
            <div className="flex gap-1">
              {(['simple', 'complex'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onUpdate({ workflow: w })}
                  className={`px-2.5 py-1 rounded capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    prefs.workflow === w
                      ? 'bg-accent-solid text-text-on-accent font-bold'
                      : 'bg-surface-control text-text-secondary'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-2 rounded bg-surface-header cursor-pointer">
            <div>
              <div className="font-semibold text-text-primary">3. Show both IK and FK while blending</div>
              <div className="text-[10px] text-text-muted">Complex workflow only</div>
            </div>
            <input
              type="checkbox"
              checked={prefs.showBothIkFk}
              onChange={() => onUpdate({ showBothIkFk: !prefs.showBothIkFk })}
              className="accent-accent-primary"
            />
          </label>

          <div className="flex items-center justify-between p-2 rounded bg-surface-header">
            <div>
              <div className="font-semibold text-text-primary">4. FK shapes</div>
              <div className="text-[10px] text-text-muted">Dots &amp; lines vs rings around bones</div>
            </div>
            <div className="flex gap-1">
              {(['simple', 'complex'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onUpdate({ fkShapes: f })}
                  className={`px-2.5 py-1 rounded capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    prefs.fkShapes === f
                      ? 'bg-accent-solid text-text-on-accent font-bold'
                      : 'bg-surface-control text-text-secondary'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-2 rounded bg-surface-header cursor-pointer">
            <div>
              <div className="font-semibold text-text-primary">5. Only the selected limb</div>
              <div className="text-[10px] text-text-muted">
                Animate › Rig shows controls for the picked limb only
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.onlySelectedLimb}
              onChange={() => onUpdate({ onlySelectedLimb: !prefs.onlySelectedLimb })}
              className="accent-accent-primary"
            />
          </label>

          <div className="flex items-center justify-between p-2 rounded bg-surface-header gap-2">
            <div>
              <div className="font-semibold text-text-primary flex items-center gap-1.5">
                <span>6. Library folder</span>
                <StudioBadge tone="warning">{t('badge.comingSoon')}</StudioBadge>
              </div>
              <div className="text-[10px] text-text-muted">
                {t('honest.libraryFolder.desc')}
              </div>
            </div>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={t('honest.libraryFolder.tooltip')}
              aria-label={t('honest.libraryFolder.tooltip')}
              className="px-2.5 py-1 rounded bg-surface-button border border-border-control text-text-muted flex items-center gap-1 opacity-60 cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <FolderOpen className="w-3.5 h-3.5 text-text-muted" />
              <span>{t('honest.libraryFolder.button')}</span>
            </button>
          </div>

          <div className="flex items-center justify-between p-2 rounded bg-surface-header gap-2">
            <div>
              <div className="font-semibold text-text-primary flex items-center gap-1.5">
                <span>7. Offline</span>
                <StudioBadge tone="warning">{t('badge.comingSoon')}</StudioBadge>
              </div>
              <div className="text-[10px] text-text-muted">
                Cache studio and animation library locally
              </div>
            </div>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={t('honest.offline.tooltip')}
              aria-label={t('honest.offline.tooltip')}
              className="px-2.5 py-1 rounded bg-surface-button border border-border-control text-text-muted opacity-60 cursor-not-allowed shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {t('honest.offline.button')}
            </button>
          </div>

          <div className="flex items-center justify-between p-2 rounded bg-surface-header">
            <div>
              <div className="font-semibold text-text-primary">8. Setup&apos;s column</div>
              <div className="text-[10px] text-text-muted">Which side holds Setup &amp; Outliner</div>
            </div>
            <div className="flex gap-1">
              {(['left', 'right'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => onUpdate({ setupColumnSide: side })}
                  className={`px-2.5 py-1 rounded capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    prefs.setupColumnSide === side
                      ? 'bg-accent-solid text-text-on-accent font-bold'
                      : 'bg-surface-control text-text-secondary'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-2 rounded bg-surface-header">
            <div>
              <div className="font-semibold text-text-primary">9. Studio Theme</div>
              <div className="text-[10px] text-text-muted">Interface color palette &amp; glass tint</div>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {(['dark', 'navy', 'midnight', 'ocean', 'forest', 'purple', 'studio-light'] as const).map((themeId) => (
                <button
                  key={themeId}
                  type="button"
                  onClick={() => onUpdate({ theme: themeId })}
                  className={`px-2 py-1 rounded-full capitalize text-[10px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    (prefs.theme ?? 'dark') === themeId
                      ? 'bg-accent-solid text-text-on-accent font-bold'
                      : 'bg-surface-control text-text-secondary hover:text-text-strong'
                  }`}
                >
                  {themeId === 'studio-light' ? t('prefs.theme.studioLight') : themeId}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-2 rounded bg-surface-header">
            <div>
              <div className="font-semibold text-text-primary">{t('prefs.language.title')}</div>
              <div className="text-[10px] text-text-muted">{t('prefs.language.desc')}</div>
            </div>
            <div className="flex gap-1 shrink-0">
              {(
                [
                  ['pt-BR', t('prefs.language.ptBR')],
                  ['en', t('prefs.language.en')],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setLocale(code);
                    onUpdate({ language: code });
                  }}
                  aria-pressed={locale === code}
                  className={`px-2.5 py-1 rounded text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    locale === code
                      ? 'bg-accent-solid text-text-on-accent font-bold'
                      : 'bg-surface-control text-text-secondary hover:text-text-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* Materials & FBX Textures Floating Window */
export const MaterialsModal: React.FC<{
  character: CharacterAsset | null;
  onUpdateMaterial: (charId: string, matId: string, patch: Partial<MaterialSlot>) => void;
  onFindTextures: (charId: string) => void;
  onResetMaterial: (charId: string) => void;
  onClose: () => void;
}> = ({ character, onUpdateMaterial, onFindTextures, onResetMaterial, onClose }) => {
  const [selectedMatId, setSelectedMatId] = useState<string | null>(null);

  if (!character) return null;
  const activeMat =
    character.materials.find((m) => m.id === selectedMatId) ?? character.materials[0];

  return (
    <div className="fixed bottom-16 left-80 z-50 w-[480px] bg-surface-elevated border border-border-modal rounded shadow-2xl text-xs overflow-hidden">
      <div className="px-3 py-2 bg-surface-header border-b border-border-panel flex items-center justify-between">
        <span className="font-semibold text-text-primary">
          Materials — {character.name}{' '}
          <span className="text-text-muted font-mono">({character.fbxSourceName ?? 'mesh'})</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close materials"
          className="text-text-muted hover:text-text-strong rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-[155px_1fr] h-80">
        <div className="border-r border-border-panel p-2 space-y-1 bg-surface-header overflow-y-auto">
          <StudioButton
            variant="accent"
            size="sm"
            onClick={() => onFindTextures(character.id)}
            className="w-full py-1.5 mb-1"
          >
            Find textures…
          </StudioButton>
          {character.materials.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMatId(m.id)}
              className={`w-full text-left px-2 py-1.5 rounded border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                activeMat?.id === m.id
                  ? 'bg-accent-primary-muted border-accent-primary/50 text-accent-primary-text'
                  : 'bg-surface-elevated border-transparent text-text-secondary'
              }`}
            >
              <div className="truncate font-medium">{m.name}</div>
              <div className="text-[9px] font-mono">
                {m.missingMaps.length > 0 ? (
                  <span className="text-status-warning-text">
                    waiting for {m.missingMaps[0]}
                  </span>
                ) : m.diffuseMapName ? (
                  <span className="text-status-success">textures ok</span>
                ) : (
                  <span className="text-text-faint">colour only</span>
                )}
              </div>
            </button>
          ))}
        </div>

        {activeMat && (
          <div className="p-3 overflow-y-auto space-y-2.5 text-text-primary">
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="text-[10px] text-text-muted block">Surface type</span>
                <select
                  value={activeMat.surfaceType}
                  onChange={(e) =>
                    onUpdateMaterial(character.id, activeMat.id, {
                      surfaceType: e.target.value as MaterialSlot['surfaceType'],
                    })
                  }
                  className="w-full mt-0.5 px-2 py-1 rounded bg-surface-input border border-border-control text-text-primary"
                >
                  <option value="opaque">Opaque</option>
                  <option value="transparent">Transparent</option>
                </select>
              </label>
              <label>
                <span className="text-[10px] text-text-muted block">Render face</span>
                <select
                  value={activeMat.renderFace}
                  onChange={(e) =>
                    onUpdateMaterial(character.id, activeMat.id, {
                      renderFace: e.target.value as MaterialSlot['renderFace'],
                    })
                  }
                  className="w-full mt-0.5 px-2 py-1 rounded bg-surface-input border border-border-control text-text-primary"
                >
                  <option value="front">Front</option>
                  <option value="back">Back</option>
                  <option value="both">Both</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-text-secondary">Base colour</span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-text-muted">
                  {activeMat.diffuseMapName || 'solid'}
                </span>
                <input
                  type="color"
                  value={activeMat.color}
                  onChange={(e) =>
                    onUpdateMaterial(character.id, activeMat.id, { color: e.target.value })
                  }
                  className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-text-secondary">Metallic</span>
                <span className="font-mono text-accent-primary-text">{activeMat.metalness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={activeMat.metalness}
                onChange={(e) =>
                  onUpdateMaterial(character.id, activeMat.id, {
                    metalness: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-text-secondary">Roughness</span>
                <span className="font-mono text-accent-primary-text">{activeMat.roughness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={activeMat.roughness}
                onChange={(e) =>
                  onUpdateMaterial(character.id, activeMat.id, {
                    roughness: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span>Emission</span>
              <input
                type="checkbox"
                checked={activeMat.emissionEnabled}
                onChange={() =>
                  onUpdateMaterial(character.id, activeMat.id, {
                    emissionEnabled: !activeMat.emissionEnabled,
                  })
                }
                className="accent-accent-primary"
              />
            </label>

            <div className="flex justify-between pt-2 border-t border-border-panel">
              <StudioButton variant="secondary" size="sm" onClick={() => onResetMaterial(character.id)}>
                Back to file&apos;s look
              </StudioButton>
              <StudioButton variant="accent" size="sm" onClick={onClose}>
                Close
              </StudioButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* New Animation Modal */
export const NewAnimationModal: React.FC<{
  open: boolean;
  onCreate: (name: string, frames: number, startMode: 'rest' | 'current') => void;
  onClose: () => void;
}> = ({ open, onCreate, onClose }) => {
  const [name, setName] = useState('My_Action_01');
  const [frames, setFrames] = useState(60);
  const [startMode, setStartMode] = useState<'rest' | 'current'>('current');

  if (!open) return null;

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      icon={<Sparkles className="w-4 h-4 text-accent-primary" />}
      title="New animation"
      closeAriaLabel="Close new animation"
    >
      <div className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span className="text-text-muted">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-surface-input border border-border-control text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-text-muted">Length (frames)</span>
          <input
            type="number"
            min={12}
            max={600}
            value={frames}
            onChange={(e) => setFrames(Number(e.target.value) || 60)}
            className="w-full px-2.5 py-1.5 rounded bg-surface-input border border-border-control text-text-primary font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />
        </label>

        <div className="space-y-1">
          <span className="text-text-muted block">Starts as</span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setStartMode('rest')}
              className={`py-1.5 rounded border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                startMode === 'rest'
                  ? 'bg-accent-primary-muted border-accent-primary text-accent-primary-text'
                  : 'bg-surface-header border-border-panel text-text-secondary'
              }`}
            >
              The rest pose
            </button>
            <button
              type="button"
              onClick={() => setStartMode('current')}
              className={`py-1.5 rounded border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                startMode === 'current'
                  ? 'bg-accent-primary-muted border-accent-primary text-accent-primary-text'
                  : 'bg-surface-header border-border-panel text-text-secondary'
              }`}
            >
              Pose on screen
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <StudioButton variant="ghost" size="md" onClick={onClose}>
            Cancel
          </StudioButton>
          <StudioButton
            variant="primary"
            size="md"
            onClick={() => {
              onCreate(name.trim() || 'Untitled_Anim', frames, startMode);
              onClose();
            }}
          >
            Create
          </StudioButton>
        </div>
      </div>
    </StudioModal>
  );
};

/* 8. Shortcuts Modal */
export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  const categories = Array.from(new Set(STUDIO_SHORTCUTS.map((s) => s.category)));

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      icon={<Keyboard className="w-4 h-4 text-accent-primary" />}
      title="Keyboard Shortcuts"
      closeAriaLabel="Close keyboard shortcuts"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {categories.map((cat) => (
          <div key={cat} className="space-y-1.5">
            <div className="text-[11px] font-semibold text-accent-primary-text border-b border-border-panel pb-1">
              {cat}
            </div>
            {STUDIO_SHORTCUTS.filter((s) => s.category === cat).map((item) => (
              <div key={item.keys} className="flex items-center justify-between gap-2 py-0.5">
                <span className="text-text-secondary">{item.action}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-surface-header border border-border-control font-mono text-[10px] text-status-warning-text whitespace-nowrap">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
    </StudioModal>
  );
};

/* 9. MotionBricks AI Generation Modal (FASE 5) */
export const MotionGenModal: React.FC<{
  open: boolean;
  activeCharacter: CharacterAsset;
  onStartGenerating: () => void;
  onError: (message: string | null) => void;
  onGeneratedClip: (clip: AnimationClipDef) => void;
  onNeedsBoneReview: (payload: {
    rawBvh: string;
    report: RetargetMappingReport;
    prompt: string;
  }) => void;
  onClose: () => void;
}> = ({
  open,
  activeCharacter,
  onStartGenerating,
  onError,
  onGeneratedClip,
  onNeedsBoneReview,
  onClose,
}) => {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState('Crouch idle transition to fast punch jab');
  const [durationSeconds, setDurationSeconds] = useState(3);
  const [seed, setSeed] = useState(42);
  const [healthStatus, setHealthStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const checkService = async () => {
    setHealthStatus('checking');
    const res = await motionGenClient.checkHealth();
    setHealthStatus(res.status === 'offline' ? 'offline' : 'online');
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    void checkService();
    return () => {
      abortRef.current?.abort();
    };
  }, [open]);

  if (!open) return null;

  const handleGenerate = async () => {
    setErrorMsg(null);
    setProgress(5);
    setProgressStage('health-check');
    setGenerating(true);
    onStartGenerating();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await motionGenClient.generateMotionClip({
        request: {
          prompt: prompt.trim() || 'Humanoid idle to walk transition',
          durationSeconds,
          seed,
          numSamples: 1,
          model: 'MotionBricks-SOMA30',
        },
        targetCharacter: activeCharacter,
        signal: controller.signal,
        onProgress: (pct, stage) => {
          setProgress(pct);
          setProgressStage(stage);
        },
      });

      setGenerating(false);
      onError(null);

      if (result.report.lowConfidence && result.rawBvh) {
        onNeedsBoneReview({
          rawBvh: result.rawBvh,
          report: result.report,
          prompt: prompt.trim(),
        });
        onClose();
        return;
      }

      onGeneratedClip(result.clip);
      onClose();
    } catch (err) {
      setGenerating(false);
      if (err instanceof MotionGenClientError && err.code === 'CANCELLED') {
        onError(null);
        setErrorMsg(err.message);
        return;
      }
      const msg = err instanceof Error ? err.message : 'Falha na geração MotionBricks.';
      setErrorMsg(msg);
      onError(msg);
    }
  };

  const handleCancelGeneration = () => {
    abortRef.current?.abort();
    setGenerating(false);
    onError(null);
  };

  return (
    <StudioModal
      open={open}
      onClose={() => {
        if (generating) handleCancelGeneration();
        onClose();
      }}
      maxWidthClass="max-w-lg"
      icon={<Sparkles className="w-4 h-4 text-accent-primary" />}
      title={t('motion.modal.title')}
      closeAriaLabel={t('motion.modal.close')}
    >
      <div className="space-y-3 text-xs">
        <div className="text-[11px] text-text-muted">{t('motion.modal.subtitle')}</div>

        {/* Service health badge */}
        <div className="flex items-center justify-between px-3 py-2 rounded bg-surface-header border border-border-panel">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                healthStatus === 'online'
                  ? 'bg-emerald-400'
                  : healthStatus === 'checking'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-red-400'
              }`}
            />
            <span className="font-medium text-text-primary">
              {healthStatus === 'online'
                ? t('motion.status.online')
                : healthStatus === 'checking'
                  ? t('motion.status.checking')
                  : `${t('motion.status.offline')} (${motionGenClient.getBaseUrl()})`}
            </span>
          </div>
          <button
            type="button"
            onClick={checkService}
            disabled={generating}
            className="px-2 py-0.5 rounded bg-surface-button hover:bg-surface-hover text-text-secondary flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Verificar</span>
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-text-muted">{t('motion.modal.promptLabel')}</span>
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('motion.modal.promptPlaceholder')}
            className="w-full px-2.5 py-1.5 rounded bg-surface-input border border-border-control text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-text-muted">{t('motion.modal.durationLabel')}</span>
            <input
              type="number"
              min={1}
              max={12}
              step={0.5}
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value) || 3)}
              className="w-full px-2.5 py-1.5 rounded bg-surface-input border border-border-control text-text-primary font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-text-muted">{t('motion.modal.seedLabel')}</span>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 42)}
              className="w-full px-2.5 py-1.5 rounded bg-surface-input border border-border-control text-text-primary font-mono"
            />
          </label>
        </div>

        <div className="px-2.5 py-1.5 rounded bg-surface-header border border-border-panel text-[10px] text-text-secondary space-y-0.5">
          <div>{t('motion.modal.humanoidOnlyNotice')}</div>
          <div className="text-text-muted">{t('motion.modal.openSourceNotice')}</div>
        </div>

        {generating && (
          <div className="p-2.5 rounded bg-surface-header border border-accent-primary/40 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-accent-primary font-medium">
                <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />
                {t('motion.modal.generating')} ({progressStage || 'processing'})
              </span>
              <span className="font-mono text-text-primary">{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-recessed overflow-hidden">
              <div
                style={{ width: `${progress}%` }}
                className="h-full bg-accent-primary transition-all duration-200"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded bg-status-danger-bg border border-status-danger-border text-status-danger-text flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-snug">{errorMsg}</div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border-panel">
          {generating ? (
            <StudioButton variant="secondary" size="md" onClick={handleCancelGeneration}>
              {t('motion.modal.cancel')}
            </StudioButton>
          ) : (
            <>
              <StudioButton variant="ghost" size="md" onClick={onClose}>
                {t('motion.modal.close')}
              </StudioButton>
              <StudioButton variant="primary" size="md" onClick={handleGenerate}>
                <Sparkles className="w-3.5 h-3.5 mr-1 inline" />
                {t('motion.modal.generate')}
              </StudioButton>
            </>
          )}
        </div>
      </div>
    </StudioModal>
  );
};

/* 10. Low-Confidence Bone Mapping Review Modal (FASE 6) */
export const BoneMappingReviewModal: React.FC<{
  open: boolean;
  rawBvh: string;
  report: RetargetMappingReport | null;
  targetCharacter: CharacterAsset;
  promptLabel?: string;
  onConfirmClip: (clip: AnimationClipDef) => void;
  onCancel: () => void;
}> = ({
  open,
  rawBvh,
  report,
  targetCharacter,
  promptLabel,
  onConfirmClip,
  onCancel,
}) => {
  const { t } = useI18n();
  const [overrides, setOverrides] = useState<Record<string, BoneName>>({});

  useEffect(() => {
    setOverrides({});
  }, [rawBvh, open]);

  if (!open || !report) return null;

  const pct = Math.round(report.confidence * 100);

  return (
    <StudioModal
      open={open}
      onClose={onCancel}
      maxWidthClass="max-w-lg"
      icon={<RotateCcw className="w-4 h-4 text-status-warning" />}
      title={t('motion.retarget.title')}
      closeAriaLabel={t('motion.retarget.cancel')}
    >
      <div className="space-y-3 text-xs">
        <p className="text-text-muted">{t('motion.retarget.subtitle')}</p>

        <div className="grid grid-cols-2 gap-2 p-2.5 rounded bg-surface-header border border-border-panel">
          <div>
            <div className="text-[10px] text-text-muted">{t('motion.retarget.targetRig')}</div>
            <div className="font-semibold text-text-primary">{report.targetRigKind}</div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">{t('motion.retarget.confidence')}</div>
            <div className="font-mono font-bold text-status-warning-text">
              {pct}% ({report.matchedCoreCount}/{report.totalCoreCount} ossos)
            </div>
          </div>
        </div>

        <div className="p-2 rounded bg-status-warning-bg border border-status-warning-border text-status-warning-text text-[11px]">
          {t('motion.retarget.lowConfidenceWarn')}
        </div>

        {report.unmappedSourceBones.length > 0 && (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            <div className="text-[11px] font-semibold text-text-primary">
              {t('motion.retarget.unmappedTitle')}
            </div>
            {report.unmappedSourceBones.map((srcJoint) => (
              <div
                key={srcJoint}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-surface-header border border-border-panel"
              >
                <span className="font-mono text-text-primary truncate">{srcJoint}</span>
                <select
                  value={overrides[srcJoint] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value as BoneName | '';
                    setOverrides((prev) => {
                      const next = { ...prev };
                      if (!val) delete next[srcJoint];
                      else next[srcJoint] = val;
                      return next;
                    });
                  }}
                  className="px-2 py-1 rounded bg-surface-input border border-border-control text-text-primary text-[11px]"
                >
                  <option value="">-- Ignorar --</option>
                  {ALL_BONES.map((bone) => (
                    <option key={bone} value={bone}>
                      {bone}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border-panel">
          <StudioButton variant="ghost" size="md" onClick={onCancel}>
            {t('motion.retarget.cancel')}
          </StudioButton>
          <StudioButton
            variant="primary"
            size="md"
            onClick={() => {
              const res = retargetSomaMotionWithReport(rawBvh, targetCharacter, {
                manualOverrides: overrides,
                clipName: promptLabel ? `IA: ${promptLabel.slice(0, 28)}` : undefined,
              });
              onConfirmClip(res.clip);
            }}
          >
            {t('motion.retarget.confirm')}
          </StudioButton>
        </div>
      </div>
    </StudioModal>
  );
};

/* 11. Final Export & Verification Report Modal (FASE 7) */
export const ExportReportModal: React.FC<{
  open: boolean;
  report: FinalExportReport | null;
  onClose: () => void;
}> = ({ open, report, onClose }) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!open || !report) return null;

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      icon={<FileCheck2 className="w-4 h-4 text-status-success" />}
      title={t('export.report.title')}
      closeAriaLabel={t('export.report.close')}
    >
      <div className="space-y-3 text-xs">
        <p className="text-text-muted">{t('export.report.subtitle')}</p>

        <div className="grid grid-cols-2 gap-2 p-2.5 rounded bg-surface-header border border-border-panel">
          <div>
            <div className="text-[10px] text-text-muted">Personagem</div>
            <div className="font-semibold text-text-primary truncate">{report.characterName}</div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">Formatos</div>
            <div className="font-mono text-accent-primary-text">
              {report.formats.join(', ')}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">{t('export.checklist.axis')} / {t('export.checklist.scale')}</div>
            <div className="font-mono text-text-primary">
              {report.axis} · {report.scaleFactor}× ({report.unitLabel})
            </div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">{t('export.checklist.fps')} / {t('export.checklist.bones')}</div>
            <div className="font-mono text-text-primary truncate">
              {report.fps} fps · {report.boneConvention}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">QA Etapa 3</div>
            <div className="font-semibold uppercase text-text-primary">{report.step3QaStatus}</div>
          </div>
          <div>
            <div className="text-[10px] text-text-muted">Integridade da Cena</div>
            <div
              className={
                report.helperMutationDetected
                  ? 'text-status-danger-text font-semibold'
                  : 'text-status-success-text font-semibold'
              }
            >
              {report.helperMutationDetected
                ? t('export.report.helperMutated')
                : t('export.report.helperClean')}
            </div>
          </div>
        </div>

        {report.postExportChecks.length > 0 && (
          <div className="space-y-1.5">
            {report.postExportChecks.map((chk, idx) => (
              <div
                key={`${chk.format}-${idx}`}
                className={`p-2 rounded border flex items-start gap-2 ${
                  chk.passed
                    ? 'bg-status-success-bg border-status-success-border text-status-success-text'
                    : 'bg-status-danger-bg border-status-danger-border text-status-danger-text'
                }`}
              >
                {chk.passed ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    {chk.format}: {chk.passed ? t('export.report.verifyOk') : t('export.report.verifyFail')}
                  </div>
                  <div className="text-[10px] font-mono opacity-90">
                    Malhas: {chk.meshCount} · Skinned: {chk.skinnedMeshCount} · Ossos: {chk.boneCount} · Clipes: {chk.animationCount}
                  </div>
                  {chk.error && <div className="text-[10px]">{chk.error}</div>}
                </div>
              </div>
            ))}
          </div>
        )}

        {report.filesGenerated.length > 0 && (
          <div className="p-2 rounded bg-surface-header border border-border-panel text-[10px] font-mono text-text-secondary">
            <div className="flex items-center gap-1 text-text-muted mb-1 font-sans font-semibold">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Arquivos gerados ({report.filesGenerated.length})</span>
            </div>
            {report.filesGenerated.join(' · ')}
          </div>
        )}

        <div className="flex justify-between gap-2 pt-2 border-t border-border-panel">
          <StudioButton
            variant="secondary"
            size="md"
            onClick={() => {
              navigator.clipboard?.writeText(JSON.stringify(report, null, 2));
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Copy className="w-3.5 h-3.5 mr-1 inline" />
            {copied ? t('export.report.copied') : t('export.report.copyJson')}
          </StudioButton>
          <StudioButton variant="primary" size="md" onClick={onClose}>
            {t('export.report.close')}
          </StudioButton>
        </div>
      </div>
    </StudioModal>
  );
};
