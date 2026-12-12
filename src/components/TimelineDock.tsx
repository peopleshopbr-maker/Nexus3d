import React, { useMemo, useState } from 'react';
import { getHonestLabel } from '../i18n/honestLabels';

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
import { getSliderFillStyle } from './StudioSlider';
import { ALL_BONES, BONE_LABELS, SKELETON_53_BONES, SKELETON_CHANNEL_COUNT } from '../data/studioPresets';
import { evaluateClipAtFrame, sampleChannelFromPose } from '../engine/animationEngine';
import { evaluateMotionKeyframeChannel } from '../engine/motionSceneEngine';
import { useI18n } from '../i18n/I18nContext';
import {
  AnimationClipDef,
  AnimationLayer,
  BoneName,
  HandleType,
  KeyChannel,
  KeyframeItem,
  MotionObjectNode,
  PlaySettings,
  StoryboardMarker,
  TimelineStrip,
  TimelineTrack,
  TimelineViewMode,
} from '../types/studio';

interface TimelineDockProps {
  height: number;
  onResizeHeight: (h: number) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  viewMode: TimelineViewMode;
  onSetViewMode: (m: TimelineViewMode) => void;
  timelineSourceMode: 'clip' | 'strips';
  onSetTimelineSourceMode: (m: 'clip' | 'strips') => void;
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
  // Undo / Redo / Keying
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAllKeys: () => void;
  onMakeMyCopy: () => void;
  onShareLink: () => void;
  onInsertKey: () => void;
  onDeleteSelectedKeys: () => void;
  onCopyPose: () => void;
  onPastePose: (flipped: boolean) => void;
  onMirrorPose: (dir: 'LtoR' | 'RtoL') => void;
  // Selection
  activeBone: BoneName | null;
  selectedBones: BoneName[];
  onSelectBone: (b: BoneName | null) => void;
  activeLayerId: string;
  layers?: AnimationLayer[];
  activeClip?: AnimationClipDef;
  // Keyframes & Graph
  keyframes: KeyframeItem[];
  selectedKeyIds: string[];
  onSelectKeyIds: (ids: string[]) => void;
  onUpdateKeyframe: (id: string, patch: Partial<KeyframeItem>) => void;
  onAddKeyframeAt: (frame: number, bone: BoneName, channel: KeyChannel, value: number) => void;
  // Strips & Tracks
  tracks: TimelineTrack[];
  strips: TimelineStrip[];
  selectedTrackId: string;
  selectedStripId: string | null;
  onSelectTrack: (id: string) => void;
  onSelectStrip: (id: string | null) => void;
  onAddTrack: () => void;
  onUpdateTrack: (id: string, patch: Partial<TimelineTrack>) => void;
  onDeleteTrack: (id: string) => void;
  onAddStrip: (clipId: string, trackId: string, startFrame: number) => void;
  onUpdateStrip: (id: string, patch: Partial<TimelineStrip>) => void;
  onDeleteStrip: (id: string) => void;
  onSplitStripAtPlayhead: (id: string) => void;
  onDuplicateStrip: (id: string) => void;
  allClips: AnimationClipDef[];
  // Contextual Timeline & Smart Blend
  timelineSkillMode: 'simple' | 'pro';
  onSetTimelineSkillMode: (m: 'simple' | 'pro') => void;
  onAutoSmartBlend: () => void;
  footLock: boolean;
  onToggleFootLock: () => void;
  onOpenShortcuts?: () => void;
  inMobileDrawer?: boolean;
  // AL Motion Hybrid Timeline Integration
  selectedMotionObject?: MotionObjectNode | null;
  motionObjects?: MotionObjectNode[];
  onSelectMotionObject?: (id: string | null) => void;
  onAddMotionKeyframeAt?: (frame: number, objectId: string, channel: KeyChannel, value: number) => void;
  onApplyEasingToSelectedKeys?: (easing: KeyframeItem['easing']) => void;
  storyboardMarkers?: StoryboardMarker[];
}

