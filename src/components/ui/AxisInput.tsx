import React from 'react';

export type AxisKey = 'X' | 'Y' | 'Z';

/**
 * Cores de eixo do Blender (X vermelho, Y verde, Z azul).
 * Usadas como borda esquerda nos inputs de transformação para leitura rápida.
 */
export const AXIS_BORDER: Record<AxisKey, string> = {
  X: 'border-l-red-500',
  Y: 'border-l-emerald-500',
  Z: 'border-l-blue-500',
};

export const AXIS_TEXT: Record<AxisKey, string> = {
  X: 'text-red-400',
  Y: 'text-emerald-400',
  Z: 'text-blue-400',
};

export const AXES: AxisKey[] = ['X', 'Y', 'Z'];

export interface AxisInputProps {
  axis: AxisKey;
  value: number;
  step?: number;
  precision?: number;
  unit?: string;
  min?: number;
  max?: number;
  onCommit: (value: number) => void;
  title?: string;
}

/**
 * Input numérico de eixo (grid rígido X/Y/Z).
 *
 * - Rótulo acima do campo, alinhado ao grid `grid-cols-3`.
 * - Borda esquerda colorida por eixo (X vermelho / Y verde / Z azul).
 * - `tabular-nums` para não trepidar enquanto o valor muda.
 * - Digita + Enter/blur para aplicar; ArrowUp/ArrowDown incrementam.
 */
export const AxisInput: React.FC<AxisInputProps> = ({
  axis,
  value,
  step = 0.01,
  precision = 2,
  unit = '',
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
  onCommit,
  title,
}) => {
  const [draft, setDraft] = React.useState<string | null>(null);
  const display = draft ?? `${value.toFixed(precision)}`;

  const clamp = (n: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));

  const commit = () => {
    if (draft === null) return;
    const parsed = parseFloat(draft.replace(',', '.'));
    if (Number.isFinite(parsed)) onCommit(clamp(parsed));
    setDraft(null);
  };

  return (
    <div className="min-w-0">
      <label
        htmlFor={`axis-${axis}-${title ?? ''}`}
        className={`block text-[10px] font-semibold mb-0.5 pl-0.5 ${AXIS_TEXT[axis]}`}
      >
        {axis}
      </label>
      <div
        className={`flex items-center h-6 rounded-[5px] bg-[#0C0C0D] border border-[#27272A] border-l-2 ${AXIS_BORDER[axis]} focus-within:border-[#4169E1] overflow-hidden`}
      >
        <input
          id={`axis-${axis}-${title ?? ''}`}
          type="text"
          inputMode="decimal"
          value={display}
          title={title}
          onFocus={e => {
            setDraft(value.toFixed(precision));
            e.currentTarget.select();
          }}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              commit();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraft(null);
              e.currentTarget.blur();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const delta = (e.shiftKey ? step * 10 : step) * (e.key === 'ArrowUp' ? 1 : -1);
              const next = clamp(Number((value + delta).toFixed(precision + 2)));
              onCommit(next);
              setDraft(null);
            }
          }}
          className="w-full h-full bg-transparent px-1.5 text-[11px] font-mono tabular-nums text-[#F2F2F2] focus:outline-none"
        />
        {unit && <span className="pr-1.5 text-[9px] text-[#5E5E5E] shrink-0">{unit}</span>}
      </div>
    </div>
  );
};

export interface AxisGridProps {
  label: string;
  values: [number, number, number];
  step?: number;
  precision?: number;
  unit?: string;
  min?: number;
  max?: number;
  rightSlot?: React.ReactNode;
  onChange: (index: 0 | 1 | 2, value: number) => void;
}

/** Linha “Rótulo + reset à direita” seguida do grid rígido de X/Y/Z. */
export const AxisGrid: React.FC<AxisGridProps> = ({
  label,
  values,
  step,
  precision,
  unit,
  min,
  max,
  rightSlot,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between min-h-[18px]">
      <span className="text-[10px] text-[#8A8A8A]">{label}</span>
      {rightSlot}
    </div>
    <div className="grid grid-cols-3 gap-1.5">
      {AXES.map((axis, idx) => (
        <AxisInput
          key={axis}
          axis={axis}
          value={values[idx]}
          step={step}
          precision={precision}
          unit={unit}
          min={min}
          max={max}
          title={`${label} ${axis}`}
          onCommit={v => onChange(idx as 0 | 1 | 2, v)}
        />
      ))}
    </div>
  </div>
);
