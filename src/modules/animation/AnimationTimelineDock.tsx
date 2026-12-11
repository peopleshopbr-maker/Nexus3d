import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Repeat,
  KeyRound,
  Trash2,
  ChevronDown,
  ChevronUp,
  Circle,
  Film,
  Flag,
  BookmarkPlus,
  Route,
  Footprints,
  ArrowLeftRight,
  X,
} from 'lucide-react';
import { useProjectStore, getActiveScene } from '../../store/projectStore';
import type { ObjectKeyframe } from '../../store/types';
import type { RigifyAnimPreset } from './riggingEngine';
import { Button, IconButton } from '../../components/ui';

export const AnimationTimelineDock: React.FC = () => {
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

  const selectObject = useProjectStore(s => s.selectObject);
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

  const anim = scene.animation || { fps: 24, startFrame: 1, endFrame: 120, currentFrame: 1, keyframes: [] };
  const markers = anim.markers || [];
  const actionSlots = anim.actionSlots || [];
  const selectedObj = selectedId ? scene.objects[selectedId] : undefined;
  const hasRig = Boolean(selectedObj?.rig && selectedObj.rig.bones.length > 0);
  const span = Math.max(1, anim.endFrame - anim.startFrame);

  // Build track rows (active selection + any object/bone that already has keyframes)
  const trackRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        targetId: string;
        boneId?: string;
        label: string;
        keys: ObjectKeyframe[];
      }
    >();

    for (const kf of anim.keyframes) {
      const obj = scene.objects[kf.targetId];
      if (!obj) continue;
      const bone = kf.boneId ? obj.rig?.bones.find(b => b.id === kf.boneId) : undefined;
      const rowKey = `${kf.targetId}::${kf.boneId || ''}`;
      const existing = map.get(rowKey) || {
        key: rowKey,
        targetId: kf.targetId,
        boneId: kf.boneId,
        label: bone ? `${obj.name} → ${bone.name}` : obj.name,
        keys: [],
      };
      existing.keys.push(kf);
      map.set(rowKey, existing);
    }

    if (selectedId && scene.objects[selectedId]) {
      const obj = scene.objects[selectedId];
      const activeBone = selectedBoneId ? obj.rig?.bones.find(b => b.id === selectedBoneId) : undefined;
      const activeRowKey = `${selectedId}::${activeBone ? activeBone.id : ''}`;
      if (!map.has(activeRowKey)) {
        map.set(activeRowKey, {
          key: activeRowKey,
          targetId: selectedId,
          boneId: activeBone?.id,
          label: activeBone ? `${obj.name} → ${activeBone.name}` : obj.name,
          keys: [],
        });
      }
    }

    return Array.from(map.values());
  }, [anim.keyframes, scene.objects, selectedId, selectedBoneId]);

  const frameAtCurrentSelection = useMemo(() => {
    if (!selectedId) return undefined;
    return anim.keyframes.find(
      k =>
        k.targetId === selectedId &&
        (k.boneId || undefined) === (selectedBoneId || undefined) &&
        k.frame === timelineFrame
    );
  }, [anim.keyframes, selectedId, selectedBoneId, timelineFrame]);

  const allKeyFramesSorted = useMemo(() => {
    const set = new Set<number>(anim.keyframes.map(k => k.frame));
    return Array.from(set).sort((a, b) => a - b);
  }, [anim.keyframes]);

  const handleScrubClientX = (clientX: number, persist: boolean) => {
    const el = scrubBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const targetFrame = Math.round((anim.startFrame + ratio * span) * 2) / 2;
    setAnimationFrame(targetFrame, persist);
  };

  const jumpPrevKey = () => {
    const prev = [...allKeyFramesSorted].reverse().find(f => f < timelineFrame);
    setAnimationFrame(prev ?? anim.startFrame, true);
  };

  const jumpNextKey = () => {
    const next = allKeyFramesSorted.find(f => f > timelineFrame);
    setAnimationFrame(next ?? anim.endFrame, true);
  };

  const handleInsertKey = () => {
    if (!selectedId) {
      pushToast('warn', 'Nenhum objeto selecionado', 'Selecione um objeto ou osso para gravar keyframe.');
      return;
    }
    const obj = scene.objects[selectedId];
    const useBone = selectedBoneId && obj?.rig?.bones.some(b => b.id === selectedBoneId) ? selectedBoneId : undefined;
    insertKeyframe({
      targetId: selectedId,
      boneId: useBone,
      frame: timelineFrame,
      interpolation: interpMode,
    });
  };

  const playheadPct = Math.max(0, Math.min(100, ((timelineFrame - anim.startFrame) / span) * 100));

  const rulerTicks = useMemo(() => {
    const step = span <= 60 ? 5 : span <= 180 ? 10 : 25;
    const ticks: number[] = [];
    for (let f = anim.startFrame; f <= anim.endFrame; f += step) {
      ticks.push(f);
    }
    return ticks;
  }, [anim.startFrame, anim.endFrame, span]);

  return (
    <section className="shrink-0 bg-[#141415]/96 border-t border-[#414141]/55 flex flex-col z-20 select-none">
      {/* Compact Header / Transport Controls (Blender Timeline Style) */}
      <div className="h-9 px-2.5 flex items-center justify-between gap-2 border-b border-[#414141]/40 text-xs">
        {/* Left: Label + Expand */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTimelineExpanded(!timelineExpanded)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-[6px] hover:bg-white/6 text-[#BDBDBD] hover:text-white cursor-pointer"
            title={timelineExpanded ? 'Recolher Timeline' : 'Expandir Timeline'}
          >
            <Film className="w-3.5 h-3.5 text-[#4169E1]" />
            <span className="font-medium text-[11px]">Timeline</span>
            {timelineExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>

          <button
            type="button"
            onClick={() => setAutoKeyEnabled(!autoKeyEnabled)}
            title="Auto Keying: grava keyframes automaticamente ao mover ou posar"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-medium border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              autoKeyEnabled
                ? 'bg-[#E5484D]/25 border-[#E5484D]/60 text-[#fca5a5]'
                : 'bg-[#0C0C0D] border-[#414141]/50 text-[#8A8A8A] hover:text-[#F2F2F2]'
            }`}
          >
            <Circle className={`w-2.5 h-2.5 ${autoKeyEnabled ? 'fill-[#E5484D] text-[#E5484D]' : ''}`} />
            <span>Auto-Key</span>
          </button>

          <button
            type="button"
            onClick={toggleMotionTrails}
            title="Mostrar trajetória 3D (Motion Trails) do objeto/osso selecionado"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-medium border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              motionTrailsEnabled
                ? 'bg-[#4169E1]/25 border-[#4169E1]/60 text-white'
                : 'bg-[#0C0C0D] border-[#414141]/50 text-[#8A8A8A] hover:text-[#F2F2F2]'
            }`}
          >
            <Route className="w-3 h-3" />
            <span className="hidden lg:inline">Trails</span>
          </button>

          <button
            type="button"
            onClick={toggleFootLock}
            title="Travar pés no chão (Foot Lock Y >= 0) durante ciclos de animação"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-medium border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              footLockEnabled
                ? 'bg-[#4169E1]/25 border-[#4169E1]/60 text-white'
                : 'bg-[#0C0C0D] border-[#414141]/50 text-[#8A8A8A] hover:text-[#F2F2F2]'
            }`}
          >
            <Footprints className="w-3 h-3" />
            <span className="hidden lg:inline">Foot Lock</span>
          </button>

          <select
            value={interpMode}
            onChange={e => {
              const mode = e.target.value as 'bezier' | 'linear' | 'constant';
              setInterpMode(mode);
              if (frameAtCurrentSelection) {
                updateKeyframeInterpolation(frameAtCurrentSelection.id, mode);
              }
            }}
            title="Curva de Interpolação F-Curve"
            className="h-6 px-1.5 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/50 text-[10px] text-[#BDBDBD] focus:outline-none cursor-pointer"
          >
            <option value="bezier">Bézier (Suave)</option>
            <option value="linear">Linear</option>
            <option value="constant">Constante (Step)</option>
          </select>
        </div>

        {/* Center: Playback Transport */}
        <div className="flex items-center gap-1">
          <IconButton onClick={() => setAnimationFrame(anim.startFrame, true)} label="Ir para o início">
            <SkipBack className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={jumpPrevKey} label="Keyframe anterior">
            <ChevronLeft className="w-3.5 h-3.5" />
          </IconButton>
          <button
            type="button"
            onClick={() => setTimelinePlaying(!isPlayingTimeline)}
            title="Reproduzir / Pausar (Espaço)"
            className={`h-7 px-3 rounded-[6px] flex items-center gap-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              isPlayingTimeline ? 'bg-[#E0A93B] text-black' : 'bg-[#4169E1] text-white hover:bg-[#3256C7]'
            }`}
          >
            {isPlayingTimeline ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlayingTimeline ? 'Pausar' : 'Play'}</span>
          </button>
          <IconButton onClick={jumpNextKey} label="Próximo Keyframe">
            <ChevronRight className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={() => setAnimationFrame(anim.endFrame, true)} label="Ir para o fim">
            <SkipForward className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton active={timelineLoop} onClick={() => setTimelineLoop(!timelineLoop)} label="Repetir em Loop">
            <Repeat className="w-3.5 h-3.5" />
          </IconButton>
        </div>

        {/* Right: Keyframe Buttons, Sub-frame step & Frame/Range/FPS */}
        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <Button size="xs" variant="secondary" onClick={handleInsertKey} title="Gravar Keyframe (I)" className="whitespace-nowrap shrink-0">
            <KeyRound className="w-3 h-3 text-[#E0A93B]" />
            <span>+ Key (I)</span>
          </Button>
          {frameAtCurrentSelection && (
            <IconButton
              onClick={() => deleteKeyframe(frameAtCurrentSelection.id)}
              label="Apagar keyframe neste frame"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#E5484D]" />
            </IconButton>
          )}
          <Button
            size="xs"
            variant="ghost"
            onClick={() => addTimelineMarker(timelineFrame, `M${markers.length + 1}`)}
            title="Adicionar Marcador de Cena no frame atual"
            className="whitespace-nowrap shrink-0"
          >
            <Flag className="w-3 h-3 text-[#38BDF8]" />
            <span className="hidden xl:inline">+ Marcador</span>
          </Button>

          <div className="flex items-center gap-0.5 ml-1">
            <button
              type="button"
              onClick={() => setAnimationFrame(timelineFrame - 0.5, true)}
              title="Voltar 0.5 sub-frame"
              className="h-6 px-1 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/45 text-[#8A8A8A] hover:text-white cursor-pointer"
            >
              -0.5
            </button>
            <input
              type="number"
              step={0.5}
              value={timelineFrame}
              min={anim.startFrame}
              max={anim.endFrame}
              onChange={e => setAnimationFrame(Number(e.target.value) || anim.startFrame, true)}
              className="w-13 h-6 px-1 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/55 text-[#4169E1] font-semibold text-center focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setAnimationFrame(timelineFrame + 0.5, true)}
              title="Avançar 0.5 sub-frame"
              className="h-6 px-1 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/45 text-[#8A8A8A] hover:text-white cursor-pointer"
            >
              +0.5
            </button>
          </div>

          <label className="hidden lg:flex items-center gap-1 text-[#8A8A8A]">
            <span>Ini</span>
            <input
              type="number"
              value={anim.startFrame}
              onChange={e => setAnimationConfig({ startFrame: Math.max(0, Number(e.target.value) || 1) })}
              className="w-10 h-6 px-1 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] text-center focus:outline-none"
            />
          </label>
          <label className="hidden lg:flex items-center gap-1 text-[#8A8A8A]">
            <span>Fim</span>
            <input
              type="number"
              value={anim.endFrame}
              onChange={e => setAnimationConfig({ endFrame: Math.max(anim.startFrame + 2, Number(e.target.value) || 120) })}
              className="w-11 h-6 px-1 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] text-center focus:outline-none"
            />
          </label>

          <select
            value={anim.fps}
            onChange={e => setAnimationConfig({ fps: Number(e.target.value) || 24 })}
            title="Quadros por segundo (FPS)"
            className="h-6 px-1.5 rounded-[5px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] focus:outline-none cursor-pointer"
          >
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
        </div>
      </div>

      {/* Expandable Dope Sheet, Action Slots & Scrubber Body */}
      {timelineExpanded && (
        <div className="h-40 flex flex-col bg-[#0C0C0D] overflow-hidden">
          {/* Action Slots & Proportional Stretch Toolbar */}
          <div className="h-7 px-2.5 bg-[#161617]/75 border-b border-[#414141]/40 flex items-center justify-between gap-2 text-[10px] shrink-0 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[#8A8A8A] uppercase tracking-wider font-medium">Action Slots:</span>
              <button
                type="button"
                disabled={!selectedId}
                onClick={() => {
                  if (!selectedId) return;
                  saveActionSlot(`Slot_${actionSlots.length + 1}`, selectedId);
                  pushToast('success', 'Action Slot salvo', 'Clipe de keyframes salvo na cena.');
                }}
                className="h-5 px-2 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/55 text-[#BDBDBD] hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <BookmarkPlus className="w-3 h-3 text-[#4169E1]" /> + Slot
              </button>
              {actionSlots.map(slot => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    if (applyActionSlot(slot.id)) {
                      pushToast('success', `Slot ${slot.name}`, 'Action Slot aplicado na timeline.');
                    }
                  }}
                  className="h-5 px-2 rounded-[4px] bg-[#4169E1]/18 border border-[#4169E1]/45 text-[#F2F2F2] hover:bg-[#4169E1]/35 cursor-pointer whitespace-nowrap"
                >
                  {slot.name} ({slot.keyframes.length})
                </button>
              ))}
              {hasRig && selectedId && (
                <>
                  <span className="text-[#414141] mx-0.5">|</span>
                  {(
                    [
                      ['idle', 'Idle'],
                      ['walk', 'Walk'],
                      ['run', 'Run'],
                      ['jump', 'Jump'],
                      ['wave', 'Wave'],
                    ] as [RigifyAnimPreset, string][]
                  ).map(([preset, lbl]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyRigifyAnimationPreset(selectedId, preset)}
                      className="h-5 px-1.5 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] hover:text-white hover:border-[#4169E1] cursor-pointer whitespace-nowrap"
                    >
                      {lbl}
                    </button>
                  ))}
                </>
              )}
            </div>

            <div className="flex items-center gap-1 font-mono shrink-0">
              <span className="text-[#8A8A8A]">Escalar Keys:</span>
              {[0.5, 1.5, 2].map(factor => (
                <button
                  key={factor}
                  type="button"
                  onClick={() => stretchSelectedKeyframes(factor)}
                  className="h-5 px-1.5 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] hover:text-white cursor-pointer"
                >
                  ×{factor}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (reverseSelectedAnimation()) {
                    pushToast('info', 'Animação invertida', 'Ordem dos keyframes espelhada.');
                  }
                }}
                title="Inverter keyframes do objeto ativo"
                className="h-5 px-1.5 rounded-[4px] bg-[#0C0C0D] border border-[#414141]/45 text-[#BDBDBD] hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-2.5 h-2.5" /> Inverter
              </button>
            </div>
          </div>

          {/* Ruler Header */}
          <div className="h-6 flex border-b border-[#414141]/40 shrink-0">
            <div className="w-44 shrink-0 px-2.5 flex items-center justify-between border-r border-[#414141]/40 bg-[#161617]/80 text-[10px] text-[#8A8A8A]">
              <span>Dope Sheet / Canais</span>
              <span className="font-mono text-[#5E5E5E]">{anim.keyframes.length} keys</span>
            </div>
            <div
              ref={scrubBarRef}
              onPointerDown={e => {
                isScrubbingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                handleScrubClientX(e.clientX, false);
              }}
              onPointerMove={e => {
                if (!isScrubbingRef.current) return;
                handleScrubClientX(e.clientX, false);
              }}
              onPointerUp={e => {
                if (!isScrubbingRef.current) return;
                isScrubbingRef.current = false;
                handleScrubClientX(e.clientX, true);
              }}
              className="relative flex-1 bg-[#111113] cursor-ew-resize overflow-hidden"
            >
              {rulerTicks.map(tick => {
                const pct = ((tick - anim.startFrame) / span) * 100;
                return (
                  <div
                    key={tick}
                    style={{ left: `${pct}%` }}
                    className="absolute inset-y-0 border-l border-[#414141]/45 pl-1 text-[9px] font-mono text-[#8A8A8A] pointer-events-none flex items-center"
                  >
                    {tick}
                  </div>
                );
              })}

              {/* Scene Markers */}
              {markers.map(mk => {
                const pct = Math.max(0, Math.min(100, ((mk.frame - anim.startFrame) / span) * 100));
                return (
                  <div
                    key={mk.id}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 -translate-x-1/2 flex items-center gap-0.5 px-1 py-0.5 rounded-b bg-[#38BDF8]/25 border border-t-0 border-[#38BDF8]/65 text-[9px] font-mono text-[#BAE6FD] z-20"
                  >
                    <button
                      type="button"
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => {
                        e.stopPropagation();
                        setAnimationFrame(mk.frame, true);
                      }}
                      title={`${mk.label} (F${mk.frame}) — clique para saltar`}
                      className="cursor-pointer hover:text-white"
                    >
                      {mk.label}
                    </button>
                    <button
                      type="button"
                      onPointerDown={e => e.stopPropagation()}
                      onClick={e => {
                        e.stopPropagation();
                        removeTimelineMarker(mk.id);
                      }}
                      title="Remover marcador"
                      className="cursor-pointer hover:text-[#E5484D]"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                );
              })}

              {/* Playhead Handle */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute inset-y-0 -translate-x-1/2 w-3 flex flex-col items-center pointer-events-none z-10"
              >
                <div className="w-3 h-3 rounded-b-[3px] bg-[#4169E1] shadow" />
                <div className="flex-1 w-0.5 bg-[#4169E1]" />
              </div>
            </div>
          </div>

          {/* Tracks Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#414141]/25">
            {trackRows.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[11px] text-[#5E5E5E]">
                Selecione um objeto ou osso e pressione <span className="mx-1 font-mono text-[#BDBDBD]">I</span> (ou + Key) para criar keyframes.
              </div>
            ) : (
              trackRows.map(row => {
                const isSelectedTrack =
                  row.targetId === selectedId && (row.boneId || undefined) === (selectedBoneId || undefined);
                return (
                  <div key={row.key} className="h-7 flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        selectObject(row.targetId, false);
                        setSelectedBoneId(row.boneId ?? null);
                      }}
                      className={`w-44 shrink-0 h-full px-2.5 border-r border-[#414141]/40 text-left text-[11px] truncate cursor-pointer ${
                        isSelectedTrack ? 'bg-[#4169E1]/18 text-[#F2F2F2] font-medium' : 'text-[#BDBDBD] hover:bg-white/5'
                      }`}
                    >
                      {row.label}
                    </button>
                    <div
                      onClick={e => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                        setAnimationFrame(Math.round((anim.startFrame + ratio * span) * 2) / 2, true);
                      }}
                      className="relative flex-1 h-full bg-[#0C0C0D] hover:bg-[#141416] cursor-pointer"
                    >
                      {/* Playhead vertical guide inside track */}
                      <div
                        style={{ left: `${playheadPct}%` }}
                        className="absolute inset-y-0 w-px bg-[#4169E1]/60 pointer-events-none"
                      />

                      {row.keys.map(kf => {
                        const pct = Math.max(0, Math.min(100, ((kf.frame - anim.startFrame) / span) * 100));
                        const atPlayhead = kf.frame === timelineFrame;
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            onClick={ev => {
                              ev.stopPropagation();
                              selectObject(row.targetId, false);
                              setSelectedBoneId(row.boneId ?? null);
                              setAnimationFrame(kf.frame, true);
                            }}
                            title={`Frame ${kf.frame} (${kf.interpolation || 'bezier'}) — Clique para ir até este keyframe`}
                            style={{ left: `${pct}%` }}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border cursor-pointer transition-transform hover:scale-125 ${
                              atPlayhead
                                ? 'bg-[#4169E1] border-white'
                                : 'bg-[#E0A93B] border-[#0C0C0D]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};