const formatFrameTimecode = (frame: number, fpsVal: number): string => {
  const safeFps = Math.max(1, Math.round(fpsVal));
  const f = Math.max(0, Math.round(frame));
  const secs = Math.floor(f / safeFps);
  const rem = f % safeFps;
  return `${String(secs).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const CHANNEL_COLORS: Record<KeyChannel, string> = {
  rotW: '#a855f7',
  rotX: '#ef4444',
  rotY: '#22c55e',
  rotZ: '#3b82f6',
  posX: '#f97316',
  posY: '#eab308',
  posZ: '#00d8f6',
  scaleX: '#fb7185',
  scaleY: '#4ade80',
  scaleZ: '#38bdf8',
};

const OBJECT_CHANNEL_GROUPS: Array<{
  title: string;
  channels: Array<{ key: KeyChannel; label: string }>;
}> = [
  {
    title: 'Posição',
    channels: [
      { key: 'posX', label: 'Pos X' },
      { key: 'posY', label: 'Pos Y' },
      { key: 'posZ', label: 'Pos Z' },
    ],
  },
  {
    title: 'Rotação',
    channels: [
      { key: 'rotX', label: 'Rot X' },
      { key: 'rotY', label: 'Rot Y' },
      { key: 'rotZ', label: 'Rot Z' },
    ],
  },
  {
    title: 'Escala',
    channels: [
      { key: 'scaleX', label: 'Esc X' },
      { key: 'scaleY', label: 'Esc Y' },
      { key: 'scaleZ', label: 'Esc Z' },
    ],
  },
];

function getMotionChannelValue(obj: MotionObjectNode, ch: KeyChannel): number {
  switch (ch) {
    case 'posX':
      return obj.position[0];
    case 'posY':
      return obj.position[1];
    case 'posZ':
      return obj.position[2];
    case 'rotX':
      return obj.rotation[0];
    case 'rotY':
      return obj.rotation[1];
    case 'rotZ':
      return obj.rotation[2];
    case 'scaleX':
      return obj.scale[0];
    case 'scaleY':
      return obj.scale[1];
    case 'scaleZ':
      return obj.scale[2];
    default:
      return 0;
  }
}

export const TimelineDock: React.FC<TimelineDockProps> = (props) => {
  const {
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
    onMakeMyCopy,
    onShareLink,
    onInsertKey,
    onDeleteSelectedKeys,
    onCopyPose,
    onPastePose,
    onMirrorPose,
    activeBone,
    onSelectBone,
    activeLayerId,
    layers,
    activeClip,
    keyframes,
    selectedKeyIds,
    onSelectKeyIds,
    onUpdateKeyframe,
    onAddKeyframeAt,
    tracks,
    strips,
    selectedTrackId,
    selectedStripId,
    onSelectTrack,
    onSelectStrip,
    onAddTrack,
    onUpdateTrack,
    onDeleteTrack,
    onAddStrip,
    onUpdateStrip,
    onDeleteStrip,
    onSplitStripAtPlayhead,
    onDuplicateStrip,
    allClips,
    timelineSkillMode,
    onSetTimelineSkillMode,
    onAutoSmartBlend,
    footLock,
    onToggleFootLock,
    onOpenShortcuts,
    inMobileDrawer = false,
    selectedMotionObject = null,
    motionObjects = [],
    onSelectMotionObject,
    onAddMotionKeyframeAt,
    onApplyEasingToSelectedKeys,
    storyboardMarkers = [],
  } = props;

  const { t } = useI18n();
  const [scrubbingRuler, setScrubbingRuler] = useState(false);
  const [openPop, setOpenPop] = useState<'playback' | 'keying' | 'strip-settings' | 'more' | null>(null);
  const [normalizeGraph, setNormalizeGraph] = useState(false);
  const [graphZoom, setGraphZoom] = useState(1);
  const [graphPan, setGraphPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showCurves, setShowCurves] = useState(true);
  const [channelSearch, setChannelSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | 'body' | 'fingers' | 'keyed' | 'selected'>('all');
  const [activeSkeletonId, setActiveSkeletonId] = useState<string>('Upperarm L');
  const [enabledBoneChannels, setEnabledBoneChannels] = useState<Record<string, KeyChannel[]>>({
    Pelvis: ['posY', 'rotY'],
    'Upperarm L': ['rotX', 'rotY', 'rotZ'],
    'Upperarm R': ['rotX', 'rotZ'],
  });
  const [enabledObjectChannels, setEnabledObjectChannels] = useState<KeyChannel[]>([
    'posX',
    'posY',
    'rotY',
    'scaleX',
  ]);
  const [pivotMode, setPivotMode] = useState<'Bounding Box Center' | 'Individual Origins' | '2D Cursor'>('Bounding Box Center');
  const [cursorFrame, setCursorFrame] = useState<number>(0);
  const [cursorValue, setCursorValue] = useState<number>(0);
  const [smoothOpen, setSmoothOpen] = useState(false);
  const [graphMenu, setGraphMenu] = useState<{ x: number; y: number; frame: number; val: number } | null>(null);
  const [panDrag, setPanDrag] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [draggingKeyId, setDraggingKeyId] = useState<string | null>(null);
  const [draggingStrip, setDraggingStrip] = useState<{
    id: string;
    mode: 'move' | 'trimL' | 'trimR';
    startX: number;
    origStart: number;
    origEnd: number;
  } | null>(null);

  const effectiveBone: BoneName = activeBone ?? 'LeftUpperArm';
  const activeLayer = layers?.find((l) => l.id === activeLayerId);

  const filteredSkeletonBones = useMemo(() => {
    return SKELETON_53_BONES.filter((b) => {
      if (channelSearch && !b.label.toLowerCase().includes(channelSearch.toLowerCase())) {
        return false;
      }
      if (channelFilter === 'body' && (b.group === 'fingersL' || b.group === 'fingersR')) return false;
      if (channelFilter === 'fingers' && b.group !== 'fingersL' && b.group !== 'fingersR') return false;
      if (channelFilter === 'selected' && b.mappedBone !== effectiveBone) return false;
      if (channelFilter === 'keyed' && !keyframes.some((k) => k.bone === b.mappedBone && (!k.targetKind || k.targetKind === 'bone'))) return false;
      return true;
    });
  }, [channelSearch, channelFilter, effectiveBone, keyframes]);

  const activePlottedPairs = useMemo(() => {
    const pairs: { skelId: string; bone: BoneName; channel: KeyChannel }[] = [];
    Object.entries(enabledBoneChannels).forEach(([skelId, chs]) => {
      const entry = SKELETON_53_BONES.find((s) => s.id === skelId);
      if (!entry) return;
      chs.forEach((ch) => pairs.push({ skelId, bone: entry.mappedBone, channel: ch }));
    });
    return pairs;
  }, [enabledBoneChannels]);

  const toggleSkeletonChannel = (skelId: string, ch: KeyChannel) => {
    setEnabledBoneChannels((prev) => {
      const cur = prev[skelId] ?? [];
      const next = cur.includes(ch) ? cur.filter((x) => x !== ch) : [...cur, ch];
      return { ...prev, [skelId]: next };
    });
  };

  const toggleObjectChannel = (ch: KeyChannel) => {
    setEnabledObjectChannels((prev) =>
      prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch],
    );
  };

  const applyInterpolation = (easing: KeyframeItem['easing']) => {
    if (onApplyEasingToSelectedKeys) {
      onApplyEasingToSelectedKeys(easing);
      return;
    }
    selectedKeyIds.forEach((id) => onUpdateKeyframe(id, { easing }));
  };

  const visibleKeyframes = useMemo(() => {
    if (selectedMotionObject) {
      return keyframes.filter(
        (k) =>
          (k.targetKind === 'object' && k.targetId === selectedMotionObject.id) ||
          (!k.targetKind && activePlottedPairs.some((p) => p.bone === k.bone && p.channel === k.channel)),
      );
    }
    return keyframes;
  }, [keyframes, selectedMotionObject, activePlottedPairs]);

  const selectedKeyframe = keyframes.find((k) => k.id === selectedKeyIds[0]) ?? null;
  const selectedStrip = strips.find((s) => s.id === selectedStripId) ?? null;

  const jumpKey = (dir: -1 | 1) => {
    const frames = Array.from(new Set(visibleKeyframes.map((k) => k.frame))).sort((a, b) => a - b);
    if (dir === -1) {
      const prev = [...frames].reverse().find((f) => f < currentFrame);
      if (prev !== undefined) onSetCurrentFrame(prev);
    } else {
      const next = frames.find((f) => f > currentFrame);
      if (next !== undefined) onSetCurrentFrame(next);
    }
  };

  // Graph SVG geometry
  const svgW = Math.max(640, 880 * graphZoom);
  const svgH = Math.max(120, height - 118);
  const frameToX = (f: number) => 24 + graphPan.x + (f / Math.max(1, totalFrames)) * (svgW - 48);
  const xToFrame = (x: number) =>
    Math.max(0, Math.min(totalFrames, Math.round(((x - 24 - graphPan.x) / (svgW - 48)) * totalFrames)));

  const minVal = normalizeGraph ? -1 : -95;
  const maxVal = normalizeGraph ? 1 : 95;
  const valToY = (v: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, v));
    const norm = (clamped - minVal) / (maxVal - minVal);
    return svgH - 16 + graphPan.y - norm * (svgH - 32);
  };
  const yToVal = (y: number) => {
    const norm = 1 - (y - 16 - graphPan.y) / Math.max(1, svgH - 32);
    return Math.round((minVal + norm * (maxVal - minVal)) * 10) / 10;
  };

  const buildCurvePath = (channelKeys: KeyframeItem[]) => {
    if (channelKeys.length === 0) return '';
    const sorted = [...channelKeys].sort((a, b) => a.frame - b.frame);
    const scaleFactor =
      normalizeGraph && sorted.some((k) => Math.abs(k.value) > 1)
        ? 1 / Math.max(1, ...sorted.map((k) => Math.abs(k.value)))
        : 1;

    let d = `M ${frameToX(sorted[0].frame)} ${valToY(sorted[0].value * scaleFactor)}`;
    for (let i = 0; i < sorted.length - 1; i++) {
      const k0 = sorted[i];
      const k1 = sorted[i + 1];
      const x0 = frameToX(k0.frame);
      const y0 = valToY(k0.value * scaleFactor);
      const x1 = frameToX(k1.frame);
      const y1 = valToY(k1.value * scaleFactor);
      if (k0.easing === 'step') {
        d += ` L ${x1} ${y0} L ${x1} ${y1}`;
      } else if (k0.easing === 'linear') {
        d += ` L ${x1} ${y1}`;
      } else {
        const mx = (x0 + x1) / 2;
        d += ` C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`;
      }
    }
    return d;
  };

  const buildClipSamplePath = (bone: BoneName, ch: KeyChannel) => {
    const clip = activeClip ?? allClips[0];
    if (!clip) return '';
    const samples = 48;
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const f = (i / samples) * totalFrames;
      const p = evaluateClipAtFrame(clip, f, { afterEnd: 'loop' });
      const raw = sampleChannelFromPose(p, bone, ch);
      const v = normalizeGraph ? Math.max(-1, Math.min(1, raw / 90)) : raw;
      pts.push(`${i === 0 ? 'M' : 'L'} ${frameToX(f).toFixed(1)} ${valToY(v).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return (
    <section
      style={inMobileDrawer ? undefined : { height: expanded ? `${height}px` : '36px' }}
      className={
        inMobileDrawer
          ? 'relative w-full h-full rounded-xl bg-[#18181b] border border-white/[0.08] overflow-hidden flex flex-col select-none'
          : 'relative w-full bg-[#18181b] border-t border-white/[0.08] overflow-hidden flex flex-col select-none transition-all duration-200 ease-out shrink-0'
      }
    >
      {/* Top Resize Edge */}
      {expanded && !inMobileDrawer && (
        <div
          onMouseDown={(e) => {
            const startY = e.clientY;
            const startH = height;
            const onMove = (ev: MouseEvent) => {
              onResizeHeight(Math.max(165, Math.min(460, startH - (ev.clientY - startY))));
            };
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          className="h-1 w-full cursor-row-resize hover:bg-[#5eead4]/50 transition-colors shrink-0"
        />
      )}

      {/* Control Strip (36px Focus Mode Transport Bar) */}
      <div className="h-9 px-3 bg-[#18181b] border-b border-white/[0.08] flex items-center justify-between gap-2 text-[11px] shrink-0">
        {/* Bar Left: Undo, Redo, + Nova faixa, Overflow tools */}
        <div className="flex items-center gap-1.5 shrink-0 relative">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.06] text-[#94a3b8] hover:text-white disabled:opacity-30 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Shift+Z)"
            aria-label="Refazer"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.06] text-[#94a3b8] hover:text-white disabled:opacity-30 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-white/[0.08] mx-0.5" />

          <button
            type="button"
            onClick={onAddTrack}
            title="Adicionar nova faixa"
            className="h-8 px-3 rounded-xl bg-[#101720] border border-white/[0.08] text-[#cbd5e1] font-medium text-[11px] flex items-center gap-1.5 hover:text-white hover:border-white/[0.16] transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#94a3b8]" />
            <span>Nova faixa</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenPop(openPop === 'more' ? null : 'more')}
            title="Mais ferramentas de timeline e pose"
            aria-label="Mais ferramentas de timeline e pose"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
              openPop === 'more'
                ? 'bg-[#102e2a] text-[#6ee7b7]'
                : 'text-[#64748b] hover:text-[#cbd5e1] hover:bg-white/[0.05]'
            }`}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>

          {openPop === 'more' && (
            <div className="fixed bottom-14 left-4 w-64 rounded-2xl bg-[#0e141c] border border-white/[0.1] shadow-2xl p-2.5 z-50 space-y-2 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5eead4] px-1">
                Edição & Camadas
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onToggleAutoKey();
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-between ${
                    autoKey
                      ? 'bg-[#2a1215] border-[#f87171]/40 text-[#fca5a5]'
                      : 'bg-[#090d12] border-white/[0.07] text-[#94a3b8]'
                  }`}
                >
                  <span>Auto-Key</span>
                  <span className={`w-2 h-2 rounded-full ${autoKey ? 'bg-[#f87171]' : 'bg-[#475569]'}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onInsertKey();
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg bg-[#090d12] border border-white/[0.07] text-[#fbbf24] hover:border-[#fbbf24]/40 text-[11px] font-medium flex items-center gap-1"
                >
                  <Diamond className="w-3 h-3" />
                  <span>Key (K)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAutoSmartBlend();
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg bg-[#090d12] border border-white/[0.07] text-[#6ee7b7] hover:border-[#34d399]/40 text-[11px] font-medium text-left"
                >
                  Smart Blend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleFootLock();
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium text-left ${
                    footLock
                      ? 'bg-[#102e2a] border-[#34d399]/40 text-[#6ee7b7]'
                      : 'bg-[#090d12] border-white/[0.07] text-[#94a3b8]'
                  }`}
                >
                  Foot Lock: {footLock ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="h-px bg-white/[0.06]" />

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onCopyPose();
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-[#cbd5e1] text-[11px] flex items-center gap-1.5"
                >
                  <Copy className="w-3 h-3" /> Copiar pose
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPastePose(false);
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-[#cbd5e1] text-[11px] text-left"
                >
                  Colar pose
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onMirrorPose('LtoR');
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-[#cbd5e1] text-[11px] text-left"
                >
                  Espelhar L → R
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onMirrorPose('RtoL');
                    setOpenPop(null);
                  }}
                  className="px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-[#cbd5e1] text-[11px] text-left"
                >
                  Espelhar R → L
                </button>
              </div>

              <div className="h-px bg-white/[0.06]" />

              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] text-[#94a3b8]">Origem</span>
                <button
                  type="button"
                  onClick={() =>
                    onSetTimelineSourceMode(timelineSourceMode === 'strips' ? 'clip' : 'strips')
                  }
                  className="px-2 py-0.5 rounded-md bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] text-[10px] font-semibold"
                >
                  {timelineSourceMode === 'strips' ? 'Strips NLA' : 'Clip Único'}
                </button>
              </div>

              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] text-[#94a3b8]">Loop & Velocidade</span>
                <button
                  type="button"
                  onClick={() => onUpdatePlaySettings({ loop: !playSettings.loop })}
                  className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[#cbd5e1] text-[10px] font-mono"
                >
                  {playSettings.speed}× {playSettings.loop ? 'Loop ON' : 'Loop OFF'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => jumpKey(-1)}
                  className="px-2 py-1 rounded-lg bg-[#090d12] border border-white/[0.07] text-[#94a3b8] hover:text-white text-[10px] flex items-center justify-center gap-1"
                  title="Key anterior"
                >
                  <ChevronsLeft className="w-3 h-3" /> Key
                </button>
                <button
                  type="button"
                  onClick={onPlayReverse}
                  className="px-2 py-1 rounded-lg bg-[#090d12] border border-white/[0.07] text-[#94a3b8] hover:text-white text-[10px] flex items-center justify-center gap-1"
                  title="Reproduzir reverso"
                >
                  <ChevronLeft className="w-3 h-3" /> Rev
                </button>
                <button
                  type="button"
                  onClick={() => jumpKey(1)}
                  className="px-2 py-1 rounded-lg bg-[#090d12] border border-white/[0.07] text-[#94a3b8] hover:text-white text-[10px] flex items-center justify-center gap-1"
                  title="Próxima key"
                >
                  Key <ChevronsRight className="w-3 h-3" />
                </button>
              </div>

              <div className="flex gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onMakeMyCopy();
                    setOpenPop(null);
                  }}
                  className="flex-1 px-2 py-1.5 rounded-lg bg-[#111820] border border-white/[0.08] text-[#cbd5e1] hover:text-white text-[10px] font-medium"
                >
                  Salvar cópia
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onShareLink();
                    setOpenPop(null);
                  }}
                  title={t('honest.shareLink.tooltip')}
                  className="px-2 py-1.5 rounded-lg bg-[#111820] border border-white/[0.08] text-[#cbd5e1] hover:text-white"
                >
                  <Share2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllKeys();
                    setOpenPop(null);
                  }}
                  title="Limpar keyframes"
                  className="px-2 py-1.5 rounded-lg bg-[#111820] border border-white/[0.08] text-[#f87171] hover:border-[#f87171]/40"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bar Center: Transport & Frame Readout (038 / 120) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onSetCurrentFrame(startFrame)}
            title="Ir para o início (Home)"
            aria-label="Ir para o início"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.06] text-[#94a3b8] hover:text-white transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title="Reproduzir / Pausar (Espaço)"
            aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
            className="w-9 h-9 rounded-full bg-[#6ee7b7] hover:bg-[#86efac] text-[#052e16] flex items-center justify-center shadow-[0_0_18px_rgba(110,231,183,0.28)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5eead4]"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSetCurrentFrame(endFrame)}
            title="Ir para o fim (End)"
            aria-label="Ir para o fim"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.06] text-[#94a3b8] hover:text-white transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1 font-mono tabular-nums text-[12px] pl-1">
            <input
              type="number"
              aria-label="Frame atual"
              value={Math.round(currentFrame)}
              onChange={(e) => onSetCurrentFrame(Math.max(0, Math.min(totalFrames, Number(e.target.value) || 0)))}
              className="sr-only"
            />
            <span className="text-white font-semibold">
              {String(Math.round(currentFrame)).padStart(3, '0')}
            </span>
            <span className="text-[#475569]">/</span>
            <span className="text-[#64748b]">{endFrame}</span>
          </div>
        </div>

        {/* Bar Right: Simples | Pro, Pro subviews, FPS, Collapse & Help */}
        <div className="flex items-center gap-2 shrink-0">
          {!expanded && (
            <input
              type="range"
              aria-label="Timeline scrubber"
              min={startFrame}
              max={endFrame}
              value={Math.round(currentFrame)}
              style={getSliderFillStyle(Math.round(currentFrame), startFrame, endFrame)}
              onChange={(e) => onSetCurrentFrame(Number(e.target.value))}
              className="studio-slider w-28 mr-1"
            />
          )}

          {/* Simples | Pro segmented pill */}
          <div className="flex items-center bg-[#0d141c] p-0.5 rounded-xl border border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                onSetTimelineSkillMode('simple');
                onSetViewMode('strips');
                onSetTimelineSourceMode('strips');
              }}
              title="Modo Simples: Tiras coloridas e transições automáticas"
              className={`px-2.5 py-1 rounded-[10px] text-[11px] transition-all duration-150 ${
                timelineSkillMode === 'simple'
                  ? 'bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] font-semibold'
                  : 'border border-transparent text-[#64748b] hover:text-[#cbd5e1]'
              }`}
            >
              Simples
            </button>
            <button
              type="button"
              data-testid="timeline-mode-pro"
              onClick={() => {
                onSetTimelineSkillMode('pro');
                if (viewMode === 'strips') {
                  onSetViewMode('keys');
                  onSetTimelineSourceMode('clip');
                }
                if (!expanded) onToggleExpanded();
              }}
              title={`Modo Pro: ${SKELETON_CHANNEL_COUNT} canais, curvas e Posição/Rotação/Escala`}
              className={`px-2.5 py-1 rounded-[10px] text-[11px] transition-all duration-150 ${
                timelineSkillMode === 'pro'
                  ? 'bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] font-semibold'
                  : 'border border-transparent text-[#64748b] hover:text-[#cbd5e1]'
              }`}
            >
              Pro
            </button>
          </div>

          {timelineSkillMode === 'pro' && (
            <>
              <div className="flex items-center bg-[#0d141c] p-0.5 rounded-xl border border-white/[0.07]">
                {(
                  [
                    ['strips', 'Strips', Film],
                    ['graph', 'Graph Editor', Spline],
                    ['keys', 'Keys', KeyRound],
                  ] as const
                ).map(([m, lbl, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    data-testid={`timeline-view-${m}`}
                    onClick={() => {
                      onSetViewMode(m);
                      if (m === 'strips') onSetTimelineSourceMode('strips');
                      else onSetTimelineSourceMode('clip');
                      if (!expanded) onToggleExpanded();
                    }}
                    className={`px-2 py-1 rounded-[10px] text-[10px] flex items-center gap-1 transition-all duration-150 ${
                      viewMode === m && expanded
                        ? 'bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] font-semibold'
                        : 'border border-transparent text-[#64748b] hover:text-[#cbd5e1]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>

              {/* Pro Interpolation Quick Controls: Linear / Bezier (F9) / Hold */}
              <div className="flex items-center bg-[#0d141c] p-0.5 rounded-xl border border-white/[0.07]">
                {(
                  [
                    ['linear', 'Linear', 'Interpolação Linear'],
                    ['easeInOut', 'Bezier (F9)', 'Easy Ease Bezier (F9)'],
                    ['step', 'Hold', 'Hold / Congelar até o próximo keyframe'],
                  ] as const
                ).map(([easingVal, lbl, titleTxt]) => {
                  const active = selectedKeyframe?.easing === easingVal;
                  return (
                    <button
                      key={easingVal}
                      type="button"
                      title={titleTxt}
                      disabled={selectedKeyIds.length === 0}
                      onClick={() => applyInterpolation(easingVal)}
                      className={`px-2 py-1 rounded-[10px] text-[10px] transition-all duration-150 disabled:opacity-40 ${
                        active
                          ? 'bg-[#102e2a] border border-[#34d399]/35 text-[#6ee7b7] font-semibold'
                          : 'border border-transparent text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <select
            aria-label="Framerate"
            value={fps}
            onChange={(e) => onSetFps(Number(e.target.value))}
            className="h-8 px-2.5 rounded-xl bg-[#101720] border border-white/[0.08] font-mono text-[11px] text-[#cbd5e1] focus:outline-none focus:border-[#5eead4]/60"
          >
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
            <option value={120}>120 fps</option>
          </select>

          <button
            type="button"
            data-testid="timeline-toggle-expand"
            onClick={onToggleExpanded}
            aria-label={expanded ? 'Recolher timeline' : 'Expandir timeline'}
            title={expanded ? 'Recolher timeline' : 'Expandir timeline'}
            className="w-7 h-7 rounded-lg text-[#64748b] hover:text-white hover:bg-white/[0.05] flex items-center justify-center transition-colors"
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              title="Atalhos e ajuda"
              aria-label="Atalhos e ajuda"
              className="w-8 h-8 rounded-full bg-[#131b24] border border-white/[0.08] text-[#94a3b8] hover:text-white hover:border-white/[0.18] flex items-center justify-center transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* EXPANDED EDITOR AREA */}
      {expanded && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* 7.1 STRIPS */}
          {viewMode === 'strips' && (
            <div
              className="flex-1 flex flex-col min-h-0"
              onPointerMove={(e) => {
                if (!draggingStrip) return;
                const dxFrames = Math.round((e.clientX - draggingStrip.startX) / 5);
                if (draggingStrip.mode === 'move') {
                  const len = draggingStrip.origEnd - draggingStrip.origStart;
                  const ns = Math.max(0, draggingStrip.origStart + dxFrames);
                  onUpdateStrip(draggingStrip.id, { startFrame: ns, endFrame: ns + len });
                } else if (draggingStrip.mode === 'trimL') {
                  onUpdateStrip(draggingStrip.id, {
                    startFrame: Math.max(0, Math.min(draggingStrip.origEnd - 4, draggingStrip.origStart + dxFrames)),
                  });
                } else {
                  onUpdateStrip(draggingStrip.id, {
                    endFrame: Math.max(draggingStrip.origStart + 4, draggingStrip.origEnd + dxFrames),
                  });
                }
              }}
              onPointerUp={() => setDraggingStrip(null)}
            >
              {/* Contextual Selected Strip Actions (hidden until a strip is clicked) */}
              {selectedStrip && (
                <div className="h-7 px-3 bg-[#0c1219] border-b border-white/[0.06] flex items-center justify-between text-[10px] overflow-x-auto gap-2 shrink-0">
                  <span className="text-[#94a3b8] font-mono truncate">
                    Selecionado: <strong className="text-white">{selectedStrip.name}</strong> ({selectedStrip.startFrame}f–{selectedStrip.endFrame}f)
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSplitStripAtPlayhead(selectedStrip.id)}
                      className="px-2 py-0.5 rounded bg-white/[0.05] text-[#cbd5e1] hover:text-white flex items-center gap-1"
                    >
                      <Scissors className="w-3 h-3" /> Split
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateStrip(selectedStrip.id)}
                      className="px-2 py-0.5 rounded bg-white/[0.05] text-[#cbd5e1] hover:text-white"
                    >
                      Dup
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateStrip(selectedStrip.id, { mirrored: !selectedStrip.mirrored })
                      }
                      className={`px-2 py-0.5 rounded ${
                        selectedStrip.mirrored ? 'bg-[#102e2a] text-[#6ee7b7]' : 'bg-white/[0.05] text-[#94a3b8]'
                      }`}
                    >
                      Mirror
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateStrip(selectedStrip.id, { reversed: !selectedStrip.reversed })
                      }
                      className={`px-2 py-0.5 rounded ${
                        selectedStrip.reversed ? 'bg-amber-500/15 text-amber-300' : 'bg-white/[0.05] text-[#94a3b8]'
                      }`}
                    >
                      Rev
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStrip(selectedStrip.id)}
                      className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300"
                    >
                      Del
                    </button>
                  </div>
                </div>
              )}

              {/* Tracks + Ruler */}
              <div className="flex-1 overflow-auto divide-y divide-white/[0.05] custom-scrollbar">
                <div className="min-w-[640px] divide-y divide-white/[0.05]">
                  {/* Interactive Frame Ruler (0, 20, 40, ..., 120) */}
                  <div className="flex h-6 bg-[#070b10] sticky top-0 z-20">
                    <div className="w-44 lg:w-[var(--left-w,264px)] shrink-0 px-3.5 border-r border-white/[0.06] flex items-center justify-between text-[10px] text-[#475569]">
                      <span className="uppercase tracking-wider text-[9px] font-semibold">Faixas</span>
                      <span className="font-mono tabular-nums text-[#5eead4]">
                        {Math.round(currentFrame)}f
                      </span>
                    </div>
                    <div
                      onPointerDown={(e) => {
                        setScrubbingRuler(true);
                        e.currentTarget.setPointerCapture(e.pointerId);
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        onSetCurrentFrame(Math.round(pct * totalFrames));
                      }}
                      onPointerMove={(e) => {
                        if (!scrubbingRuler) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        onSetCurrentFrame(Math.round(pct * totalFrames));
                      }}
                      onPointerUp={() => setScrubbingRuler(false)}
                      className="relative flex-1 bg-[#070b10] cursor-ew-resize select-none overflow-hidden"
                    >
                      {[0, 20, 40, 60, 80, 100, 120].map((tickFrame) => {
                        const ratio = Math.min(1, tickFrame / Math.max(1, totalFrames));
                        return (
                          <div
                            key={tickFrame}
                            style={{ left: `${ratio * 100}%` }}
                            className="absolute top-0 bottom-0 flex flex-col justify-end pointer-events-none"
                          >
                            <div className="w-px h-1.5 bg-white/[0.15]" />
                            <span
                              className={`absolute top-1 text-[9px] font-mono tabular-nums text-[#475569] ${
                                ratio === 1 ? '-translate-x-full pr-1' : ratio > 0 ? '-translate-x-1/2' : 'pl-1'
                              }`}
                            >
                              {tickFrame}
                            </span>
                          </div>
                        );
                      })}
                      {/* Storyboard & Blocking Markers (Intro, Build-Up, Hero Reveal, Outro) */}
                      {storyboardMarkers.map((marker) => {
                        const pct = Math.max(0, Math.min(100, (marker.frame / Math.max(1, totalFrames)) * 100));
                        return (
                          <button
                            key={marker.id}
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSetCurrentFrame(marker.frame);
                            }}
                            style={{ left: `${pct}%`, borderColor: marker.color }}
                            title={`${marker.label} (Frame ${marker.frame})`}
                            className="absolute top-0.5 -translate-x-1/2 px-1.5 py-0 rounded bg-[#18181b]/95 border text-[8px] font-semibold text-white hover:brightness-125 z-10 whitespace-nowrap"
                          >
                            {marker.label}
                          </button>
                        );
                      })}
                      {/* Draggable Playhead Needle */}
                      <div
                        style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                        className="absolute top-0 bottom-0 w-px bg-[#5eead4] pointer-events-none"
                      >
                        <div className="w-2 h-2 -translate-x-1/2 rounded-b-sm bg-[#5eead4]" />
                      </div>
                    </div>
                  </div>

                  {tracks.map((track) => {
                    const trackStrips = strips.filter((s) => s.trackId === track.id);
                    const isSelected = track.id === selectedTrackId;
                    return (
                      <div key={track.id} className="flex h-12">
                        {/* Track Head */}
                        <div
                          onClick={() => onSelectTrack(track.id)}
                          className={`group w-44 lg:w-[var(--left-w,264px)] shrink-0 px-3.5 flex items-center justify-between border-r border-white/[0.06] cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#0e151d]' : 'bg-[#090d13] hover:bg-[#0c121a]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                track.isBase ? 'bg-[#34d399]' : 'bg-[#a78bfa]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold text-white truncate leading-tight">
                                {track.name}
                              </div>
                              <div className="text-[10px] text-[#64748b] leading-tight mt-0.5">
                                {trackStrips.length > 0
                                  ? `${trackStrips.length} clip${trackStrips.length > 1 ? 's' : ''}`
                                  : 'Vazia'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {!track.isBase && (
                              <button
                                type="button"
                                aria-label={track.muted ? 'Ativar faixa' : 'Silenciar faixa'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateTrack(track.id, { muted: !track.muted });
                                }}
                                className={track.muted ? 'text-[#f87171]' : 'text-[#64748b] hover:text-white'}
                              >
                                {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                              </button>
                            )}
                            {!track.isBase && (
                              <button
                                type="button"
                                aria-label="Excluir faixa"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteTrack(track.id);
                                }}
                                className="text-[#64748b] hover:text-[#f87171]"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Track Lane */}
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const clipId = e.dataTransfer.getData('text/clip-id');
                            if (!clipId) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const dropFrame = Math.round(((e.clientX - rect.left) / rect.width) * totalFrames);
                            onAddStrip(clipId, track.id, Math.max(0, dropFrame));
                          }}
                          onClick={(e) => {
                            if (e.target === e.currentTarget) {
                              onSelectStrip(null);
                              const rect = e.currentTarget.getBoundingClientRect();
                              onSetCurrentFrame(
                                Math.round(((e.clientX - rect.left) / rect.width) * totalFrames),
                              );
                            }
                          }}
                          style={
                            trackStrips.length === 0
                              ? {
                                  backgroundImage:
                                    'repeating-linear-gradient(-45deg, transparent, transparent 8px, rgba(255,255,255,0.018) 8px, rgba(255,255,255,0.018) 9px)',
                                }
                              : undefined
                          }
                          className="relative flex-1 bg-[#080c11]"
                        >
                          {trackStrips.length === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-3">
                              <span className="text-[11px] text-[#475569] truncate">
                                Arraste um movimento para criar uma camada
                              </span>
                            </div>
                          )}

                          {/* Playhead */}
                          <div
                            style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                            className="absolute top-0 bottom-0 w-px bg-[#5eead4] z-10 pointer-events-none"
                          />

                          {trackStrips.map((s) => {
                            const leftPct = (s.startFrame / Math.max(1, totalFrames)) * 100;
                            const widthPct =
                              ((s.endFrame - s.startFrame) / Math.max(1, totalFrames)) * 100;
                            const isSel = s.id === selectedStripId;
                            return (
                              <div
                                key={s.id}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  onSelectStrip(s.id);
                                  setDraggingStrip({
                                    id: s.id,
                                    mode: 'move',
                                    startX: e.clientX,
                                    origStart: s.startFrame,
                                    origEnd: s.endFrame,
                                  });
                                }}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.max(4, widthPct)}%`,
                                  backgroundColor: `${s.color}24`,
                                  borderColor: isSel ? '#ffffff' : `${s.color}90`,
                                }}
                                className="absolute top-1.5 bottom-1.5 rounded-lg border px-2.5 flex flex-col justify-center cursor-move overflow-hidden transition-colors"
                              >
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    onSelectStrip(s.id);
                                    setDraggingStrip({
                                      id: s.id,
                                      mode: 'trimL',
                                      startX: e.clientX,
                                      origStart: s.startFrame,
                                      origEnd: s.endFrame,
                                    });
                                  }}
                                  className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/30"
                                />
                                <span className="truncate text-[11px] font-semibold text-white leading-tight">
                                  {s.name}
                                </span>
                                <span className="truncate text-[9px] font-mono text-[#94a3b8] leading-tight mt-0.5 tabular-nums">
                                  {formatFrameTimecode(s.startFrame, fps)}–{formatFrameTimecode(s.endFrame, fps)}
                                </span>
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    onSelectStrip(s.id);
                                    setDraggingStrip({
                                      id: s.id,
                                      mode: 'trimR',
                                      startX: e.clientX,
                                      origStart: s.startFrame,
                                      origEnd: s.endFrame,
                                    });
                                  }}
                                  className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/30"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 7.2 GRAPH EDITOR (Skeleton Channel Tree + F-Curve Canvas) */}
          {viewMode === 'graph' && (
            <div
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'F9') {
                  e.preventDefault();
                  applyInterpolation('easeInOut');
                  return;
                }
                if (!selectedKeyframe) return;
                if (e.shiftKey && e.key.toLowerCase() === 'd') {
                  e.preventDefault();
                  if (selectedKeyframe.targetKind === 'object' && selectedKeyframe.targetId && onAddMotionKeyframeAt) {
                    onAddMotionKeyframeAt(
                      Math.min(totalFrames, selectedKeyframe.frame + 2),
                      selectedKeyframe.targetId,
                      selectedKeyframe.channel,
                      selectedKeyframe.value,
                    );
                  } else {
                    onAddKeyframeAt(
                      Math.min(totalFrames, selectedKeyframe.frame + 2),
                      selectedKeyframe.bone,
                      selectedKeyframe.channel,
                      selectedKeyframe.value,
                    );
                  }
                } else if (e.key.toLowerCase() === 'g') {
                  e.preventDefault();
                  onUpdateKeyframe(selectedKeyframe.id, {
                    frame: Math.min(totalFrames, selectedKeyframe.frame + 1),
                  });
                } else if (e.key.toLowerCase() === 'r') {
                  e.preventDefault();
                  onUpdateKeyframe(selectedKeyframe.id, { value: 0 });
                } else if (e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  onUpdateKeyframe(selectedKeyframe.id, {
                    value: Math.round(selectedKeyframe.value * 1.1 * 10) / 10,
                  });
                }
              }}
              className="flex-1 flex flex-col min-h-0 relative focus:outline-none"
            >
              {/* Row 1: Curves / Search / Filter | Channel / Key / Frame / Value / Handles / To the next / Pivot / Smooth / Cursor */}
              <div className="px-3 py-1 bg-white/[0.02] border-b border-white/[0.08] flex items-center justify-between gap-2 text-[10px] overflow-x-auto shrink-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setShowCurves((s) => !s)}
                    className={`px-2 py-0.5 rounded-full border font-semibold transition-colors ${
                      showCurves
                        ? 'bg-[#00D2FF]/15 border-[#00D2FF]/45 text-[#00D2FF]'
                        : 'bg-white/[0.04] border-white/[0.08] text-slate-400'
                    }`}
                  >
                    CURVES
                  </button>
                  <div className="relative">
                    <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      value={channelSearch}
                      onChange={(e) => setChannelSearch(e.target.value)}
                      placeholder="Search"
                      className="w-24 pl-6 pr-2 py-0.5 rounded-full bg-black/30 border border-white/10 text-slate-200 focus:outline-none focus:border-[#00D2FF]"
                    />
                  </div>
                  <select
                    value={channelFilter}
                    onChange={(e) =>
                      setChannelFilter(e.target.value as 'all' | 'body' | 'fingers' | 'keyed' | 'selected')
                    }
                    className="px-2 py-0.5 rounded-full bg-black/30 border border-white/10 text-slate-200"
                  >
                    <option value="all">ALL</option>
                    <option value="body">Body</option>
                    <option value="fingers">Fingers</option>
                    <option value="keyed">Keyed</option>
                    <option value="selected">Selected</option>
                  </select>
                </div>

                {/* Channel / Key / Frame / Value */}
                <div className="flex items-center gap-1.5 shrink-0 border-l border-white/[0.08] pl-2">
                  <span
                    title={getHonestLabel('honest.graphChannel.tooltip')}
                    className="text-slate-400 font-medium select-none"
                  >
                    Channel:
                  </span>
                  <span
                    title={getHonestLabel('honest.graphKey.tooltip')}
                    className="text-amber-300/80 font-medium select-none"
                  >
                    Key
                  </span>
                  <span className="text-slate-400">Frame</span>
                  <input
                    type="number"
                    value={selectedKeyframe ? selectedKeyframe.frame : Math.round(currentFrame)}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      if (selectedKeyframe) onUpdateKeyframe(selectedKeyframe.id, { frame: v });
                      else onSetCurrentFrame(v);
                    }}
                    className="w-11 px-1 py-0.5 rounded-full bg-black/30 border border-white/10 font-mono text-slate-100 text-center"
                  />
                  <span className="text-slate-400">Value</span>
                  <input
                    type="number"
                    step={0.5}
                    value={selectedKeyframe ? selectedKeyframe.value : 0}
                    onChange={(e) => {
                      if (selectedKeyframe) {
                        onUpdateKeyframe(selectedKeyframe.id, { value: Number(e.target.value) || 0 });
                      }
                    }}
                    className="w-12 px-1 py-0.5 rounded-full bg-black/30 border border-white/10 font-mono text-slate-100 text-center"
                  />
                </div>

                {/* Handles */}
                <div className="flex items-center gap-1 shrink-0 border-l border-white/[0.08] pl-2">
                  <span className="text-slate-400 mr-0.5">Handles</span>
                  {(['free', 'vector', 'aligned', 'auto', 'clamped'] as HandleType[]).map((h) => {
                    const active = selectedKeyframe?.handleType === h;
                    return (
                      <button
                        key={h}
                        onClick={() =>
                          selectedKeyframe && onUpdateKeyframe(selectedKeyframe.id, { handleType: h })
                        }
                        className={`px-2 py-0.5 rounded-full capitalize border transition-colors ${
                          active
                            ? 'bg-[#00D2FF]/20 border-[#00D2FF] text-[#00D2FF]'
                            : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>

                {/* Pivot / Smooth / Cursor */}
                <div className="flex items-center gap-1.5 shrink-0 border-l border-white/[0.08] pl-2 relative">
                  <span
                    title={getHonestLabel('honest.graphPivot.tooltip')}
                    className="text-slate-400 flex items-center gap-1 opacity-60"
                  >
                    <span>Pivot</span>
                    <span className="px-1 py-0.2 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[8px]">
                      {getHonestLabel('badge.comingSoon')}
                    </span>
                  </span>
                  <select
                    disabled
                    aria-disabled="true"
                    title={getHonestLabel('honest.graphPivot.tooltip')}
                    aria-label={getHonestLabel('honest.graphPivot.tooltip')}
                    value={pivotMode}
                    onChange={(e) => setPivotMode(e.target.value as typeof pivotMode)}
                    className="px-2 py-0.5 rounded-full bg-black/30 border border-white/10 text-slate-400 opacity-55 cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                  >
                    <option value="Bounding Box Center">Bounding Box Center</option>
                    <option value="Individual Origins">Individual Origins</option>
                    <option value="2D Cursor">2D Cursor</option>
                  </select>

                  <div className="relative">
                    <button
                      onClick={() => setSmoothOpen((s) => !s)}
                      className="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-slate-200 hover:border-[#00D2FF]/50"
                    >
                      Smooth ▾
                    </button>
                    {smoothOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-40 studio-glass-popover rounded-2xl p-1.5 z-50 space-y-0.5">
                        <button
                          onClick={() => {
                            if (selectedKeyframe) {
                              onUpdateKeyframe(selectedKeyframe.id, {
                                easing: 'easeInOut',
                                handleType: 'auto',
                                value: Math.round(selectedKeyframe.value * 0.85 * 10) / 10,
                              });
                            }
                            setSmoothOpen(false);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#232834] text-slate-200"
                        >
                          Smooth Keys
                        </button>
                        <button
                          onClick={() => {
                            if (selectedKeyframe) {
                              onUpdateKeyframe(selectedKeyframe.id, { handleType: 'clamped' });
                            }
                            setSmoothOpen(false);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#232834] text-slate-200"
                        >
                          Flatten Handles
                        </button>
                        <button
                          onClick={() => {
                            const clip = activeClip ?? allClips[0];
                            if (clip) {
                              const sampleF = Math.round(currentFrame);
                              const p = evaluateClipAtFrame(clip, sampleF);
                              onAddKeyframeAt(
                                sampleF,
                                effectiveBone,
                                'rotX',
                                Math.round(sampleChannelFromPose(p, effectiveBone, 'rotX') * 10) / 10,
                              );
                            }
                            setSmoothOpen(false);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-[#232834] text-cyan-300"
                        >
                          Bake Key at Frame
                        </button>
                      </div>
                    )}
                  </div>

                  <span className="text-slate-400">Cursor</span>
                  <input
                    type="number"
                    value={cursorFrame}
                    onChange={(e) => setCursorFrame(Number(e.target.value) || 0)}
                    className="w-10 px-1 py-0.5 rounded bg-[#0d1014] border border-[#262b34] font-mono text-slate-100 text-center"
                  />
                </div>
              </div>

              {/* Row 2: Hint Bar + Normalize / FIT / FIT KEYS */}
              <div className="px-2.5 py-1 bg-[#12151b] border-b border-[#222730] flex items-center justify-between gap-2 text-[10px] shrink-0">
                <span className="text-slate-500 truncate">
                  Right-click: the menu · G move · R rotate · S scale · Shift+D duplicate · Shift+right-click the 2D cursor · middle-drag moves the view · wheel zooms
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setNormalizeGraph(!normalizeGraph)}
                    className={`px-2 py-0.5 rounded border ${
                      normalizeGraph
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-[#1a1f28] border-[#2a303c] text-slate-300'
                    }`}
                  >
                    Normalize
                  </button>
                  <button
                    onClick={() => {
                      setGraphZoom(1);
                      setGraphPan({ x: 0, y: 0 });
                    }}
                    className="px-2 py-0.5 rounded bg-[#1a1f28] border border-[#2a303c] text-slate-200 hover:border-cyan-400/50"
                  >
                    FIT
                  </button>
                  <button
                    onClick={() => {
                      setGraphZoom(1.15);
                      setGraphPan({ x: 0, y: 0 });
                    }}
                    className="px-2 py-0.5 rounded bg-[#1a1f28] border border-[#2a303c] text-slate-200 hover:border-cyan-400/50"
                  >
                    FIT KEYS
                  </button>
                </div>
              </div>

              {/* Split Body: Skeleton Channel Tree + F-Curve Canvas */}
              <div className="flex-1 flex min-h-0">
                {/* Left Skeleton Channel Sidebar */}
                <div className="w-60 shrink-0 border-r border-[#252a33] bg-[#14171c] flex flex-col min-h-0">
                  <div className="px-2 py-1 border-b border-[#222730] bg-[#161a21] flex items-center justify-between text-[10px] shrink-0">
                    <span className="font-semibold text-cyan-300">
                      {activeLayer?.name ?? 'Base'}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {filteredSkeletonBones.length} of {SKELETON_CHANNEL_COUNT}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-[#1b2028] text-[10px]">
                    {selectedMotionObject && (
                      <div className="bg-[#0e1924] border-b border-cyan-500/25 p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[#5eead4] truncate">
                            {selectedMotionObject.name}
                          </span>
                          <span className="text-[9px] font-mono text-slate-400">
                            {selectedMotionObject.dimensionMode}
                          </span>
                        </div>
                        {OBJECT_CHANNEL_GROUPS.map((grp) => (
                          <div key={grp.title} className="space-y-0.5">
                            <div className="text-[9px] uppercase tracking-wider text-slate-400">
                              {grp.title}
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {grp.channels.map((ch) => {
                                const on = enabledObjectChannels.includes(ch.key);
                                return (
                                  <button
                                    key={ch.key}
                                    type="button"
                                    onClick={() => toggleObjectChannel(ch.key)}
                                    className={`px-1 py-0.5 rounded border text-[9px] font-mono flex items-center justify-center gap-1 ${
                                      on
                                        ? 'bg-cyan-500/20 border-cyan-400/50 text-white'
                                        : 'bg-[#0c1118] border-white/[0.08] text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: CHANNEL_COLORS[ch.key] }}
                                    />
                                    <span>{ch.label.split(' ')[1]}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {filteredSkeletonBones.map((sb) => {
                      const isSel = activeSkeletonId === sb.id || sb.mappedBone === effectiveBone;
                      const chs = enabledBoneChannels[sb.id] ?? [];
                      return (
                        <div key={sb.id} className={isSel ? 'bg-[#172830]/60' : 'hover:bg-[#191d25]'}>
                          <div
                            onClick={() => {
                              setActiveSkeletonId(sb.id);
                              onSelectBone(sb.mappedBone);
                            }}
                            className="px-2 py-1 flex items-center justify-between gap-1 cursor-pointer"
                          >
                            <span
                              className={`truncate font-medium ${
                                activeSkeletonId === sb.id ? 'text-cyan-300' : 'text-slate-200'
                              }`}
                            >
                              {sb.label}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              {(
                                [
                                  ['rotW', 'W', 'text-purple-400 bg-purple-500/20 border-purple-500/40'],
                                  ['rotX', 'X', 'text-red-400 bg-red-500/20 border-red-500/40'],
                                  ['rotY', 'Y', 'text-emerald-400 bg-emerald-500/20 border-emerald-500/40'],
                                  ['rotZ', 'Z', 'text-sky-400 bg-sky-500/20 border-sky-500/40'],
                                ] as const
                              ).map(([chKey, letter, activeCls]) => {
                                const on = chs.includes(chKey);
                                return (
                                  <button
                                    key={chKey}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveSkeletonId(sb.id);
                                      onSelectBone(sb.mappedBone);
                                      toggleSkeletonChannel(sb.id, chKey);
                                    }}
                                    className={`w-4 h-4 rounded-sm border text-[9px] font-mono flex items-center justify-center ${
                                      on
                                        ? activeCls
                                        : 'bg-[#0e1116] border-[#252a33] text-slate-500 hover:text-slate-300'
                                    }`}
                                  >
                                    {letter}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Pelvis Location cm channels */}
                          {sb.hasLocation && (
                            <div className="pl-4 pr-2 pb-1 space-y-0.5 bg-[#11141a]">
                              {(
                                [
                                  ['posX', 'X Location'],
                                  ['posY', 'Y Location'],
                                  ['posZ', 'Z Location'],
                                ] as const
                              ).map(([posKey, posLbl]) => {
                                const on = chs.includes(posKey);
                                return (
                                  <button
                                    key={posKey}
                                    onClick={() => {
                                      setActiveSkeletonId(sb.id);
                                      onSelectBone(sb.mappedBone);
                                      toggleSkeletonChannel(sb.id, posKey);
                                    }}
                                    className={`w-full px-1.5 py-0.5 rounded flex items-center justify-between text-[9px] ${
                                      on
                                        ? 'bg-cyan-500/15 text-cyan-200'
                                        : 'text-slate-400 hover:bg-[#191e27]'
                                    }`}
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{ backgroundColor: CHANNEL_COLORS[posKey] }}
                                      />
                                      <span>{posLbl}</span>
                                    </span>
                                    <span className="text-slate-500 font-mono">cm</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Frame Ruler + SVG F-Curve Area */}
                <div className="flex-1 flex flex-col min-w-0 bg-[#0d1015] relative overflow-hidden">
                  {/* Frame Number Ruler */}
                  <div
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = (e.clientX - rect.left) * (svgW / rect.width);
                      onSetCurrentFrame(xToFrame(relX));
                    }}
                    className="h-5 bg-[#12161d] border-b border-[#222730] relative cursor-pointer shrink-0 select-none"
                  >
                    {Array.from({ length: 24 }, (_, i) => {
                      const f = Math.max(1, Math.round((i / 23) * totalFrames));
                      const pct = (frameToX(f) / svgW) * 100;
                      if (pct < 0 || pct > 100) return null;
                      const isCur = Math.abs(Math.round(currentFrame) - f) <= 1;
                      return (
                        <span
                          key={i}
                          style={{ left: `${pct}%` }}
                          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-mono tabular-nums px-1 rounded-sm ${
                            isCur ? 'bg-slate-200 text-black font-bold' : 'text-slate-500'
                          }`}
                        >
                          {f}
                        </span>
                      );
                    })}
                  </div>

                  {/* SVG Curve Canvas */}
                  <div
                    className="flex-1 overflow-hidden relative"
                    onWheel={(e) => {
                      e.preventDefault();
                      setGraphZoom((z) =>
                        Math.max(0.5, Math.min(3, Math.round((z - e.deltaY * 0.001) * 100) / 100)),
                      );
                    }}
                  >
                    <svg
                      width="100%"
                      height="100%"
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      preserveAspectRatio="none"
                      className="block w-full h-full"
                      onContextMenu={(e) => {
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const sx = ((e.clientX - rect.left) / rect.width) * svgW;
                        const sy = ((e.clientY - rect.top) / rect.height) * svgH;
                        const f = xToFrame(sx);
                        const v = yToVal(sy);
                        if (e.shiftKey) {
                          setCursorFrame(f);
                          setCursorValue(v);
                        } else {
                          setGraphMenu({ x: e.clientX, y: e.clientY, frame: f, val: v });
                        }
                      }}
                      onDoubleClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const sx = ((e.clientX - rect.left) / rect.width) * svgW;
                        const sy = ((e.clientY - rect.top) / rect.height) * svgH;
                        if (selectedMotionObject && onAddMotionKeyframeAt) {
                          const objCh = enabledObjectChannels[0] ?? 'posX';
                          onAddMotionKeyframeAt(xToFrame(sx), selectedMotionObject.id, objCh, yToVal(sy));
                        } else {
                          const firstCh = activePlottedPairs[0]?.channel ?? 'rotX';
                          onAddKeyframeAt(xToFrame(sx), effectiveBone, firstCh, yToVal(sy));
                        }
                      }}
                      onPointerDown={(e) => {
                        setGraphMenu(null);
                        if (e.button === 1) {
                          e.preventDefault();
                          setPanDrag({
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: graphPan.x,
                            origY: graphPan.y,
                          });
                        }
                      }}
                      onPointerMove={(e) => {
                        if (panDrag) {
                          setGraphPan({
                            x: panDrag.origX + (e.clientX - panDrag.startX),
                            y: panDrag.origY + (e.clientY - panDrag.startY),
                          });
                          return;
                        }
                        if (!draggingKeyId) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const sx = ((e.clientX - rect.left) / rect.width) * svgW;
                        const sy = ((e.clientY - rect.top) / rect.height) * svgH;
                        onUpdateKeyframe(draggingKeyId, {
                          frame: xToFrame(sx),
                          value: yToVal(sy),
                        });
                      }}
                      onPointerUp={() => {
                        setDraggingKeyId(null);
                        setPanDrag(null);
                      }}
                    >
                      {/* Zero line & vertical grid */}
                      <line
                        x1={0}
                        y1={valToY(0)}
                        x2={svgW}
                        y2={valToY(0)}
                        stroke="var(--graph-zero-line)"
                        strokeDasharray="4 4"
                      />
                      {Array.from({ length: 13 }, (_, i) => {
                        const f = Math.round((i / 12) * totalFrames);
                        const x = frameToX(f);
                        return <line key={f} x1={x} y1={0} x2={x} y2={svgH} stroke="var(--graph-grid-line)" />;
                      })}

                      {/* 2D Cursor Crosshair */}
                      <g opacity={0.65}>
                        <line
                          x1={frameToX(cursorFrame)}
                          y1={valToY(cursorValue) - 8}
                          x2={frameToX(cursorFrame)}
                          y2={valToY(cursorValue) + 8}
                          stroke="var(--accent-secondary)"
                          strokeWidth="1"
                        />
                        <line
                          x1={frameToX(cursorFrame) - 8}
                          y1={valToY(cursorValue)}
                          x2={frameToX(cursorFrame) + 8}
                          y2={valToY(cursorValue)}
                          stroke="var(--accent-secondary)"
                          strokeWidth="1"
                        />
                      </g>

                      {/* Playhead */}
                      <line
                        x1={frameToX(currentFrame)}
                        y1={0}
                        x2={frameToX(currentFrame)}
                        y2={svgH}
                        stroke="var(--accent-primary)"
                        strokeWidth="1.5"
                      />

                      {/* Live Sampled Curves + Editable Keyframe Curves */}
                      {showCurves &&
                        activePlottedPairs.map((pair) => {
                          const chKeys = keyframes.filter(
                            (k) =>
                              (!k.targetKind || k.targetKind === 'bone') &&
                              k.bone === pair.bone &&
                              k.channel === pair.channel,
                          );
                          const livePath = buildClipSamplePath(pair.bone, pair.channel);
                          const keyPath = chKeys.length >= 2 ? buildCurvePath(chKeys) : '';
                          return (
                            <g key={`${pair.skelId}-${pair.channel}`}>
                              {livePath && (
                                <path
                                  d={livePath}
                                  fill="none"
                                  stroke={CHANNEL_COLORS[pair.channel]}
                                  strokeWidth="1.35"
                                  strokeDasharray={keyPath ? '3 3' : undefined}
                                  opacity={keyPath ? 0.38 : 0.78}
                                />
                              )}
                              {keyPath && (
                                <path
                                  d={keyPath}
                                  fill="none"
                                  stroke={CHANNEL_COLORS[pair.channel]}
                                  strokeWidth="2"
                                  opacity={0.92}
                                />
                              )}
                            </g>
                          );
                        })}

                      {/* Selected Motion Object F-Curves */}
                      {showCurves &&
                        selectedMotionObject &&
                        enabledObjectChannels.map((ch) => {
                          const objKeys = keyframes.filter(
                            (k) =>
                              k.targetKind === 'object' &&
                              k.targetId === selectedMotionObject.id &&
                              k.channel === ch,
                          );
                          const baseVal = getMotionChannelValue(selectedMotionObject, ch);
                          const samplePts: string[] = [];
                          const samples = 48;
                          for (let i = 0; i <= samples; i++) {
                            const f = (i / samples) * totalFrames;
                            const val =
                              evaluateMotionKeyframeChannel(
                                keyframes,
                                selectedMotionObject.id,
                                ch,
                                f,
                              ) ?? baseVal;
                            const v = normalizeGraph ? Math.max(-1, Math.min(1, val / 90)) : val;
                            samplePts.push(`${i === 0 ? 'M' : 'L'} ${frameToX(f).toFixed(1)} ${valToY(v).toFixed(1)}`);
                          }
                          const keyPath = objKeys.length >= 2 ? buildCurvePath(objKeys) : '';
                          return (
                            <g key={`obj-${selectedMotionObject.id}-${ch}`}>
                              <path
                                d={keyPath || samplePts.join(' ')}
                                fill="none"
                                stroke={CHANNEL_COLORS[ch]}
                                strokeWidth={objKeys.length >= 2 ? '2.2' : '1.4'}
                                opacity={objKeys.length >= 2 ? 0.96 : 0.55}
                              />
                            </g>
                          );
                        })}

                      {/* Keyframe Handles / Diamonds */}
                      {visibleKeyframes.map((k) => {
                        const cx = frameToX(k.frame);
                        const cy = valToY(normalizeGraph ? Math.max(-1, Math.min(1, k.value / 90)) : k.value);
                        const sel = selectedKeyIds.includes(k.id);
                        return (
                          <g
                            key={k.id}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectKeyIds([k.id]);
                              setDraggingKeyId(k.id);
                            }}
                            className="cursor-pointer"
                          >
                            <polygon
                              points={`${cx},${cy - 5} ${cx + 5},${cy} ${cx},${cy + 5} ${cx - 5},${cy}`}
                              fill={sel ? 'var(--text-strong)' : CHANNEL_COLORS[k.channel]}
                              stroke="var(--surface-input)"
                              strokeWidth="1.5"
                            />
                          </g>
                        );
                      })}
                    </svg>

                    {/* Right-Click Context Menu */}
                    {graphMenu && (
                      <div
                        style={{ left: Math.min(window.innerWidth - 180, graphMenu.x), top: Math.min(window.innerHeight - 160, graphMenu.y) }}
                        className="fixed w-44 studio-glass-popover rounded-2xl p-1.5 z-50 text-[11px] space-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedMotionObject && onAddMotionKeyframeAt) {
                              onAddMotionKeyframeAt(
                                graphMenu.frame,
                                selectedMotionObject.id,
                                enabledObjectChannels[0] ?? 'posX',
                                graphMenu.val,
                              );
                            } else {
                              onAddKeyframeAt(
                                graphMenu.frame,
                                effectiveBone,
                                activePlottedPairs[0]?.channel ?? 'rotX',
                                graphMenu.val,
                              );
                            }
                            setGraphMenu(null);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-surface-button text-text-primary"
                        >
                          Insert Key at f{graphMenu.frame}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCursorFrame(graphMenu.frame);
                            setCursorValue(graphMenu.val);
                            setGraphMenu(null);
                          }}
                          className="w-full text-left px-2 py-1 rounded hover:bg-surface-button text-text-primary"
                        >
                          Place 2D Cursor Here
                        </button>
                        {selectedKeyframe && (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedKeyframe.targetKind === 'object' && selectedKeyframe.targetId && onAddMotionKeyframeAt) {
                                onAddMotionKeyframeAt(
                                  Math.min(totalFrames, selectedKeyframe.frame + 2),
                                  selectedKeyframe.targetId,
                                  selectedKeyframe.channel,
                                  selectedKeyframe.value,
                                );
                              } else {
                                onAddKeyframeAt(
                                  Math.min(totalFrames, selectedKeyframe.frame + 2),
                                  selectedKeyframe.bone,
                                  selectedKeyframe.channel,
                                  selectedKeyframe.value,
                                );
                              }
                              setGraphMenu(null);
                            }}
                            className="w-full text-left px-2 py-1 rounded hover:bg-surface-button text-accent-primary-text"
                          >
                            Duplicate Key (Shift+D)
                          </button>
                        )}
                        {selectedKeyframe && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSelectedKeys();
                              setGraphMenu(null);
                            }}
                            className="w-full text-left px-2 py-1 rounded hover:bg-status-danger-bg text-status-danger-text"
                          >
                            Delete Selected Key
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7.3 KEYS (Dope Sheet) */}
          {viewMode === 'keys' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-surface-control-deep">
              {/* Summary Row */}
              <div className="h-6 flex items-center border-b border-border-panel bg-surface-elevated text-[10px]">
                <div className="w-44 shrink-0 px-2 font-semibold text-status-warning-text border-r border-border-panel">
                  Summary ({keyframes.length} keys)
                </div>
                <div className="relative flex-1 h-full">
                  {Array.from(new Set(keyframes.map((k) => k.frame))).map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-label={`Jump to keyframe ${f}`}
                      onClick={() => onSetCurrentFrame(f)}
                      style={{ left: `${(f / Math.max(1, totalFrames)) * 100}%` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-status-warning text-[11px]"
                    >
                      ◆
                    </button>
                  ))}
                </div>
              </div>

              {/* AL Motion Object Keyframe Channels (Posição, Rotação, Escala) */}
              {motionObjects.map((obj) => {
                const isObjSel = selectedMotionObject?.id === obj.id;
                const objKeys = keyframes.filter(
                  (k) => k.targetKind === 'object' && k.targetId === obj.id && k.layerId === activeLayerId,
                );
                if (!isObjSel && objKeys.length === 0) return null;
                return (
                  <div key={obj.id} className="border-b border-cyan-500/20">
                    <div
                      onClick={() => onSelectMotionObject?.(obj.id)}
                      className={`h-6 flex items-center text-[10px] cursor-pointer ${
                        isObjSel ? 'bg-[#0e242c]' : 'bg-[#0b131d] hover:bg-[#111c28]'
                      }`}
                    >
                      <div className="w-44 shrink-0 px-2 font-semibold text-[#5eead4] border-r border-border-panel truncate flex items-center justify-between">
                        <span className="truncate">{obj.name}</span>
                        <span className="text-[9px] font-mono text-slate-400">({objKeys.length})</span>
                      </div>
                      <div className="relative flex-1 h-full">
                        <div
                          style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                          className="absolute top-0 bottom-0 w-px bg-accent-primary/50 pointer-events-none"
                        />
                        {Array.from(new Set(objKeys.map((k) => k.frame))).map((f) => (
                          <span
                            key={f}
                            style={{ left: `${(f / Math.max(1, totalFrames)) * 100}%` }}
                            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#5eead4] text-[10px]"
                          >
                            ◆
                          </span>
                        ))}
                      </div>
                    </div>

                    {isObjSel &&
                      OBJECT_CHANNEL_GROUPS.map((grp) => (
                        <div key={grp.title}>
                          {grp.channels.map((ch) => {
                            const chKeys = objKeys.filter((k) => k.channel === ch.key);
                            return (
                              <div
                                key={ch.key}
                                className="h-5 flex items-center border-t border-white/[0.04] bg-[#080e16] text-[10px]"
                              >
                                <div className="w-44 shrink-0 pl-4 pr-2 font-mono text-slate-300 border-r border-border-panel flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: CHANNEL_COLORS[ch.key] }}
                                    />
                                    <span>
                                      {grp.title} · {ch.label}
                                    </span>
                                  </span>
                                  {onAddMotionKeyframeAt && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onAddMotionKeyframeAt(
                                          Math.round(currentFrame),
                                          obj.id,
                                          ch.key,
                                          getMotionChannelValue(obj, ch.key),
                                        );
                                      }}
                                      title={`Adicionar keyframe de ${ch.label} no frame atual`}
                                      className="text-slate-400 hover:text-[#5eead4]"
                                    >
                                      +
                                    </button>
                                  )}
                                </div>
                                <div className="relative flex-1 h-full">
                                  <div
                                    style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                                    className="absolute top-0 bottom-0 w-px bg-accent-primary/40 pointer-events-none"
                                  />
                                  {chKeys.map((k) => {
                                    const sel = selectedKeyIds.includes(k.id);
                                    return (
                                      <button
                                        key={k.id}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onSelectKeyIds([k.id]);
                                          onSetCurrentFrame(k.frame);
                                        }}
                                        style={{
                                          left: `${(k.frame / Math.max(1, totalFrames)) * 100}%`,
                                          color: sel ? '#ffffff' : CHANNEL_COLORS[k.channel],
                                        }}
                                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px]"
                                        title={`${ch.label}: ${k.value} @ f${k.frame} (${k.easing})`}
                                      >
                                        ◆
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                  </div>
                );
              })}

              {/* Per-Bone Dope Sheet Rows */}
              {ALL_BONES.map((bone) => {
                const boneKeys = keyframes.filter(
                  (k) => (!k.targetKind || k.targetKind === 'bone') && k.bone === bone && k.layerId === activeLayerId,
                );
                const isBoneSel = bone === effectiveBone && !selectedMotionObject;
                return (
                  <div key={bone}>
                    <div
                      onClick={() => {
                        onSelectMotionObject?.(null);
                        onSelectBone(bone);
                      }}
                      className={`h-6 flex items-center border-b border-border-hairline text-[10px] cursor-pointer ${
                        isBoneSel ? 'bg-surface-row-selected' : 'hover:bg-surface-hover'
                      }`}
                    >
                      <div className="w-44 shrink-0 px-2 font-mono text-text-secondary border-r border-border-panel truncate">
                        {BONE_LABELS[bone]} ({boneKeys.length})
                      </div>
                      <div className="relative flex-1 h-full">
                        <div
                          style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                          className="absolute top-0 bottom-0 w-px bg-accent-primary/50 pointer-events-none"
                        />
                        {boneKeys.map((k) => {
                          const sel = selectedKeyIds.includes(k.id);
                          return (
                            <button
                              key={k.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectKeyIds([k.id]);
                                onSetCurrentFrame(k.frame);
                              }}
                              style={{
                                left: `${(k.frame / Math.max(1, totalFrames)) * 100}%`,
                                color: sel ? 'var(--text-strong)' : CHANNEL_COLORS[k.channel],
                              }}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[11px]"
                              title={`${k.channel}: ${k.value} @ f${k.frame} (${k.easing})`}
                            >
                              ◆
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Expanded Posição / Rotação / Escala sub-channels in Pro Mode for selected bone */}
                    {timelineSkillMode === 'pro' && isBoneSel && (
                      <div className="bg-[#080d14] border-b border-white/[0.06]">
                        {OBJECT_CHANNEL_GROUPS.map((grp) => (
                          <div key={grp.title}>
                            {grp.channels.map((ch) => {
                              const chKeys = boneKeys.filter((k) => k.channel === ch.key);
                              return (
                                <div
                                  key={ch.key}
                                  className="h-5 flex items-center border-t border-white/[0.04] text-[10px]"
                                >
                                  <div className="w-44 shrink-0 pl-4 pr-2 font-mono text-slate-400 border-r border-border-panel flex items-center justify-between">
                                    <span className="flex items-center gap-1.5">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{ backgroundColor: CHANNEL_COLORS[ch.key] }}
                                      />
                                      <span>
                                        {grp.title} · {ch.label}
                                      </span>
                                    </span>
                                  </div>
                                  <div className="relative flex-1 h-full">
                                    <div
                                      style={{ left: `${(currentFrame / Math.max(1, totalFrames)) * 100}%` }}
                                      className="absolute top-0 bottom-0 w-px bg-accent-primary/35 pointer-events-none"
                                    />
                                    {chKeys.map((k) => {
                                      const sel = selectedKeyIds.includes(k.id);
                                      return (
                                        <button
                                          key={k.id}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onSelectKeyIds([k.id]);
                                            onSetCurrentFrame(k.frame);
                                          }}
                                          style={{
                                            left: `${(k.frame / Math.max(1, totalFrames)) * 100}%`,
                                            color: sel ? '#ffffff' : CHANNEL_COLORS[k.channel],
                                          }}
                                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px]"
                                          title={`${ch.label}: ${k.value} @ f${k.frame} (${k.easing})`}
                                        >
                                          ◆
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
