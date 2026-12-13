import React from 'react';
import {
  Box,
  Image as ImageIcon,
  Bone,
  Clapperboard,
} from 'lucide-react';
import type { SpaceTab } from '../store/types';

/**
 * Barra de Workspaces enxuta focada no Motion Studio.
 *
 * 4 abas únicas e sem sobreposição funcional:
 *  - `Motion Studio` timeline, keyframes, curvas Bezier, sequência e playback
 *  - `Cena`          layout 3D, Outliner, primitivas, MoGraph e materiais
 *  - `Rigging`       meta-rig, armature, pesos e controles IK/FK
 *  - `Assets`        referências, biblioteca de modelos e importação
 *
 * Atalhos: Ctrl+1 … Ctrl+4 (com guarda de campo de texto).
 */
export interface WorkspaceTabDef {
  id: SpaceTab;
  label: string;
  icon: React.ReactNode;
  shortcut: string;
  title: string;
}

export const WORKSPACE_TABS: WorkspaceTabDef[] = [
  {
    id: 'theatre',
    label: 'Motion Studio',
    icon: <Clapperboard size={14} />,
    shortcut: 'Ctrl+1',
    title: 'Timeline, keyframes, curvas Bezier, objetos da sequência e playback',
  },
  {
    id: 'cena',
    label: 'Cena',
    icon: <Box size={14} />,
    shortcut: 'Ctrl+2',
    title: 'Layout 3D, Outliner, primitivas, MoGraph e materiais PBR',
  },
  {
    id: 'rigging',
    label: 'Rigging',
    icon: <Bone size={14} />,
    shortcut: 'Ctrl+3',
    title: 'Meta-Rig, Armature, pesos e controles IK/FK',
  },
  {
    id: 'moodboard',
    label: 'Assets',
    icon: <ImageIcon size={14} />,
    shortcut: 'Ctrl+4',
    title: 'Referências, biblioteca de modelos e importação .GLB/.FBX/.BVH',
  },
];

/** Índice 1-based de um atalho Ctrl+N (1..4) para a aba correspondente. */
export function workspaceForDigit(digit: number): SpaceTab | null {
  if (!Number.isInteger(digit) || digit < 1 || digit > WORKSPACE_TABS.length) return null;
  return WORKSPACE_TABS[digit - 1]?.id ?? null;
}

/**
 * Guarda de input: atalhos de workspace não podem roubar a digitação no chat
 * do Agente Nexus, nos campos numéricos do inspetor ou em qualquer editor.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export interface WorkspacesBarProps {
  active: SpaceTab;
  onSelect: (tab: SpaceTab) => void;
  className?: string;
}

export const WorkspacesBar: React.FC<WorkspacesBarProps> = ({ active, onSelect, className = '' }) => {
  return (
    <div
      role="tablist"
      aria-label="Workspaces"
      className={`flex items-center gap-1 p-0.5 rounded-lg bg-[#18181B] border border-[#27272A] overflow-x-auto scrollbar-none ${className}`}
    >
      {WORKSPACE_TABS.map(tab => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(tab.id)}
            title={`${tab.title} (${tab.shortcut})`}
            className={`relative h-9 shrink-0 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ${isActive
                ? 'bg-[#27272A] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F23]'
              }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {isActive && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2 right-2 bottom-0 h-[2px] rounded-full bg-[#38BDF8]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export type ViewportWorkspaceId =
  | 'moodboard'
  | 'cena'
  | 'uv'
  | 'textures'
  | 'pintura'
  | 'rigging'
  | 'camera'
  | 'theatre'
  | 'labactions';

export interface WorkspaceContextRule {
  viewportVisible: boolean;
  wantsTimeline: boolean;
  sceneShell: boolean;
}

export const WORKSPACE_CONTEXT: Record<ViewportWorkspaceId, WorkspaceContextRule> = {
  moodboard: { viewportVisible: false, wantsTimeline: false, sceneShell: false },
  cena: { viewportVisible: true, wantsTimeline: false, sceneShell: true },
  uv: { viewportVisible: true, wantsTimeline: false, sceneShell: true },
  textures: { viewportVisible: true, wantsTimeline: false, sceneShell: true },
  pintura: { viewportVisible: false, wantsTimeline: false, sceneShell: false },
  rigging: { viewportVisible: false, wantsTimeline: false, sceneShell: false },
  camera: { viewportVisible: false, wantsTimeline: false, sceneShell: false },
  theatre: { viewportVisible: false, wantsTimeline: true, sceneShell: false },
  labactions: { viewportVisible: false, wantsTimeline: true, sceneShell: false },
};

export function workspaceContext(active: SpaceTab): WorkspaceContextRule {
  return WORKSPACE_CONTEXT[active as ViewportWorkspaceId] ?? WORKSPACE_CONTEXT.theatre;
}