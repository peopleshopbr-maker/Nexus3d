import React, { useState, useRef } from 'react';

export interface SliderProps {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  unit?: string;
  onChange: (val: number) => void;
  onCommit?: () => void;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  precision = 2,
  unit = '',
  onChange,
  onCommit,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const dragRef = useRef<{ startX: number; startVal: number; moved: boolean } | null>(null);

  const clamp = (n: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
  const pct = max === min ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startVal: value, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    if (Math.abs(dx) > 2) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;
    const range = max - min;
    const sensitivity = e.shiftKey ? 0.15 : 1;
    const next = clamp(dragRef.current.startVal + (dx / 180) * range * sensitivity);
    onChange(Number(next.toFixed(precision)));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const moved = dragRef.current.moved;
    dragRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (!moved) {
      setDraft(value.toFixed(precision));
      setEditing(true);
    } else if (onCommit) {
      onCommit();
    }
  };

  const commitDraft = () => {
    setEditing(false);
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      onChange(clamp(parsed));
      onCommit?.();
    }
  };

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#BDBDBD]">{label}</span>
          <span className="font-mono tabular-nums text-[#8A8A8A]">
            {value.toFixed(precision)}
            {unit}
          </span>
        </div>
      )}
      {editing ? (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={e => {
            if (e.key === 'Enter') commitDraft();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-full h-6 px-2 rounded-[6px] bg-[#0C0C0D] border border-[#4169E1] text-xs font-mono tabular-nums text-[#F2F2F2] focus:outline-none"
        />
      ) : (
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title="Arraste horizontalmente para ajustar (Shift = fino) ou clique para digitar"
          className="relative h-6 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/55 hover:border-[#5A5A5A] overflow-hidden cursor-ew-resize select-none flex items-center justify-between px-2"
        >
          <div
            className="absolute inset-y-0 left-0 bg-[#4169E1]/30 border-r border-[#4169E1]/65 pointer-events-none"
            style={{ width: `${pct}%` }}
          />
          <span className="relative z-10 text-[10px] text-[#8A8A8A]">{label ? '' : 'val'}</span>
          {/* tabular-nums: evita o valor “trepidar” ao arrastar (dígitos de mesma largura) */}
          <span className="relative z-10 text-[11px] font-mono tabular-nums text-[#F2F2F2]">
            {value.toFixed(precision)}
            {unit}
          </span>
        </div>
      )}
    </div>
  );
};
