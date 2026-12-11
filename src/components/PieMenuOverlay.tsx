/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Move,
  RotateCw,
  Maximize2,
  Plus,
  Trash2,
  Box,
  X,
  Eye,
  Compass,
  Layers,
  Grid,
  Camera,
  Sparkles,
  FilePlus2,
  Download,
  Upload,
  Globe,
  Crosshair,
  Sun,
  Film,
} from 'lucide-react';

export type PieMenuKind = 'quick' | 'views' | 'shading' | 'snap' | 'pivot' | 'modes' | 'file';

export interface PieSliceItem {
  id: string;
  label: string;
  angleDeg: number;
  icon: React.FC<{ className?: string }>;
}

interface PieMenuOverlayProps {
  isOpen: boolean;
  kind?: PieMenuKind;
  position: { x: number; y: number };
  radius: number;
  animationTimeout: number;
  isPt: boolean;
  onClose: () => void;
  onAction: (action: string) => void;
}

export const PieMenuOverlay: React.FC<PieMenuOverlayProps> = ({
  isOpen,
  kind = 'quick',
  position,
  radius,
  animationTimeout,
  isPt,
  onClose,
  onAction,
}) => {
  if (!isOpen) return null;

  const catalog: Record<PieMenuKind, { title: string; items: PieSliceItem[] }> = {
    quick: {
      title: isPt ? 'Menu Rápido (Q)' : 'Quick Menu (Q)',
      items: [
        { id: 'translate', label: isPt ? 'Mover (G)' : 'Move (G)', angleDeg: -90, icon: Move },
        { id: 'rotate', label: isPt ? 'Girar (R)' : 'Rotate (R)', angleDeg: -30, icon: RotateCw },
        { id: 'scale', label: isPt ? 'Escala (S)' : 'Scale (S)', angleDeg: 30, icon: Maximize2 },
        { id: 'delete', label: isPt ? 'Excluir (X)' : 'Delete (X)', angleDeg: 90, icon: Trash2 },
        { id: 'add_sphere', label: isPt ? '+ Esfera' : '+ Sphere', angleDeg: 150, icon: Plus },
        { id: 'add_cube', label: isPt ? '+ Cubo' : '+ Cube', angleDeg: 210, icon: Box },
      ],
    },
    views: {
      title: isPt ? 'Vistas (`)' : 'Views (`)',
      items: [
        { id: 'view_top', label: isPt ? 'Topo (7)' : 'Top (7)', angleDeg: -90, icon: Compass },
        { id: 'view_right', label: isPt ? 'Direita (3)' : 'Right (3)', angleDeg: -30, icon: Compass },
        { id: 'view_camera', label: isPt ? 'Câmera (0)' : 'Camera (0)', angleDeg: 30, icon: Camera },
        { id: 'view_bottom', label: isPt ? 'Inferior' : 'Bottom', angleDeg: 90, icon: Compass },
        { id: 'view_left', label: isPt ? 'Esquerda' : 'Left', angleDeg: 150, icon: Compass },
        { id: 'view_front', label: isPt ? 'Frente (1)' : 'Front (1)', angleDeg: 210, icon: Compass },
      ],
    },
    shading: {
      title: 'Shading (Z)',
      items: [
        { id: 'shade_rendered', label: 'Rendered', angleDeg: -90, icon: Sun },
        { id: 'shade_material', label: 'Material Preview', angleDeg: 0, icon: Sparkles },
        { id: 'shade_wireframe', label: 'Wireframe (Shift+Z)', angleDeg: 90, icon: Grid },
        { id: 'shade_solid', label: 'Solid', angleDeg: 180, icon: Box },
        { id: 'toggle_xray', label: 'X-Ray (Alt+Z)', angleDeg: 225, icon: Eye },
      ],
    },
    snap: {
      title: 'Snap (Shift+S)',
      items: [
        { id: 'snap_cursor_origin', label: isPt ? 'Cursor p/ Origem' : 'Cursor to World Origin', angleDeg: -90, icon: Crosshair },
        { id: 'snap_cursor_selected', label: isPt ? 'Cursor p/ Seleção' : 'Cursor to Selected', angleDeg: 0, icon: Crosshair },
        { id: 'snap_selected_cursor', label: isPt ? 'Seleção p/ Cursor' : 'Selection to Cursor', angleDeg: 90, icon: Move },
        { id: 'toggle_grid_snap', label: isPt ? 'Alternar Snap Grade' : 'Toggle Grid Snap', angleDeg: 180, icon: Grid },
      ],
    },
    pivot: {
      title: isPt ? 'Ponto de Pivô (.)' : 'Pivot Point (.)',
      items: [
        { id: 'pivot_median', label: 'Median Point', angleDeg: -90, icon: Crosshair },
        { id: 'pivot_cursor', label: '3D Cursor', angleDeg: 0, icon: Crosshair },
        { id: 'pivot_individual', label: 'Individual Origins', angleDeg: 90, icon: Compass },
        { id: 'pivot_active', label: 'Active Element', angleDeg: 180, icon: Box },
      ],
    },
    modes: {
      title: isPt ? 'Modos (Ctrl+Tab)' : 'Modes (Ctrl+Tab)',
      items: [
        { id: 'mode_object', label: isPt ? 'Object Mode' : 'Object Mode', angleDeg: -90, icon: Box },
        { id: 'mode_edit', label: isPt ? 'Edit Mode (Tab)' : 'Edit Mode (Tab)', angleDeg: -18, icon: Grid },
        { id: 'mode_paint', label: isPt ? 'Texture Paint' : 'Texture Paint', angleDeg: 54, icon: Layers },
        { id: 'mode_uv', label: 'UV Editing', angleDeg: 126, icon: Grid },
        { id: 'mode_camera', label: isPt ? 'Câmera / Animação' : 'Camera / Director', angleDeg: 198, icon: Film },
      ],
    },
    file: {
      title: isPt ? 'Arquivo (F4)' : 'File (F4)',
      items: [
        { id: 'file_new', label: isPt ? 'Novo Projeto (Ctrl+N)' : 'New (Ctrl+N)', angleDeg: -90, icon: FilePlus2 },
        { id: 'file_import_3d', label: isPt ? 'Importar 3D (.glb/.obj)' : 'Import 3D', angleDeg: -30, icon: Upload },
        { id: 'file_export_glb', label: isPt ? 'Exportar GLB (.glb)' : 'Export GLB', angleDeg: 30, icon: Download },
        { id: 'file_save', label: isPt ? 'Salvar JSON (Ctrl+S)' : 'Save (Ctrl+S)', angleDeg: 90, icon: Download },
        { id: 'file_open', label: isPt ? 'Abrir JSON (Ctrl+O)' : 'Open (Ctrl+O)', angleDeg: 150, icon: Upload },
        { id: 'file_publish', label: isPt ? 'Publicar Web HTML' : 'Publish Web HTML', angleDeg: 210, icon: Globe },
      ],
    },
  };

  const activeCatalog = catalog[kind];
  const clampedX = Math.max(150, Math.min(window.innerWidth - 150, position.x));
  const clampedY = Math.max(150, Math.min(window.innerHeight - 150, position.y));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[1px]"
      onClick={onClose}
      onContextMenu={e => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{
          left: clampedX,
          top: clampedY,
          transition: `transform ${animationTimeout}s ease-out, opacity ${animationTimeout}s ease-out`,
        }}
      >
        <div className="absolute left-1/2 -translate-x-1/2 -top-11 px-2.5 py-0.5 rounded-[6px] bg-[#0C0C0D]/95 border border-[#4169E1]/50 text-[10px] font-mono text-[#BDBDBD] whitespace-nowrap">
          {activeCatalog.title}
        </div>

        {/* Center Ring */}
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onClose();
          }}
          className="pointer-events-auto w-9 h-9 -ml-4.5 -mt-4.5 rounded-full bg-[#161617]/95 border border-[#4169E1] flex items-center justify-center text-[#F2F2F2] shadow-xl hover:bg-[#222224] cursor-pointer"
          title="Fechar Pie Menu (Esc)"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Radial Pie Slices */}
        {activeCatalog.items.map(item => {
          const rad = (item.angleDeg * Math.PI) / 180;
          const x = Math.cos(rad) * radius;
          const y = Math.sin(rad) * radius;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={e => {
                e.stopPropagation();
                onAction(item.id);
                onClose();
              }}
              style={{
                transform: `translate(${x}px, ${y}px) translate(-50%, -50%)`,
              }}
              className="pointer-events-auto absolute left-0 top-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#161617]/95 backdrop-blur-xl border border-[#414141] hover:border-[#4169E1] hover:bg-[#4169E1] text-[#F2F2F2] text-xs font-medium shadow-lg whitespace-nowrap transition-colors cursor-pointer"
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
