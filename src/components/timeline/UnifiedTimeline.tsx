import React, { useMemo, useRef, useState, useCallback } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  Copy,
  Diamond,
  Film,
  HelpCircle,
  KeyRound,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Spline,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import { evaluateClipAtFrame, sampleChannelFromPose } from '../../engine/animationEngine';
import { evaluateMotionKeyframeChannel } from '../../engine/motionSceneEngine';
import { useI18n } from '../../i18n/I18nContext';
import { Button, IconButton } from '../ui';
import type { ObjectKeyframe } from '../../store/types';
import type { TimelineViewMode, PlaySettings, KeyframeItem } from '../../types/studio';

interface UnifiedTimelineProps {
  height: number;
  onResizeHeight: (h: number) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  viewMode: TimelineViewMode;
  onSetViewMode: (m: TimelineViewMode) => void;
  timelineSourceMode: 'clip' | 'strips' | 'theatre';
  onSetTimelineSourceMode: (m: 'clip' | 'strips' | 'theatre') => void;
  currentFrame: number;
  totalFrames: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  isPlaying: boolean;
  autoKey: boolean;
  playSettings: PlaySettings;
  onSetCurrentFrame: (f: number) => void;
  onSetStartEnd: (s: number, e: number) => void;
  onSetFps: (fps: number) => void;
  onTogglePlay: () => void;
  onPlayReverse: () => void;
  onToggleAutoKey: () => void;
  onUpdatePlaySettings: (patch: Partial<PlaySettings>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAllKeys: () => void;
}

export const UnifiedTimeline: React.FC<UnifiedTimelineProps> = ({
  height,
  onResizeHeight,
  expanded,
  onToggleExpanded,
  viewMode,
  onSetViewMode,
  timelineSourceMode,
  onSetTimelineSourceMode,
  currentFrame,
  totalFrames,
  startFrame,
  endFrame,
  fps,
  isPlaying,
  autoKey,
  playSettings,
  onSetCurrentFrame,
  onSetStartEnd,
  onSetFps,
  onTogglePlay,
  onPlayReverse,
  onToggleAutoKey,
  onUpdatePlaySettings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearAllKeys,
}) => {
  const { t } = useI18n();
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const selectedBoneId = useProjectStore(s => s.selectedBoneId);
  const timelineFrame = useProjectStore(s => s.timelineFrame);
  const isPlayingTimeline = useProjectStore(s => s.isPlayingTimeline);
  const timelineLoop = useProjectStore(s => s.timelineLoop);
  const autoKeyEnabled = useProjectStore(s => s.autoKeyEnabled);
  const timelineExpanded = useProjectStore(s => s.timelineExpanded);
  const motionTrailsEnabled = useProjectStore(s => s.motionTrailsEnabled);
  const footLockEnabled = useProjectStore(s => s.footLockEnabled);

  const setSelectedBoneId = useProjectStore(s => s.setSelectedBoneId);
  const setTimelinePlaying = useProjectStore(s => s.setTimelinePlaying);
  const setTimelineLoop = useProjectStore(s => s.setTimelineLoop);
  const setAutoKeyEnabled = useProjectStore(s => s.setAutoKeyEnabled);
  const setTimelineExpanded = useProjectStore(s => s.setTimelineExpanded);
  const setAnimationFrame = useProjectStore(s => s.setAnimationFrame);
  const setAnimationConfig = useProjectStore(s => s.setAnimationConfig);
  const insertKeyframe = useProjectStore(s => s.insertKeyframe);
  const deleteKeyframe = useProjectStore(s => s.deleteKeyframe);
  const updateKeyframeInterpolation = useProjectStore(s => s.updateKeyframeInterpolation);
  const toggleMotionTrails = useProjectStore(s => s.toggleMotionTrails);
  const toggleFootLock = useProjectStore(s => s.toggleFootLock);
  const addTimelineMarker = useProjectStore(s => s.addTimelineMarker);
  const removeTimelineMarker = useProjectStore(s => s.removeTimelineMarker);
  const stretchSelectedKeyframes = useProjectStore(s => s.stretchSelectedKeyframes);
  const saveActionSlot = useProjectStore(s => s.saveActionSlot);
  const applyActionSlot = useProjectStore(s => s.applyActionSlot);
  const reverseSelectedAnimation = useProjectStore(s => s.reverseSelectedAnimation);
  const applyRigifyAnimationPreset = useProjectStore(s => s.applyRigifyAnimationPreset);
  const pushToast = useProjectStore(s => s.pushToast);

  const [interpMode, setInterpMode] = useState<'bezier' | 'linear' | 'constant'>('bezier');
  const scrubBarRef = useRef<HTMLDivElement>(null);
  const isScrubbingRef = useRef(false);
  // Modo de visualização local (Strips/Graph/Keys). As props `viewMode`
  // apenas inicializam; a troca é imediata aqui e notificada ao pai.
  const [activeViewMode, setActiveViewMode] = useState<TimelineViewMode>(viewMode);
  const chooseViewMode = (m: TimelineViewMode) => {
    setActiveViewMode(m);
    onSetViewMode(m);
  };

  const anim = scene?.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
  const markers = anim.markers || [];
  const actionSlots = anim.actionSlots || [];
  const selectedObj = selectedId ? scene?.objects[selectedId] : undefined;
  const hasRig = Boolean(selectedObj?.rig && selectedObj.rig.bones.length > 0);
  const span = Math.max(1, anim.endFrame - anim.startFrame);

  const trackRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        targetId: string;
        boneId?: string;
        label: string;
        color: string;
        keyframes: ObjectKeyframe[];
      }
    >();

