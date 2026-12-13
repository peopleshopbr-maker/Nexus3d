import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
  Pause,
  Play,
  Repeat,
  Trash2,
} from 'lucide-react';
import { Button, IconButton } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';
import {
  EASING_ORDER,
  EASING_PRESETS,
  TheatreSheet,
  TheatreSheetObject,
  applyEasing,
  easingFromPreset,
  flattenSchema,
  formatTimecode,
  type BezierHandles,
  type Easing,
  type Keyframe,
} from '../core/AnimationEngine';

export interface SequenceTimelineProps {
  sheet: TheatreSheet;
  object: TheatreSheetObject | undefined;
  /** Playhead atual em segundos (controlado pelo pai via sheet.seek). */
  position: number;
  onSeek: (sec: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  loop: boolean;
  onToggleLoop: () => void;
}

type TimelineMode = 'strips' | 'dope' | 'graph' | 'keys';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function easingMatchesPreset(easing: Easing, name: string): boolean {
  if (easing.kind === 'preset') return easing.name === name;
  const preset = EASING_PRESETS[name as keyof typeof EASING_PRESETS]?.bezier;
  if (!preset) return false;
  return (
    Math.abs(easing.x1 - preset.x1) < 1e-3 &&
    Math.abs(easing.y1 - preset.y1) < 1e-3 &&
    Math.abs(easing.x2 - preset.x2) < 1e-3 &&
    Math.abs(easing.y2 - preset.y2) < 1e-3
  );
}

export const SequenceTimeline: React.FC<SequenceTimelineProps> = ({
  sheet,
  object,
  position,
  onSeek,
  playing,
  onTogglePlay,
  loop,
  onToggleLoop,
}) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<TimelineMode>('dope');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [selectedKeyId, setSelectedKeyId] = useState<string>('');
  const dragRef = useRef<
    | { type: 'seek' }
    | { type: 'key'; id: string; path: string }
    | { type: 'handle'; which: 1 | 2; segFrom: Keyframe; segTo: Keyframe }
    | null
  >(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<SVGSVGElement | null>(null);

  const length = Math.max(0.001, sheet.length);
  const fps = sheet.fps;
  const leafPaths = useMemo(
    () => (object ? [...flattenSchema(object.schema as Record<string, never>).keys()] : []),
    [object],
  );
  const activePath = selectedPath && leafPaths.includes(selectedPath) ? selectedPath : leafPaths[0] ?? '';
  const tracks = useMemo(() => object?.tracks() ?? [], [object]);
  const trackByPath = useMemo(() => {
    const map = new Map<string, Keyframe[]>();
    for (const tr of tracks) map.set(tr.path, tr.keyframes);
    return map;
  }, [tracks]);

  const selectedTrack = object && activePath ? object.getTrack(activePath) : [];
  const numericTrack = selectedTrack.length > 0 && selectedTrack.every((k) => typeof k.value === 'number');
  const selectedKey = selectedTrack.find((k) => k.id === selectedKeyId);
  const selectedKeyIndex = selectedKey ? selectedTrack.indexOf(selectedKey) : -1;
  const nextKey = selectedKeyIndex >= 0 ? selectedTrack[selectedKeyIndex + 1] : undefined;

  const pct = (sec: number) => `${(Math.min(1, Math.max(0, sec / length)) * 100).toFixed(3)}%`;

  const secFromClientX = (clientX: number, el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    const u = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    return clamp01(u) * length;
  };

  const refreshSheet = () => {
    sheet.evaluate();
    sheet.seek(sheet.position);
  };

  /* ---- Seek (régua e trilhas) ---- */
  const onAreaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-keyframe="true"]')) return;
    dragRef.current = { type: 'seek' };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSeek(secFromClientX(e.clientX, e.currentTarget));
  };
  const onAreaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.type === 'seek') onSeek(secFromClientX(e.clientX, e.currentTarget));
  };
  const onAreaPointerUp = () => {
    if (dragRef.current?.type === 'seek') dragRef.current = null;
  };

  /* ---- Dope: arrastar keyframe ---- */
  const onKeyPointerDown = (e: React.PointerEvent<HTMLButtonElement>, kf: Keyframe, path: string) => {
    e.stopPropagation();
    setSelectedPath(path);
    setSelectedKeyId(kf.id);
    dragRef.current = { type: 'key', id: kf.id, path };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onKeyPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (drag?.type !== 'key' || !areaRef.current) return;
    const sec = secFromClientX(e.clientX, areaRef.current);
    object?.moveKeyframe(drag.id, sec);
    refreshSheet();
  };
  const onKeyPointerUp = () => {
    if (dragRef.current?.type === 'key') dragRef.current = null;
  };

  /* ---- Graph ---- */
  const graph = useMemo(() => {
    if (!numericTrack || selectedTrack.length === 0) return null;
    const values = selectedTrack.map((k) => k.value as number);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) { min -= 1; max += 1; }
    const pad = (max - min) * 0.2;
    return { min: min - pad, max: max + pad };
  }, [numericTrack, selectedTrack]);

  const graphPoint = (sec: number, value: number, range: { min: number; max: number }) => ({
    x: (sec / length) * 900,
    y: 20 + (1 - (value - range.min) / (range.max - range.min)) * 180,
  });

  const curvePath = useMemo(() => {
    if (!graph || !numericTrack) return '';
    let d = '';
    for (let i = 0; i < selectedTrack.length - 1; i++) {
      const a = selectedTrack[i];
      const b = selectedTrack[i + 1];
      const samples = 28;
      for (let s = 0; s <= samples; s++) {
        const u = s / samples;
        const eased = applyEasing(a.easing, u);
        const value = (a.value as number) + ((b.value as number) - (a.value as number)) * eased;
        const p = graphPoint(a.position + u * (b.position - a.position), value, graph);
        d += `${s === 0 && i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)} `;
      }
    }
    return d.trim();
  }, [graph, numericTrack, selectedTrack, length]);

  const selectedHandles = useMemo(() => {
    if (!selectedKey || !nextKey || selectedKey.easing.kind !== 'bezier' || !graph || !numericTrack) return null;
    const h: BezierHandles = selectedKey.easing;
    const v0 = selectedKey.value as number;
    const v1 = nextKey.value as number;
    const p0 = graphPoint(selectedKey.position, v0, graph);
    const p1 = graphPoint(nextKey.position, v1, graph);
    const h1p = { x: p0.x + h.x1 * (p1.x - p0.x), y: p0.y - h.y1 * (p0.y - p1.y) };
    const h2p = { x: p0.x + h.x2 * (p1.x - p0.x), y: p0.y - h.y2 * (p0.y - p1.y) };
    return { p0, p1, h1p, h2p, handles: h };
  }, [selectedKey, nextKey, graph, numericTrack, length]);

  const graphValueFromClient = (clientX: number, clientY: number) => {
    const el = graphRef.current;
    if (!el || !graph) return null;
    const rect = el.getBoundingClientRect();
    const u = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const v = rect.height > 0 ? (clientY - rect.top) / rect.height : 0;
    const sec = clamp01(u) * length;
    const value = graph.min + (1 - clamp01(v)) * (graph.max - graph.min);
    return { sec, value };
  };

  const onGraphKeyPointerDown = (e: React.PointerEvent<SVGCircleElement>, kf: Keyframe) => {
    e.stopPropagation();
    setSelectedKeyId(kf.id);
    dragRef.current = { type: 'key', id: kf.id, path: activePath };
    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
  };
  const onGraphHandlePointerDown = (e: React.PointerEvent<SVGCircleElement>, which: 1 | 2) => {
    if (!selectedKey || !nextKey) return;
    e.stopPropagation();
    dragRef.current = { type: 'handle', which, segFrom: selectedKey, segTo: nextKey };
    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
  };
  const onGraphPointerMove = (e: React.PointerEvent<SVGSVGElement | SVGCircleElement>) => {
    const drag = dragRef.current;
    const pos = graphValueFromClient(e.clientX, e.clientY);
    if (!drag || !pos || !object) return;
    if (drag.type === 'key') {
      object.moveKeyframe(drag.id, pos.sec, pos.value);
      refreshSheet();
    } else if (drag.type === 'handle' && drag.segFrom.easing.kind === 'bezier' && graph) {
      const v0 = drag.segFrom.value as number;
      const v1 = drag.segTo.value as number;
      const spanT = Math.max(1e-6, drag.segTo.position - drag.segFrom.position);
      const spanV = v1 - v0;
      const hx = clamp01((pos.sec - drag.segFrom.position) / spanT);
      const hy = Math.abs(spanV) < 1e-9 ? 0 : (pos.value - v0) / spanV;
      const cur = drag.segFrom.easing;
      const next: BezierHandles = drag.which === 1
        ? { x1: hx, y1: hy, x2: cur.x2, y2: cur.y2 }
        : { x1: cur.x1, y1: cur.y1, x2: hx, y2: hy };
      object.setKeyframeEasing(drag.segFrom.id, { kind: 'bezier', ...next });
      refreshSheet();
    }
  };
  const onGraphPointerUp = () => {
    dragRef.current = null;
  };

  const applyEasingPreset = (name: (typeof EASING_ORDER)[number]) => {
    if (!object || !selectedKey) return;
    object.setKeyframeEasing(selectedKey.id, easingFromPreset(name));
    refreshSheet();
  };

  const removeSelectedKey = () => {
    if (!object || !selectedKey) return;
    object.removeKeyframe(selectedKey.id);
    setSelectedKeyId('');
    refreshSheet();
  };

  const stepFrames = (delta: number) => onSeek(position + delta / fps);

  const rulerTicks = useMemo(() => {
    const ticks: number[] = [];
    const totalFrames = Math.floor(length * fps);
    const every = totalFrames > 240 ? fps : 1;
    for (let f = 0; f <= totalFrames; f += every) ticks.push(f / fps);
    return ticks;
  }, [length, fps]);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0C1017] border-t border-[#263140]">
      {/* Barra de transporte */}
      <div className="flex items-center gap-2 px-3 h-11 shrink-0 border-b border-[#263140] flex-wrap">
        <IconButton label={t('theatre.stepBack')} onClick={() => stepFrames(-1)}>
          <ChevronLeft className="w-4 h-4" />
        </IconButton>
        <Button size="sm" variant={playing ? 'accent' : 'primary'} onClick={onTogglePlay}>
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? t('theatre.pause') : t('theatre.play')}
        </Button>
        <IconButton label={t('theatre.stepForward')} onClick={() => stepFrames(1)}>
          <ChevronRight className="w-4 h-4" />
        </IconButton>
        <IconButton
          label={t('theatre.loop')}
          active={loop}
          onClick={onToggleLoop}
        >
          <Repeat className="w-4 h-4" />
        </IconButton>
        <div className="flex items-center gap-1 ml-1">
          <Button size="xs" variant="ghost" onClick={() => sheet.setRange(position, sheet.rangeEnd)}>
            {t('theatre.rangeIn')}
          </Button>
          <Button size="xs" variant="ghost" onClick={() => sheet.setRange(sheet.rangeStart, position)}>
            {t('theatre.rangeOut')}
          </Button>
        </div>
        <span className="font-mono text-[11px] text-[#4EC9D3] ml-1">
          {formatTimecode(position, fps)}
        </span>
        <span className="font-mono text-[10px] text-[#5C6878]">
          / {formatTimecode(length, fps)} · {fps}fps
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button
            size="xs"
            variant={mode === 'strips' ? 'accent' : 'ghost'}
            data-testid="timeline-view-strips"
            onClick={() => setMode('strips')}
          >
            {t('timeline.strips')}
          </Button>
          <Button
            size="xs"
            variant={mode === 'graph' ? 'accent' : 'ghost'}
            data-testid="timeline-view-graph"
            onClick={() => setMode('graph')}
          >
            {t('theatre.graphEditor')}
          </Button>
          <Button
            size="xs"
            variant={mode === 'dope' ? 'accent' : 'ghost'}
            data-testid="timeline-view-keys"
            onClick={() => setMode('dope')}
          >
            {t('theatre.dopeSheet')}
          </Button>
        </div>
      </div>

      {/* Régua */}
      <div className="flex shrink-0 border-b border-[#263140]">
        <div className="w-44 shrink-0 border-r border-[#263140] px-2 flex items-center text-[10px] text-[#8793A4]">
          {object ? object.name : '—'}
        </div>
        <div
          ref={areaRef}
          className="relative flex-1 h-7 cursor-col-resize select-none touch-none"
          onPointerDown={onAreaPointerDown}
          onPointerMove={onAreaPointerMove}
          onPointerUp={onAreaPointerUp}
        >
          <div
            className="absolute inset-y-0 bg-[#4EC9D3]/10 border-x border-[#4EC9D3]/40"
            style={{ left: pct(sheet.rangeStart), right: `${100 - (sheet.rangeEnd / length) * 100}%` }}
          />
          {rulerTicks.map((sec) => (
            <div key={sec} className="absolute inset-y-0 border-l border-[#263140]" style={{ left: pct(sec) }}>
              <span className="absolute left-1 top-1 font-mono text-[9px] text-[#5C6878] whitespace-nowrap">
                {formatTimecode(sec, fps)}
              </span>
            </div>
          ))}
          <div className="absolute inset-y-0 w-px bg-[#F06C71]" style={{ left: pct(position) }} />
          <div
            className="absolute top-0 w-2.5 h-3.5 bg-[#F06C71]"
            style={{ left: `calc(${pct(position)} - 5px)`, clipPath: 'polygon(0 0, 100% 0, 50% 100%)' }}
          />
        </div>
      </div>

      {/* Corpo */}
      {mode === 'strips' ? (
        <div className="flex flex-1 min-h-0 overflow-y-auto" data-testid="timeline-mode-strips">
          <div className="w-44 shrink-0 border-r border-[#263140]">
            <div className="h-7 px-2 flex items-center text-[10px] font-semibold text-[#8793A4] border-b border-[#263140]">
              {t('timeline.tracks')}
            </div>
            {leafPaths.map((path) => (
              <div
                key={path}
                className="h-7 px-2 flex items-center text-[10px] truncate border-b border-[#1B2534] text-[#E7ECF3]"
                title={path}
              >
                {path}
              </div>
            ))}
            {leafPaths.length === 0 && <p className="p-2 text-[10px] text-[#5C6878]">—</p>}
          </div>
          <div className="relative flex-1 min-w-0 overflow-hidden">
            {leafPaths.map((path) => {
              const keys = (trackByPath.get(path) ?? []).slice().sort((a, b) => a.position - b.position);
              const first = keys.length > 0 ? Math.min(...keys.map(k => k.position)) : 0;
              const last = keys.length > 0 ? Math.max(...keys.map(k => k.position)) : 0;
              const pctNum = (secs: number) => Math.max(0, Math.min(100, (secs / Math.max(length, 1e-6)) * 100));
              return (
                <div key={path} className="relative h-7 border-b border-[#1B2534]">
                  {keys.length > 0 && (
                    <div
                      className="absolute top-1 h-5 rounded-[3px] bg-[#4EC9D3]/25 border border-[#4EC9D3]/60 text-[9px] text-[#CFFAFE] px-1.5 flex items-center overflow-hidden whitespace-nowrap"
                      style={{
                        left: pctNum(first) + '%',
                        width: `max(24px, ${Math.max(pctNum(last) - pctNum(first), 0.5)}%)`,
                      }}
                      title={`${path} — ${keys.length} keys`}
                    >
                      {path}
                    </div>
                  )}
                </div>
              );
            })}
            <div
              className="absolute inset-y-0 w-px bg-[#F06C71]/70 pointer-events-none"
              style={{ left: pct(position) }}
            />
          </div>
        </div>
      ) : mode === 'dope' || mode === 'keys' ? (
        <div className="flex flex-1 min-h-0 overflow-y-auto" data-testid="timeline-mode-keys">
          <div className="w-44 shrink-0 border-r border-[#263140]">
            {leafPaths.map((path) => (
              <button
                key={path}
                type="button"
                onClick={() => setSelectedPath(path)}
                className={`w-full h-7 px-2 text-left text-[10px] truncate border-b border-[#1B2534] ${
                  path === activePath ? 'bg-[#1D314A] text-[#4EC9D3]' : 'text-[#8793A4] hover:bg-white/5'
                }`}
                title={path}
              >
                {path}
              </button>
            ))}
            {leafPaths.length === 0 && <p className="p-2 text-[10px] text-[#5C6878]">—</p>}
          </div>
          <div
            className="relative flex-1 min-w-0 touch-none"
            onPointerDown={onAreaPointerDown}
            onPointerMove={onAreaPointerMove}
            onPointerUp={onAreaPointerUp}
          >
            {leafPaths.map((path) => (
              <div
                key={path}
                className={`relative h-7 border-b border-[#1B2534] ${path === activePath ? 'bg-white/[0.03]' : ''}`}
                onClick={() => setSelectedPath(path)}
              >
                {(trackByPath.get(path) ?? []).map((kf) => (
                  <button
                    key={kf.id}
                    type="button"
                    data-keyframe="true"
                    title={`${path} @ ${formatTimecode(kf.position, fps)}`}
                    aria-label={t('theatre.toggleKey')}
                    onClick={(e) => { e.stopPropagation(); setSelectedPath(path); setSelectedKeyId(kf.id); }}
                    onPointerDown={(e) => onKeyPointerDown(e, kf, path)}
                    onPointerMove={onKeyPointerMove}
                    onPointerUp={onKeyPointerUp}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 inline-flex items-center justify-center rounded hover:bg-white/10 cursor-ew-resize touch-none"
                    style={{ left: pct(kf.position) }}
                  >
                    <Diamond
                      className={`w-3.5 h-3.5 ${
                        kf.id === selectedKeyId ? 'fill-[#F0F4FA] text-[#F0F4FA]' : 'fill-[#4EC9D3] text-[#4EC9D3]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            ))}
            <div className="absolute inset-y-0 w-px bg-[#F06C71] pointer-events-none" style={{ left: pct(position) }} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0" data-testid="timeline-mode-graph">
          <div className="flex-1 min-h-0 p-2">
            {graph && numericTrack && selectedTrack.length > 1 ? (
              <svg
                ref={graphRef}
                viewBox="0 0 900 220"
                preserveAspectRatio="none"
                className="w-full h-full touch-none select-none"
                onPointerMove={onGraphPointerMove}
                onPointerUp={onGraphPointerUp}
              >
                {[0.25, 0.5, 0.75].map((u) => (
                  <line key={u} x1="0" x2="900" y1={220 * u} y2={220 * u} stroke="#1B2534" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                ))}
                <line x1={(position / length) * 900} x2={(position / length) * 900} y1="0" y2="220" stroke="#F06C71" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                {curvePath && (
                  <path d={curvePath} fill="none" stroke="#4EC9D3" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                )}
                {selectedHandles && (
                  <>
                    <line x1={selectedHandles.p0.x} y1={selectedHandles.p0.y} x2={selectedHandles.h1p.x} y2={selectedHandles.h1p.y} stroke="#8793A4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    <line x1={selectedHandles.p1.x} y1={selectedHandles.p1.y} x2={selectedHandles.h2p.x} y2={selectedHandles.h2p.y} stroke="#8793A4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    <circle cx={selectedHandles.h1p.x} cy={selectedHandles.h1p.y} r="6" fill="#F0F4FA" stroke="#4EC9D3" strokeWidth="2" className="cursor-move" onPointerDown={(e) => onGraphHandlePointerDown(e, 1)} onPointerMove={onGraphPointerMove} onPointerUp={onGraphPointerUp} />
                    <circle cx={selectedHandles.h2p.x} cy={selectedHandles.h2p.y} r="6" fill="#F0F4FA" stroke="#4EC9D3" strokeWidth="2" className="cursor-move" onPointerDown={(e) => onGraphHandlePointerDown(e, 2)} onPointerMove={onGraphPointerMove} onPointerUp={onGraphPointerUp} />
                  </>
                )}
                {selectedTrack.map((kf) => {
                  const p = graphPoint(kf.position, kf.value as number, graph);
                  return (
                    <circle
                      key={kf.id}
                      cx={p.x}
                      cy={p.y}
                      r={kf.id === selectedKeyId ? 7 : 5}
                      fill={kf.id === selectedKeyId ? '#F0F4FA' : '#4EC9D3'}
                      stroke="#0C1017"
                      strokeWidth="1.5"
                      className="cursor-move"
                      onPointerDown={(e) => onGraphKeyPointerDown(e, kf)}
                      onPointerMove={onGraphPointerMove}
                      onPointerUp={onGraphPointerUp}
                    />
                  );
                })}
              </svg>
            ) : (
              <div className="h-full flex items-center justify-center text-[11px] text-[#5C6878] px-4 text-center">
                {activePath || '—'}
              </div>
            )}
          </div>
          {/* Presets de easing do keyframe selecionado */}
          <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 border-t border-[#263140] flex-wrap">
            <span className="text-[10px] text-[#8793A4] mr-1">{t('theatre.easing')}:</span>
            {EASING_ORDER.map((name) => {
              const active = selectedKey ? easingMatchesPreset(selectedKey.easing, name) : false;
              return (
                <Button
                  key={name}
                  size="xs"
                  variant={active ? 'accent' : 'ghost'}
                  disabled={!selectedKey}
                  onClick={() => applyEasingPreset(name)}
                >
                  {EASING_PRESETS[name].label}
                </Button>
              );
            })}
            <span className="text-[10px] text-[#5C6878] ml-2 truncate">
              {activePath}
              {selectedKey ? ` · ${t('theatre.frame')} ${Math.round(selectedKey.position * fps)}` : ''}
            </span>
            <Button size="xs" variant="danger" disabled={!selectedKey} onClick={removeSelectedKey} className="ml-auto">
              <Trash2 className="w-3 h-3" />
              {t('theatre.removeKey')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
