import React from 'react';
import { Diamond } from 'lucide-react';
import { Button, Slider } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';
import type { I18nKey } from '../../i18n/types';
import {
  TheatreSheetObject,
  isRgbaValue,
  type AnimLeafValue,
  type PropSchema,
  type RgbaValue,
} from '../core/AnimationEngine';

export interface PropertyInspectorProps {
  object: TheatreSheetObject | undefined;
  /** Playhead atual, em segundos. */
  position: number;
  fps?: number;
  autoKey: boolean;
  onToggleAutoKey?: () => void;
}

function capitalize(s: string): string {
  return s.length > 0 ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function rgbaToHex(c: RgbaValue): string {
  const ch = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return `#${ch(c.r)}${ch(c.g)}${ch(c.b)}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

const KeyDiamond: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
}> = ({ active, label, onClick }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    aria-pressed={active}
    onClick={onClick}
    className="shrink-0 w-6 h-6 inline-flex items-center justify-center rounded hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EC9D3]/60"
  >
    <Diamond
      className={`w-3.5 h-3.5 ${active ? 'fill-[#4EC9D3] text-[#4EC9D3]' : 'text-[#5C6878]'}`}
    />
  </button>
);

interface LeafRowProps {
  object: TheatreSheetObject;
  path: string;
  label: string;
  schema: PropSchema;
  position: number;
  t: (key: I18nKey) => string;
}

const LeafRow: React.FC<LeafRowProps> = ({ object, path, label, schema, position, t }) => {
  const raw = object.get(path);
  const hasKey = object.hasKeyframeAt(path, position);
  const toggle = () => object.toggleKeyframe(path, position);
  const setValue = (v: AnimLeafValue) => object.set(path, v as never);

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <KeyDiamond active={hasKey} label={t('theatre.toggleKey')} onClick={toggle} />
      <span className="text-[10px] text-[#8793A4] w-14 shrink-0 truncate" title={label}>
        {label}
      </span>
      <div className="flex-1 min-w-0">
        {schema.kind === 'number' && (
          <Slider
            value={typeof raw === 'number' ? raw : 0}
            min={schema.min ?? -10}
            max={schema.max ?? 10}
            step={schema.precision !== undefined ? Math.pow(10, -schema.precision) : 0.01}
            precision={schema.precision ?? 2}
            onChange={(v) => setValue(v)}
          />
        )}
        {schema.kind === 'rgba' && isRgbaValue(raw) && (
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={label}
              value={rgbaToHex(raw)}
              onChange={(e) => setValue({ ...hexToRgb(e.target.value), a: raw.a })}
              className="w-8 h-6 rounded cursor-pointer bg-transparent border border-[#263140]"
            />
            <div className="flex-1 min-w-0">
              <Slider
                value={raw.a}
                min={0}
                max={1}
                step={0.01}
                precision={2}
                onChange={(v) => setValue({ ...raw, a: v })}
              />
            </div>
          </div>
        )}
        {schema.kind === 'boolean' && (
          <button
            type="button"
            role="switch"
            aria-checked={raw === true}
            onClick={() => setValue(!(raw === true))}
            className={`relative w-9 h-5 rounded-full transition-colors ${
              raw === true ? 'bg-[#4EC9D3]' : 'bg-[#263140]'
            }`}
          >
            <span
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                raw === true ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        )}
        {schema.kind === 'enum' && (
          <select
            aria-label={label}
            value={typeof raw === 'string' ? raw : schema.values[0]}
            onChange={(e) => setValue(e.target.value)}
            className="w-full bg-[#171F2B] border border-[#263140] rounded px-1.5 py-1 text-[11px] text-[#E7ECF3]"
          >
            {schema.values.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        )}
        {schema.kind === 'string' && (
          <input
            type="text"
            aria-label={label}
            value={typeof raw === 'string' ? raw : ''}
            onChange={(e) => setValue(e.target.value)}
            className="w-full bg-[#171F2B] border border-[#263140] rounded px-1.5 py-1 text-[11px] text-[#E7ECF3]"
          />
        )}
      </div>
    </div>
  );
};

interface SchemaGroupProps {
  object: TheatreSheetObject;
  schema: Record<string, PropSchema>;
  prefix: string;
  position: number;
  t: (key: I18nKey) => string;
}

const SchemaGroup: React.FC<SchemaGroupProps> = ({ object, schema, prefix, position, t }) => (
  <div className="flex flex-col gap-1.5">
    {Object.entries(schema).map(([key, prop]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      if (prop.kind === 'compound') {
        return (
          <fieldset key={path} className="border border-[#263140] rounded-lg p-2">
            <legend className="px-1 text-[10px] font-semibold text-[#E7ECF3]">{capitalize(key)}</legend>
            <SchemaGroup object={object} schema={prop.shape} prefix={path} position={position} t={t} />
          </fieldset>
        );
      }
      return (
        <LeafRow
          key={path}
          object={object}
          path={path}
          label={capitalize(key)}
          schema={prop}
          position={position}
          t={t}
        />
      );
    })}
  </div>
);

export const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  object,
  position,
  fps = 30,
  autoKey,
  onToggleAutoKey,
}) => {
  const { t } = useI18n();

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#111722]">
      <div className="flex items-center justify-between px-3 h-11 shrink-0 border-b border-[#263140]">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#E7ECF3] truncate">
            {object ? object.name : t('theatre.noObjectSelected')}
          </p>
          <p className="text-[9px] text-[#8793A4]">
            {t('theatre.frame')}: {Math.round(position * fps)}
          </p>
        </div>
        {onToggleAutoKey && (
          <Button
            size="xs"
            variant={autoKey ? 'accent' : 'ghost'}
            onClick={onToggleAutoKey}
            aria-pressed={autoKey}
          >
            <Diamond className={`w-3 h-3 ${autoKey ? 'fill-[#4EC9D3] text-[#4EC9D3]' : ''}`} />
            {t('theatre.autokey')}
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {object ? (
          <SchemaGroup
            object={object}
            schema={object.schema as Record<string, PropSchema>}
            prefix=""
            position={position}
            t={t}
          />
        ) : (
          <p className="text-[11px] text-[#5C6878]">{t('theatre.noObjectSelected')}</p>
        )}
      </div>
    </div>
  );
};
