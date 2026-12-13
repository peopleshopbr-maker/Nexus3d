/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Box, Layers, Sliders, FileCode, X } from 'lucide-react';
import { NexusLogo } from './NexusLogo';

interface SplashScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSpace: (space: 'cena' | 'pintura' | 'codebase') => void;
  onOpenPreferences: () => void;
  isPt: boolean;
}

export const SplashScreenModal: React.FC<SplashScreenModalProps> = ({
  isOpen,
  onClose,
  onSelectSpace,
  onOpenPreferences,
  isPt,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#161617]/95 backdrop-blur-2xl border border-[#414141] rounded-2xl shadow-2xl overflow-hidden text-xs text-[#F2F2F2]"
        onClick={e => e.stopPropagation()}
      >
        {/* Banner */}
        <div className="relative h-36 bg-gradient-to-br from-[#0C0C0D] via-[#1b2e22] to-[#121212] p-5 flex flex-col justify-between border-b border-[#414141]/50">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1 rounded-md text-[#8A8A8A] hover:text-white hover:bg-black/30"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3">
            <NexusLogo size={36} className="shrink-0 shadow-lg shadow-black/50" />
            <div>
              <div className="text-base font-extrabold tracking-tight">Motion Studio</div>
              <div className="text-[11px] text-[#6B8EFF] font-mono">Blender 5.3.0 LTS Compatible</div>
            </div>
          </div>

          <div className="text-[11px] text-[#BDBDBD]">
            {isPt
              ? 'Overlay 3D Open-Source • RTX 3050 CUDA/OptiX • Assistente Motion'
              : 'Open-Source 3D Overlay • RTX 3050 CUDA/OptiX • Motion AI Assistant'}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="p-4 space-y-2">
          <div className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider mb-1.5">
            {isPt ? 'Novo Arquivo / Espaço de Trabalho' : 'New File / Workspace'}
          </div>

          <button
            onClick={() => {
              onSelectSpace('cena');
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0C0C0D] hover:bg-[#222224] border border-[#414141]/40 transition text-left"
          >
            <Box className="w-4 h-4 text-[#4169E1]" />
            <div>
              <div className="font-medium">{isPt ? 'Cena 3D Geral' : 'General 3D Scene'}</div>
              <div className="text-[10px] text-[#8A8A8A]">Viewport 3D + Outliner + Assistente Motion</div>
            </div>
          </button>

          <button
            onClick={() => {
              onSelectSpace('pintura');
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0C0C0D] hover:bg-[#222224] border border-[#414141]/40 transition text-left"
          >
            <Layers className="w-4 h-4 text-sky-400" />
            <div>
              <div className="font-medium">{isPt ? 'Pintura em Camadas PBR' : 'Layered PBR Texture Paint'}</div>
              <div className="text-[10px] text-[#8A8A8A]">Principled BSDF + ShaderNodeMix</div>
            </div>
          </button>

          <button
            onClick={() => {
              onSelectSpace('codebase');
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0C0C0D] hover:bg-[#222224] border border-[#414141]/40 transition text-left"
          >
            <FileCode className="w-4 h-4 text-amber-400" />
            <div>
              <div className="font-medium">{isPt ? 'Overlay Blender 5.3 & Build' : 'Blender 5.3 Overlay & Build'}</div>
              <div className="text-[10px] text-[#8A8A8A]">instalar_nexus3d.py • build.bat</div>
            </div>
          </button>

          <div className="pt-2 border-t border-[#414141]/40 flex justify-between items-center">
            <button
              onClick={() => {
                onClose();
                onOpenPreferences();
              }}
              className="flex items-center gap-1.5 text-[#BDBDBD] hover:text-white py-1"
            >
              <Sliders className="w-3.5 h-3.5 text-[#4169E1]" />
              <span>{isPt ? 'Preferências de Interface (Ctrl+,)' : 'Interface Preferences (Ctrl+,)'}</span>
            </button>
            <span className="text-[10px] text-[#5E5E5E]">v5.3.0</span>
          </div>
        </div>
      </div>
    </div>
  );
};
