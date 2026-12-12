import React from 'react';

interface StudioSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onDoubleClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  label?: string;
  unit?: string;
  precision?: number;
  accentLabel?: string;
  labelClassName?: string;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
}

export const getSliderFillStyle = (value: number, min: number, max: number): React.CSSProperties => {
  const span = max - min;
  const pct = span > 0 ? Math.max(0, Math.min(100, ((value - min) / span) * 100)) : 0;
  return { '--slider-pct': `${pct.toFixed(2)}%` } as React.CSSProperties;
};

export const StudioSlider: React.FC<StudioSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  onDoubleClick,
  disabled,
  className = '',
  title,
  label,
  unit = '',
  precision,
  accentLabel,
  labelClassName,
  onScrubStart,
  onScrubEnd,
}) => {
  const displayVal =
    precision !== undefined
      ? value.toFixed(precision)
      : Number.isInteger(step)
        ? Math.round(value)
        : value.toFixed(2);

  if (label !== undefined) {
    return (
      <div className={`space-y-1 ${className}`}>
        <div className="flex items-center justify-between text-[11px]">
          <span className={labelClassName ?? 'text-text-secondary flex items-center gap-1.5'}>
            {accentLabel && (
              <span className="font-mono font-bold text-[10px]">{accentLabel}</span>
            )}
            <span>{label}</span>
          </span>
          <span className="font-mono tabular-nums text-[11px] text-accent-primary px-1.5 py-0.5 rounded-md bg-surface-subtle border border-border-hairline">
            {displayVal}
            {unit}
          </span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          title={title}
          onDoubleClick={onDoubleClick}
          onPointerDown={() => onScrubStart?.()}
          onPointerUp={() => onScrubEnd?.()}
          onPointerCancel={() => onScrubEnd?.()}
          onChange={(e) => onChange(Number(e.target.value))}
          style={getSliderFillStyle(value, min, max)}
          className="studio-slider w-full"
        />
      </div>
    );
  }

  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      title={title}
      onDoubleClick={onDoubleClick}
      onPointerDown={() => onScrubStart?.()}
      onPointerUp={() => onScrubEnd?.()}
      onPointerCancel={() => onScrubEnd?.()}
      onChange={(e) => onChange(Number(e.target.value))}
      style={getSliderFillStyle(value, min, max)}
      className={`studio-slider ${className}`}
    />
  );
};