    if (selectedObj?.rig?.bones) {
      for (const bone of selectedObj.rig.bones) {
        const boneKeys = anim.keyframes.filter(k => k.boneId === bone.id);
        if (boneKeys.length > 0 || bone.id === selectedBoneId) {
          map.set(`bone:${bone.id}`, {
            key: `bone:${bone.id}`,
            targetId: selectedObj.id,
            boneId: bone.id,
            label: bone.name,
            color: '#4EC9D3',
            keyframes: boneKeys,
          });
        }
      }
    }

    const objKeys = anim.keyframes.filter(k => !k.boneId && k.targetId === selectedId);
    if (objKeys.length > 0 || selectedId) {
      map.set(`object:${selectedId}`, {
        key: `object:${selectedId}`,
        targetId: selectedId ?? '',
        label: selectedObj?.name ?? 'Object',
        color: '#34D399',
        keyframes: objKeys,
      });
    }

    for (const [targetId, keys] of Object.entries(
      anim.keyframes.reduce((acc, k) => {
        if (!k.boneId && k.targetId !== selectedId) {
          (acc[k.targetId] = acc[k.targetId] || []).push(k);
        }
        return acc;
      }, {} as Record<string, ObjectKeyframe[]>)
    )) {
      const obj = scene?.objects[targetId];
      if (obj && keys.length > 0) {
        map.set(`object:${targetId}`, {
          key: `object:${targetId}`,
          targetId,
          label: obj.name,
          color: '#FBBF24',
          keyframes: keys,
        });
      }
    }

