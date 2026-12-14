import React from 'react';
import { ChordPrefix } from '../../hooks/useCinema4DShortcuts';

interface ViewportShortcutHUDProps {
  activeChord: ChordPrefix;
  lastExecutedAction: string | null;
}

const CHORD_HINTS: Record<Exclude<ChordPrefix, null>, { title: string; keys: { key: string; label: string }[] }> = {
  n: {
    title: 'Sombreamento (N~)',
    keys: [
      { key: 'A', label: 'Gouraud' },
      { key: 'B', label: 'Gouraud + Linhas' },
      { key: 'E', label: 'Linhas (Wireframe)' },
    ],
  },
  m: {
    title: 'Modelagem Poligonal (M~)',
    keys: [
      { key: 'T', label: 'Extrude' },
      { key: 'S', label: 'Bevel (Chanfro)' },
      { key: 'I', label: 'Inner Extrude' },
      { key: 'K', label: 'Knife (Corte)' },
      { key: 'Q', label: 'Weld (Soldar)' },
    ],
  },
  u: {
    title: 'Seleção Avançada (U~)',
    keys: [
      { key: 'L', label: 'Loop Selection' },
      { key: 'R', label: 'Ring Selection' },
      { key: 'F', label: 'Fill Selection' },
      { key: 'I', label: 'Inverter Seleção' },
      { key: 'Y', label: 'Expandir Seleção' },
    ],
  },
};

export const ViewportShortcutHUD: React.FC<ViewportShortcutHUDProps> = ({
  activeChord,
  lastExecutedAction,
}) => {
  if (!activeChord && !lastExecutedAction) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4">
      {lastExecutedAction && !activeChord && (
        <div className="self-start rounded bg-zinc-900/85 px-3 py-1.5 text-xs font-medium text-cyan-400 border border-zinc-700/80 shadow-lg backdrop-blur-sm">
          {lastExecutedAction}
        </div>
      )}

      {activeChord && (
        <div className="self-center mt-8 rounded-lg bg-zinc-950/90 p-3 text-zinc-100 border border-cyan-500/50 shadow-2xl backdrop-blur-md min-w-[240px]">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5 mb-2">
            <span className="text-xs font-semibold tracking-wide text-cyan-400">
              {CHORD_HINTS[activeChord].title}
            </span>
            <span className="text-[10px] text-zinc-400">ESC cancela</span>
          </div>
          <ul className="space-y-1">
            {CHORD_HINTS[activeChord].keys.map((item) => (
              <li key={item.key} className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">{item.label}</span>
                <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300 border border-zinc-700">
                  {item.key}
                </kbd>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
