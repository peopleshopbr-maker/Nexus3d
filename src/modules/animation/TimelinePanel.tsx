import React, { useState } from 'react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { UnifiedTimeline } from '../../components/timeline/UnifiedTimeline';
import type { TimelineViewMode, PlaySettings } from '../../types/studio';

/**
 * Timeline inferior do shell Nexus (aba `Animação` / `LabActions`).
 *
 * Monta o `UnifiedTimeline` real ligado ao `projectStore` (revisão monotônica,
 * undo/redo, keyframes) — substitui o `TimelineDock` do LabActions, que dependia
 * do estado interno do App Lab removido na F2. Não cria estado de animação
 * paralelo: tudo lê/escreve a store única.
 */
export interface TimelinePanelProps {
  /** Fonte dos dados: `theatre` = timeline do Motion Studio. */
  sourceMode?: 'clip' | 'strips' | 'theatre';
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({ sourceMode = 'theatre' }) => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const timelineFrame = useProjectStore(s => s.timelineFrame);
  const isPlayingTimeline = useProjectStore(s => s.isPlayingTimeline);
  const autoKeyEnabled = useProjectStore(s => s.autoKeyEnabled);
  const timelineExpanded = useProjectStore(s => s.timelineExpanded);
  const undoStack = useProjectStore(s => s.undoStack);
  const redoStack = useProjectStore(s => s.redoStack);

  const setAnimationFrame = useProjectStore(s => s.setAnimationFrame);
  const setTimelinePlaying = useProjectStore(s => s.setTimelinePlaying);
  const setAutoKeyEnabled = useProjectStore(s => s.setAutoKeyEnabled);
  const setTimelineExpanded = useProjectStore(s => s.setTimelineExpanded);
  const setAnimationConfig = useProjectStore(s => s.setAnimationConfig);
  const clearObjectKeyframes = useProjectStore(s => s.clearObjectKeyframes);
  const undo = useProjectStore(s => s.undo);
  const redo = useProjectStore(s => s.redo);

  const [viewMode, setViewMode] = useState<TimelineViewMode>('strips');
  const [height, setHeight] = useState(260);
  const [playSettings, setPlaySettings] = useState<PlaySettings>({
    loop: true,
    followCurrentFrame: true,
    speed: 1,
    mirror: false,
    reverse: false,
    reverseOrigin: false,
    inPlaceX: false,
    inPlaceY: false,
    inPlaceZ: false,
    inPlaceYaw: false,
    frameByFrame: false,
  });

  const anim = scene.animation || {
    fps: 24,
    startFrame: 1,
    endFrame: 120,
    currentFrame: 1,
    keyframes: [],
  };

  return (
    <div
      className="flex-1 min-w-0 min-h-0 border-l border-[#263140] bg-[#0C0F14] flex flex-col overflow-hidden"
      data-testid="timeline-panel"
      data-timeline-source={sourceMode}
    >
      <UnifiedTimeline
        height={height}
        onResizeHeight={setHeight}
        expanded={timelineExpanded}
        onToggleExpanded={() => setTimelineExpanded(!timelineExpanded)}
        viewMode={viewMode}
        onSetViewMode={setViewMode}
        timelineSourceMode={sourceMode}
        onSetTimelineSourceMode={() => {
          /* fonte fixa no shell: o Motion Studio usa a timeline da store */
        }}
        currentFrame={timelineFrame}
        totalFrames={anim.endFrame}
        startFrame={anim.startFrame}
        endFrame={anim.endFrame}
        fps={anim.fps}
        isPlaying={isPlayingTimeline}
        autoKey={autoKeyEnabled}
        playSettings={playSettings}
        onSetCurrentFrame={f => setAnimationFrame(f, true)}
        onSetStartEnd={(s, e) => setAnimationConfig({ startFrame: s, endFrame: e })}
        onSetFps={fps => setAnimationConfig({ fps })}
        onTogglePlay={() => setTimelinePlaying(!isPlayingTimeline)}
        onPlayReverse={() => setAnimationFrame(anim.startFrame, true)}
        onToggleAutoKey={() => setAutoKeyEnabled(!autoKeyEnabled)}
        onUpdatePlaySettings={patch => setPlaySettings(prev => ({ ...prev, ...patch }))}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={undo}
        onRedo={redo}
        onClearAllKeys={() => scene.animation?.keyframes.forEach(k => clearObjectKeyframes(k.targetId, k.boneId))}
      />
    </div>
  );
};
