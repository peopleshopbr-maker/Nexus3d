import React from 'react';
import { Palette } from 'lucide-react';
import { useSettingsStore } from '../store/settingsStore';
import type { StudioTheme } from '../types/preferences';
export type { StudioTheme } from '../types/preferences';

/** Temas suportados pelo CSS (`src/index.css` → `[data-theme]`). */
export const STUDIO_THEMES: Array<{ id: StudioTheme; label: string; swatch: string }> = [
  { id: 'dark', label: 'Dark', swatch: '#070a0d' },
  { id: 'navy', label: 'Navy', swatch: '#0b1324' },
  { id: 'midnight', label: 'Midnight', swatch: '#12102b' },
  { id: 'ocean', label: 'Ocean', swatch: '#0a2430' },
  { id: 'forest', label: 'Forest', swatch: '#0b2216' },
  { id: 'purple', label: 'Purple', swatch: '#1b0d2c' },
];

/**
 * Aplica o tema no documento. `index.css` define as variáveis por
 * `[data-theme="…"]` no `<html>`; sem esta escrita o seletor não teria efeito.
 */
export function applyStudioTheme(theme: StudioTheme | undefined): void {
  if (typeof document === 'undefined') return;
  const next = theme ?? 'dark';
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.classList.toggle('dark', next !== 'studio-light');
}

/**
 * Seletor compacto de tema da interface (um único ponto na Topbar, ao lado de
 * Preferências — sem duplicar controles na mesma região).
 */
export const ThemePicker: React.FC = () => {
  const interfacePrefs = useSettingsStore(s => s.interfacePrefs);
  const setInterfacePrefs = useSettingsStore(s => s.setInterfacePrefs);
  const saveInterfacePrefsToDisk = useSettingsStore(s => s.saveInterfacePrefsToDisk);
  const current: StudioTheme = interfacePrefs.theme ?? 'dark';

  React.useEffect(() => {
    applyStudioTheme(current);
  }, [current]);

  return (
    <div
      className="flex items-center gap-1 h-8 px-1.5 rounded-[8px] bg-zinc-800/60 border border-zinc-700"
      role="group"
      aria-label="Tema da interface"
    >
      <Palette className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
      {STUDIO_THEMES.map(theme => (
        <button
          key={theme.id}
          type="button"
          data-testid={`theme-${theme.id}`}
          aria-label={`Tema ${theme.label}`}
          aria-pressed={current === theme.id}
          title={theme.label}
          onClick={() => {
            setInterfacePrefs({ ...interfacePrefs, theme: theme.id });
            saveInterfacePrefsToDisk();
          }}
          className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${current === theme.id ? 'ring-2 ring-white/80 border-white' : 'border-white/25'
            }`}
          style={{ backgroundColor: theme.swatch }}
        />
      ))}
    </div>
  );
};
