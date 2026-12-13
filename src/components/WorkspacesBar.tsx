import React from 'react';
import {
  Box,
  Grid,
  Image as ImageIcon,
  Layers,
  Video,
  Cpu,
  Bone,
  Clapperboard,
  Film,
} from 'lucide-react';
import type { SpaceTab } from '../store/types';

/**
 * Barra de Workspaces (abas de espaço de trabalho).
 *
 * Rótulos curtos e sem sobreposição funcional:
 *  - `Assets`   referências + biblioteca de modelos + importação
 *  - `Cena`     layout 3D, Outliner, primitivas, hierarquia
 *  - `UV`       inspeção de malha e projeção UV
 *  - `Texturas` materiais PBR / shaders
 *  - `Pintura`  pintura direta na malha
 *  - `Rigging`  meta-rig, armature, pesos, IK/FK
 *  - `Câmera`   enquadramento, focal, DOF, composição (sem timeline)
 *  - `Animação` timeline, keyframes, curvas e playback
 *  - `LabActions` biblioteca de ações, MoGraph e export
 *
 * Atalhos: Ctrl+1 … Ctrl+9 (com guarda de campo de texto).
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
    id: 'moodboard',
    label: 'Assets',
    icon: <ImageIcon size={14} />,
    shortcut: 'Ctrl+1',
    title: 'Referências, biblioteca de modelos base e importação',
  },
  {
    id: 'cena',
    label: 'Cena',
    icon: <Box size={14} />,
    shortcut: 'Ctrl+2',
    title: 'Layout 3D, Outliner, primitivas, transformações e hierarquia',
  },
  {
    id: 'uv',
    label: 'UV',
    icon: <Grid size={14} />,
    shortcut: 'Ctrl+3',
    title: 'Inspeção de malha, mapa UV e projeção',
  },
  {
    id: 'textures',
    label: 'Texturas',
    icon: <Cpu size={14} />,
    shortcut: 'Ctrl+4',
    title: 'Materiais PBR, shaders e presets compatíveis com Blender 5.3+',
  },
  {
    id: 'pintura',
    label: 'Pintura',
    icon: <Layers size={14} />,
    shortcut: 'Ctrl+5',
    title: 'Pintura direta na malha / Vertex Paint / Texture Paint',
  },
  {
    id: 'rigging',
    label: 'Rigging',
    icon: <Bone size={14} />,
    shortcut: 'Ctrl+6',
    title: 'Meta-Rig, Armature, pesos e controles IK/FK',
  },
  {
    id: 'camera',
    label: 'Câmera',
    icon: <Video size={14} />,
    shortcut: 'Ctrl+7',
    title: 'Enquadramento, distância focal, DOF e composição',
  },
  {
    id: 'theatre',
    label: 'Animação',
    icon: <Clapperboard size={14} />,
    shortcut: 'Ctrl+8',
    title: 'Timeline inferior, keyframes, curvas e playback',
  },
  {
    id: 'labactions',
    label: 'LabActions',
    icon: <Film size={14} />,
    shortcut: 'Ctrl+9',
    title: 'Biblioteca de ações/clipes, MoGraph e export .GLB/.ZIP',
  },
];

/** Índice 1-based de um atalho Ctrl+N (1..9) para a aba correspondente. */
export function workspaceForDigit(digit: number): SpaceTab | null {
  if (!Number.isInteger(digit) || digit < 1 || digit > 9) return null;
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
  /** Se a aba estiver fora da lista canônica, mostra o id cru. */
  className?: string;
}

export const WorkspacesBar: React.FC<WorkspacesBarProps> = ({ active, onSelect, className = '' }) => {
  return (
    <div
      role="tablist"
      aria-label="Workspaces"
      className={`flex items-center gap-0.5 p-0.5 rounded-lg bg-[#18181B] border border-[#27272A] overflow-x-auto scrollbar-none ${className}`}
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
            className={`relative h-9 shrink-0 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ${isActive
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

/**
 * Regra de contexto por workspace — fonte única para a Viewport persistente,
 * painéis laterais e timeline.
 */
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
  /** A viewport 3D ocupa a área principal do workspace. */
  viewportVisible: boolean;
  /** Timeline inferior precisa estar visível (salvo se o usuário fixou). */
  wantsTimeline: boolean;
  /** Mostra o shell de cena (Outliner + Inspetor). */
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
  return WORKSPACE_CONTEXT[active as ViewportWorkspaceId] ?? WORKSPACE_CONTEXT.cena;
}
