import React from 'react';
import { Play, Pause, SkipBack, ChevronLeft, ChevronRight } from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { MoGraphC4DPanel } from '../../components/MoGraphC4DPanel';
import { DEFAULT_MOGRAPH_CLONER, type MoGraphClonerConfig } from '../../engine/mographEngine';
import { Viewport3D } from '../viewport/Viewport3D';
import { TimelinePanel } from '../animation/TimelinePanel';
import { ErrorBoundary } from '../../components/ui';

export const LabActionsSpace: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const mographConfig: MoGraphClonerConfig = {
    ...DEFAULT_MOGRAPH_CLONER,
    ...scene.mographConfig,
  };

  const timelineFrame = useProjectStore(s => s.timelineFrame);
  const isPlayingTimeline = useProjectStore(s => s.isPlayingTimeline);
  const setTimelinePlaying = useProjectStore(s => s.setTimelinePlaying);
  const setAnimationFrame = useProjectStore(s => s.setAnimationFrame);

  const anim = scene.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
  const fps = anim.fps || 24;
  const startFrame = anim.startFrame ?? 1;
  const endFrame = anim.endFrame ?? 120;
  const timeSeconds = ((timelineFrame - startFrame) / fps).toFixed(2);

  const onUpdateMographConfig = useProjectStore(s => s.updateMographConfig);
  const resetMographConfig = useProjectStore(s => s.resetMographConfig);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);

  const onQuickRenderVideo = (durationSeconds: number) => {
    mutateActiveScene(s => {
      if (!s.mographConfig) {
        s.mographConfig = DEFAULT_MOGRAPH_CLONER;
      }
      s.mographConfig = { ...s.mographConfig, visible: true };
    });
    const videoExport = useProjectStore.getState().captureViewportFn;
    if (videoExport) {
      videoExport({ mode: 'material', width: 1920, height: 1080 });
    }
  };

  const isRenderingVideo = false;

  const handleScrub = (nextFrame: number) => {
    if (isPlayingTimeline) {
      setTimelinePlaying(false);
    }
    setAnimationFrame(nextFrame);
  };

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden bg-[#0C0F14]">
      {/* Coluna Esquerda: Viewport 3D ao vivo + Barra de Timeline */}
      <div className="flex-1 min-w-0 min-h-0 relative flex flex-col">
        <div className="flex-1 min-h-0 relative flex flex-col">
          <ErrorBoundary name="LabActionsViewport">
            <Viewport3D isPt />
          </ErrorBoundary>
        </div>

        {/* Timeline completa da store (substitui a antiga barra de scrub
            compacta): Strips / Graph / Dope Sheet em `UnifiedTimeline`. */}
        <TimelinePanel sourceMode="strips" />
      </div>

      {/* Coluna Direita: Painel MoGraph C4D */}
      <aside className="w-[440px] xl:w-[480px] shrink-0 min-h-0 border-l border-[#263140] bg-[#0C0F14] overflow-y-auto">
        <MoGraphC4DPanel
          clonerConfig={mographConfig}
          onUpdateClonerConfig={onUpdateMographConfig}
          onResetCloner={resetMographConfig}
          onQuickRenderVideo={onQuickRenderVideo}
          isRenderingVideo={isRenderingVideo}
        />
      </aside>
    </div>
  );
};