    return Array.from(map.values());
  }, [anim.keyframes, selectedId, selectedBoneId, selectedObj, scene?.objects]);

  const pxPerFrame = 12;
  const timelineWidth = Math.max(span * pxPerFrame, 800);
  const headerHeight = 32;
  const trackHeight = 28;
  const tracksAreaHeight = Math.max(trackRows.length * trackHeight, 200);

  const handleScrubStart = (e: React.MouseEvent<HTMLDivElement>) => {
    isScrubbingRef.current = true;
    const rect = scrubBarRef.current?.getBoundingClientRect();
    if (rect) {
      const frame = Math.round(startFrame + (e.clientX - rect.left) / pxPerFrame);
      setAnimationFrame(Math.max(startFrame, Math.min(endFrame, frame)));
    }
    window.addEventListener('mousemove', handleScrubMove);
    window.addEventListener('mouseup', handleScrubEnd);
  };

  const handleScrubMove = (e: MouseEvent) => {
    if (!isScrubbingRef.current || !scrubBarRef.current) return;
    const rect = scrubBarRef.current.getBoundingClientRect();
    const frame = Math.round(startFrame + (e.clientX - rect.left) / pxPerFrame);
    setAnimationFrame(Math.max(startFrame, Math.min(endFrame, frame)));
  };

  const handleScrubEnd = () => {
    isScrubbingRef.current = false;
    window.removeEventListener('mousemove', handleScrubMove);
    window.removeEventListener('mouseup', handleScrubEnd);
  };

  const handleKeyframeClick = (key: ObjectKeyframe, e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.shiftKey) {
      // Multi-select
    } else {
      setAnimationFrame(key.frame);
      if (key.boneId) setSelectedBoneId(key.boneId);
    }
  };

  const handleKeyframeDrag = (key: ObjectKeyframe, deltaX: number) => {
    const newFrame = Math.round(key.frame + deltaX / pxPerFrame);
    const clampedFrame = Math.max(startFrame, Math.min(endFrame, newFrame));
    if (clampedFrame !== key.frame) {
      // Update keyframe position
      // This would need a store action to update keyframe frame
    }
  };

  const markerLine = (x: number, color: string) => (
    <div key={`m-${x}-${color}`} className="absolute top-0 bottom-0 w-px pointer-events-none" style={{ left: x, backgroundColor: color }} />
  );

  // ---- STRIPS: faixas (tracks) com clips em blocos coloridos ----
  const renderStrips = () => (
    <div className="flex-1 min-h-0 overflow-auto" data-testid="timeline-mode-strips">
      <div className="relative" style={{ width: timelineWidth, minHeight: '100%' }}>
        <div className="sticky top-0 h-6 border-b border-[#263140] bg-[#10151E] z-10">
          {[...Array(Math.ceil(span / 10))].map((_, i) => {
            const frame = startFrame + i * 10;
            if (frame > endFrame) return null;
            return (
              <span
                key={frame}
                className="absolute top-1 text-[9px] text-[#5C6878] font-mono"
                style={{ left: (frame - startFrame) * pxPerFrame + 2 }}
              >
                {frame}
              </span>
            );
          })}
        </div>
        {trackRows.map(track => (
          <div key={track.key} className="relative h-8 border-b border-[#1B2534]">
            {track.keyframes.length > 0 && (
              <div
                className="absolute top-1 h-6 rounded-[4px] bg-[#4169E1]/35 border border-[#4169E1]/60 text-[9px] text-[#DBEAFE] px-1.5 flex items-center overflow-hidden whitespace-nowrap"
                style={{
                  left: (Math.min(...track.keyframes.map(k => k.frame)) - startFrame) * pxPerFrame,
                  width: Math.max(
                    24,
                    (Math.max(...track.keyframes.map(k => k.frame)) -
                      Math.min(...track.keyframes.map(k => k.frame))) *
                      pxPerFrame,
                  ),
                }}
              >
                {track.label}
              </div>
            )}
          </div>
        ))}
        {[...Array(Math.ceil(timelineWidth / 100))].map((_, i) =>
          markerLine(i * 100, i % 5 === 0 ? '#263140' : '#1B2534'),
        )}
        {markerLine((currentFrame - startFrame) * pxPerFrame, '#F06C71')}
      </div>
    </div>
  );

  // ---- KEYS: dope sheet (linhas + losangos por keyframe) ----
  const renderKeys = () => (
    <div className="relative flex-1 min-w-0 overflow-auto" style={{ width: timelineWidth }} data-testid="timeline-mode-keys">
      <div className="absolute inset-0 bg-[#0C0F14]">
        {[...Array(Math.ceil(timelineWidth / 100))].map((_, i) => (
          <div key={i} className="absolute top-0 bottom-0 w-px" style={{ left: i * 100, backgroundColor: i % 5 === 0 ? '#263140' : '#1B2534' }} />
        ))}
        <div className="absolute top-0 bottom-0 w-px bg-[#F06C71]" style={{ left: (currentFrame - startFrame) * pxPerFrame }} />
        <div className="absolute top-0 bottom-0 w-px bg-[#4EC9D3]/40" style={{ left: (timelineFrame - startFrame) * pxPerFrame }} />
      </div>
      <div ref={scrubBarRef} className="absolute top-0 left-0 right-0 h-8 cursor-col-resize bg-transparent" onMouseDown={handleScrubStart} />
      <div className="absolute top-0 left-0 right-0 h-8 border-b border-[#263140] flex items-end px-2">
        {[...Array(Math.ceil(span / 10))].map((_, i) => {
          const frame = startFrame + i * 10;
          if (frame > endFrame) return null;
          return (
            <div key={frame} className="absolute bottom-0 w-px h-4 bg-[#263140]" style={{ left: (frame - startFrame) * pxPerFrame }}>
              <span className="absolute left-1 bottom-4 text-[8px] text-[#5C6878] font-mono whitespace-nowrap">{frame}</span>
            </div>
          );
        })}
      </div>
      <div className="relative" style={{ height: tracksAreaHeight }}>
        {trackRows.map((track, rowIndex) => (
          <div key={track.key} className="absolute left-0 right-0 h-[28px] border-b border-[#1B2534]" style={{ top: rowIndex * trackHeight }}>
            {track.keyframes.map(key => (
              <button
                key={key.id}
                type="button"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded hover:bg-white/10 cursor-ew-resize"
                style={{ left: (key.frame - startFrame) * pxPerFrame }}
                onClick={e => handleKeyframeClick(key, e)}
                onMouseDown={e => {
                  e.stopPropagation();
                  // Drag handling would go here
                }}
              >
                <Diamond className="w-3 h-3 text-[#4EC9D3]" />
              </button>
            ))}
          </div>
        ))}
        <div className="absolute top-0 bottom-0 w-px bg-[#F06C71] pointer-events-none" style={{ left: (currentFrame - startFrame) * pxPerFrame }} />
      </div>
    </div>
  );

  // ---- GRAPH: curvas F (âncora por keyframe, linha conectando) ----
  const graphRows = Math.max(trackRows.length, 1);
  const graphHeight = Math.max(tracksAreaHeight, 180);
  const rowBand = graphHeight / graphRows;
  const renderGraph = () => (
    <div className="flex-1 min-h-0 overflow-auto" data-testid="timeline-mode-graph">
      <svg
        width={timelineWidth}
        height={graphHeight}
        className="block bg-[#0C0F14]"
        role="img"
        aria-label={t('timeline.graph')}
      >
        {[...Array(Math.ceil(timelineWidth / 100))].map((_, i) => (
          <line key={`v${i}`} x1={i * 100} y1={0} x2={i * 100} y2={graphHeight} stroke={i % 5 === 0 ? '#263140' : '#1B2534'} strokeWidth={1} />
        ))}
        {trackRows.map((track, rowIndex) => {
          const top = rowIndex * rowBand;
          const mid = top + rowBand / 2;
          const amp = Math.max(8, rowBand / 2 - 6);
          const sorted = [...track.keyframes].sort((a, b) => a.frame - b.frame);
          const pts = sorted.map((k, i) => ({
            x: (k.frame - startFrame) * pxPerFrame,
            y: mid + (i % 2 === 0 ? -amp : amp) * 0.6,
          }));
          return (
            <g key={track.key} data-track={track.key}>
              <line x1={0} y1={top + rowBand} x2={timelineWidth} y2={top + rowBand} stroke="#1B2534" strokeWidth={1} />
              {pts.length > 1 && (
                <polyline
                  fill="none"
                  stroke={track.color}
                  strokeWidth={1.6}
                  points={pts.map(p => `${p.x},${p.y}`).join(' ')}
                />
              )}
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={3} fill={track.color} />
              ))}
            </g>
          );
        })}
        <line
          x1={(currentFrame - startFrame) * pxPerFrame}
          y1={0}
          x2={(currentFrame - startFrame) * pxPerFrame}
          y2={graphHeight}
          stroke="#F06C71"
          strokeWidth={1}
        />
      </svg>
    </div>
  );

  return (
    <div
      className="flex flex-col bg-[#0C0F14] border-t border-[#263140]"
      style={{ height: expanded ? height : 196 }}
      data-testid="unified-timeline"
    >
      <div className="flex items-center gap-2 px-3 h-10 shrink-0 border-b border-[#263140] flex-wrap bg-[#10151E]">
        <IconButton label={t('timeline.stepBack')} onClick={onPlayReverse}><ChevronsLeft className="w-4 h-4" /></IconButton>
        <IconButton label={t('timeline.stepBackOne')} onClick={() => setAnimationFrame(Math.max(startFrame, currentFrame - 1))}><SkipBack className="w-4 h-4" /></IconButton>
        <Button size="sm" variant={isPlaying ? 'accent' : 'primary'} onClick={onTogglePlay}>
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </Button>
        <IconButton label={t('timeline.stepForwardOne')} onClick={() => setAnimationFrame(Math.min(endFrame, currentFrame + 1))}><SkipForward className="w-4 h-4" /></IconButton>
        <IconButton label={t('timeline.stepForward')} onClick={() => setAnimationFrame(endFrame)}><ChevronsRight className="w-4 h-4" /></IconButton>
        <IconButton label={t('timeline.loop')} active={timelineLoop} onClick={() => setTimelineLoop(!timelineLoop)}><Undo2 className="w-4 h-4" /></IconButton>
        <div className="flex items-center gap-1 ml-1">
          <Button size="xs" variant="ghost" onClick={() => onSetStartEnd(currentFrame, endFrame)}>{t('timeline.rangeIn')}</Button>
          <Button size="xs" variant="ghost" onClick={() => onSetStartEnd(startFrame, currentFrame)}>{t('timeline.rangeOut')}</Button>
        </div>
        <span className="font-mono text-[11px] text-[#4EC9D3] ml-1">{currentFrame} / {totalFrames}</span>
        <span className="font-mono text-[10px] text-[#5C6878]">· {fps}fps</span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="xs" variant={activeViewMode === 'strips' ? 'accent' : 'ghost'} data-testid="timeline-view-strips" onClick={() => chooseViewMode('strips')}>{t('timeline.strips')}</Button>
          <Button size="xs" variant={activeViewMode === 'graph' ? 'accent' : 'ghost'} data-testid="timeline-view-graph" onClick={() => chooseViewMode('graph')}>{t('timeline.graph')}</Button>
          <Button size="xs" variant={activeViewMode === 'keys' ? 'accent' : 'ghost'} data-testid="timeline-view-keys" onClick={() => chooseViewMode('keys')}>{t('theatre.dopeSheet')}</Button>
          <Button size="xs" variant={timelineSourceMode === 'theatre' ? 'accent' : 'ghost'} onClick={() => onSetTimelineSourceMode('theatre')}>{t('timeline.theatre')}</Button>
        </div>
        <div className="flex items-center gap-1.5 ml-2">
          <Button size="xs" variant={autoKey ? 'accent' : 'ghost'} onClick={onToggleAutoKey}>
            <KeyRound className="w-3.5 h-3.5" />
            {t('timeline.autoKey')}
          </Button>
          <Button size="xs" variant="ghost" onClick={onClearAllKeys} disabled={!canUndo}>{t('timeline.clearKeys')}</Button>
          <Button size="xs" variant="ghost" onClick={onUndo} disabled={!canUndo}><Undo2 className="w-3.5 h-3.5" /></Button>
          <Button size="xs" variant="ghost" onClick={onRedo} disabled={!canRedo}><Redo2 className="w-3.5 h-3.5" /></Button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <div className="w-52 shrink-0 border-r border-[#263140] bg-[#111722] overflow-y-auto">
          <div className="px-2 py-1 text-[10px] font-semibold text-[#8793A4] border-b border-[#263140]">{t('timeline.tracks')}</div>
          {trackRows.map((track, i) => (
            <div
              key={track.key}
              className={`h-${trackHeight} px-2 flex items-center gap-2 border-b border-[#1B2534] cursor-pointer hover:bg-white/5 ${
                track.key.includes(selectedBoneId ?? '') ? 'bg-[#1D314A]' : ''
              }`}
              onClick={() => {
                if (track.boneId) setSelectedBoneId(track.boneId);
              }}
            >
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: track.color }} />
              <span className="text-[10px] truncate flex-1 text-[#E7ECF3]">{track.label}</span>
              <span className="text-[9px] text-[#5C6878] font-mono">{track.keyframes.length}◆</span>
            </div>
          ))}
          {trackRows.length === 0 && (
            <div className="p-4 text-center text-[10px] text-[#5C6878]">{t('timeline.noTracks')}</div>
          )}
        </div>

        {activeViewMode === 'keys' && renderKeys()}
        {activeViewMode === 'graph' && renderGraph()}
        {activeViewMode === 'strips' && renderStrips()}
      </div>

      <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-t border-[#263140] flex-wrap">
        <span className="text-[10px] text-[#8793A4] mr-1">{t('timeline.interpolation')}:</span>
        <Button size="xs" variant={interpMode === 'bezier' ? 'accent' : 'ghost'} onClick={() => setInterpMode('bezier')}>{t('timeline.bezier')}</Button>
        <Button size="xs" variant={interpMode === 'linear' ? 'accent' : 'ghost'} onClick={() => setInterpMode('linear')}>{t('timeline.linear')}</Button>
        <Button size="xs" variant={interpMode === 'constant' ? 'accent' : 'ghost'} onClick={() => setInterpMode('constant')}>{t('timeline.constant')}</Button>
      </div>
    </div>
  );
};

