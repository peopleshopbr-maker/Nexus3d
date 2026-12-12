import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, Film, Image as ImageIcon, Package, X } from 'lucide-react';
import { generateIframeEmbedCode, generateReactEmbedCode } from '../engine/exportEngine';
import type { MoGraphClonerConfig } from '../engine/mographEngine';
import type { MotionObjectNode, SceneGlobalSettings, StoryboardMarker } from '../types/studio';
import { generateBlenderPythonScript, buildBlender53BakeData } from '../three/studioExporter';
import type { MographDynamicsSettings } from '../engine/wasmPhysicsBridge';

interface CodeExportModalProps {
  open: boolean;
  onClose: () => void;
  projectName: string;
  motionObjects: MotionObjectNode[];
  mographConfig: MoGraphClonerConfig;
  globalSettings: SceneGlobalSettings;
  dynamics: MographDynamicsSettings;
  markers: StoryboardMarker[];
  totalFrames: number;
  fps: number;
  onExportMographGlb: () => void;
  onExportBlenderZip: () => void;
  onCapturePng: () => void;
  isRecordingVideo: boolean;
  onToggleVideoRecord: () => void;
}

export const CodeExportModal: React.FC<CodeExportModalProps> = ({
  open,
  onClose,
  projectName,
  motionObjects,
  mographConfig,
  globalSettings,
  dynamics,
  markers,
  totalFrames,
  fps,
  onExportMographGlb,
  onExportBlenderZip,
  onCapturePng,
  isRecordingVideo,
  onToggleVideoRecord,
}) => {
  const [tab, setTab] = useState<'react' | 'iframe' | 'blender'>('react');
  const [copied, setCopied] = useState(false);

  const codeText = useMemo(() => {
    if (tab === 'iframe') return generateIframeEmbedCode();
    if (tab === 'blender') {
      const bake = buildBlender53BakeData({
        mographConfig,
        motionObjects,
        dynamics,
        markers,
        totalFrames: Math.min(totalFrames, 30),
        fps,
      });
      return generateBlenderPythonScript(bake);
    }
    return generateReactEmbedCode({ projectName, motionObjects, mographConfig, globalSettings });
  }, [tab, projectName, motionObjects, mographConfig, globalSettings, dynamics, markers, totalFrames, fps]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#1E1E20] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#1C1C1E]">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Code2 className="w-4 h-4 text-sky-400" />
            <span>Exportar Cena, Código React &amp; Blender 5.3+</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#18181B]">
          <div className="flex items-center gap-1 bg-black/30 p-1 rounded-lg">
            {(['react', 'iframe', 'blender'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  tab === k ? 'bg-[#2C2C30] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {k === 'react' ? 'React / Three.js' : k === 'iframe' ? 'Iframe Embed' : 'Blender 5.3+ (bpy)'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportMographGlb}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/30 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar .GLB</span>
            </button>
            <button
              type="button"
              onClick={onExportBlenderZip}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30 flex items-center gap-1.5"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Blender 5.3+ (.ZIP)</span>
            </button>
            <button
              type="button"
              onClick={onCapturePng}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white/5 text-zinc-200 hover:bg-white/10 border border-white/10 flex items-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={onToggleVideoRecord}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 ${
                isRecordingVideo
                  ? 'bg-rose-500/25 text-rose-300 border-rose-500/40'
                  : 'bg-white/5 text-zinc-200 hover:bg-white/10 border-white/10'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{isRecordingVideo ? 'Parar Vídeo' : 'Gravar .WebM'}</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-[260px] overflow-auto bg-[#121214] p-4">
          <button
            type="button"
            onClick={handleCopy}
            className="absolute top-3 right-3 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#2C2C30] text-zinc-100 hover:bg-[#3A3A3F] border border-white/10 flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <pre className="text-[11px] leading-relaxed font-mono text-zinc-200 whitespace-pre overflow-x-auto pr-20">
            {codeText}
          </pre>
        </div>
      </div>
    </div>
  );
};
