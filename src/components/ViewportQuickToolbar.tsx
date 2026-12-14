import React, { useState, useCallback } from 'react';
import {
  Move,
  RotateCw,
  Maximize2,
  Copy,
  RotateCcw,
  Trash2,
  GitBranch,
  GitMerge,
  Box,
  Circle,
  Lightbulb,
  Grid,
  Key,
  Zap,
  Plus,
  X,
  HelpCircle,
} from 'lucide-react';
import { useProjectStore } from '../store/projectStore';
import { IconButton } from './ui';

interface ToolInfo {
  id: string;
  name: string;
  shortcut: string;
  description: string;
  icon: React.ReactNode;
  action: () => void;
}

export const ViewportQuickToolbar: React.FC = () => {
  const {
    selectedId,
    selectedIds,
    setActiveTool,
    activeTool,
    duplicateSelected,
    deleteSelected,
    resetPSR,
    ungroupSelected,
    makeSelectedEditable,
    insertKeyframePSR,
    applyEasyEase,
    addPrimitiveObject,
    addLightObject,
    addMographCloner,
    pushToast,
  } = useProjectStore();

  const [activeToolInfo, setActiveToolInfo] = useState<ToolInfo | null>(null);
  const [showHelpCard, setShowHelpCard] = useState(false);

  const tools: ToolInfo[] = [
    {
      id: 'move',
      name: 'Mover',
      shortcut: 'G',
      description: 'Move o(s) objeto(s) selecionado(s) no espaço 3D. Arraste os eixos do gizmo ou use G + X/Y/Z para restringir ao eixo.',
      icon: <Move className="w-4 h-4" />,
      action: () => setActiveTool('translate'),
    },
    {
      id: 'rotate',
      name: 'Rotacionar',
      shortcut: 'R',
      description: 'Rotaciona o(s) objeto(s) selecionado(s). Arraste as alças circulares do gizmo ou use R + X/Y/Z para restringir ao eixo.',
      icon: <RotateCw className="w-4 h-4" />,
      action: () => setActiveTool('rotate'),
    },
    {
      id: 'scale',
      name: 'Escalar',
      shortcut: 'S',
      description: 'Escala o(s) objeto(s) selecionado(s). Arraste os cubos do gizmo ou use S + X/Y/Z para restringir ao eixo.',
      icon: <Maximize2 className="w-4 h-4" />,
      action: () => setActiveTool('scale'),
    },
    {
      id: 'duplicate',
      name: 'Duplicar',
      shortcut: 'Ctrl+D',
      description: 'Cria uma cópia do objeto selecionado com materiais e transformações independentes, deslocada levemente na diagonal.',
      icon: <Copy className="w-4 h-4" />,
      action: () => {
        if (selectedId) duplicateSelected();
        else pushToast('info', 'Duplicar (Ctrl+D)', 'Selecione um objeto para duplicar.');
      },
    },
    {
      id: 'reset-psr',
      name: 'Resetar PSR',
      shortcut: 'Alt+R',
      description: 'Zera Position [0,0,0], Rotation [0,0,0] e reseta Scale para [1,1,1] do objeto selecionado.',
      icon: <RotateCcw className="w-4 h-4" />,
      action: () => {
        if (selectedId) resetPSR(selectedId);
        else pushToast('info', 'Resetar PSR (Alt+R)', 'Selecione um objeto para resetar.');
      },
    },
    {
      id: 'delete',
      name: 'Excluir',
      shortcut: 'Delete',
      description: 'Remove o(s) objeto(s) selecionado(s) da cena, incluindo seus filhos na hierarquia.',
      icon: <Trash2 className="w-4 h-4" />,
      action: () => {
        if (selectedIds.length > 0) deleteSelected();
        else pushToast('info', 'Excluir (Delete)', 'Selecione objeto(s) para excluir.');
      },
    },
    {
      id: 'group-null',
      name: 'Agrupar em Null',
      shortcut: 'Alt+G',
      description: 'Cria um objeto Null (Empty) na média das posições dos selecionados e os torna filhos, preservando suas posições mundiais. Útil para animar grupos juntos.',
      icon: <GitBranch className="w-4 h-4" />,
      action: () => {
        if (selectedIds.length > 0) {
          const store = useProjectStore.getState();
          store.groupSelectedInNull();
        } else {
          pushToast('info', 'Agrupar em Null (Alt+G)', 'Selecione 2+ objetos para agrupar.');
        }
      },
    },
    {
      id: 'ungroup',
      name: 'Desagrupar',
      shortcut: 'Shift+G',
      description: 'Move os filhos do Null selecionado de volta ao nível pai/raiz, preservando posições mundiais, e remove o Null vazio.',
      icon: <GitMerge className="w-4 h-4" />,
      action: () => {
        if (selectedIds.length > 0) ungroupSelected();
        else pushToast('info', 'Desagrupar (Shift+G)', 'Selecione um Null para desagrupar.');
      },
    },
    {
      id: 'make-editable',
      name: 'Tornar Editável',
      shortcut: 'C',
      description: 'Converte primitivas paramétricas (Cubo, Esfera, etc.) ou Cloners MoGraph em malha editável com vértices, arestas e faces manipuláveis.',
      icon: <Box className="w-4 h-4" />,
      action: () => {
        if (selectedId) makeSelectedEditable();
        else pushToast('info', 'Tornar Editável (C)', 'Selecione um objeto paramétrico ou Cloner.');
      },
    },
    {
      id: 'add-cube',
      name: 'Adicionar Cubo',
      shortcut: '',
      description: 'Adiciona um cubo primitivo na posição do cursor 3D com material PBR padrão.',
      icon: <Box className="w-4 h-4" />,
      action: () => addPrimitiveObject('cube'),
    },
    {
      id: 'add-sphere',
      name: 'Adicionar Esfera',
      shortcut: '',
      description: 'Adiciona uma esfera primitiva na posição do cursor 3D com material PBR padrão.',
      icon: <Circle className="w-4 h-4" />,
      action: () => addPrimitiveObject('sphere'),
    },
    {
      id: 'add-light',
      name: 'Adicionar Luz',
      shortcut: '',
      description: 'Adiciona uma Point Light na cena com intensidade e cor padrão.',
      icon: <Lightbulb className="w-4 h-4" />,
      action: () => addLightObject('point'),
    },
    {
      id: 'add-cloner',
      name: 'Criar Cloner MoGraph',
      shortcut: '',
      description: 'Cria um Cloner MoGraph (Linear/Grid/Radial) usando o objeto selecionado como fonte. Parâmetros animáveis na Timeline.',
      icon: <Grid className="w-4 h-4" />,
      action: () => {
        if (selectedId) addMographCloner('linear', selectedId);
        else pushToast('info', 'Cloner MoGraph', 'Selecione um objeto para usar como fonte do Cloner.');
      },
    },
    {
      id: 'keyframe-psr',
      name: 'Gravar Keyframe PSR',
      shortcut: 'K',
      description: 'Insere keyframes de Position, Rotation e Scale no frame atual da Timeline para o objeto selecionado.',
      icon: <Key className="w-4 h-4" />,
      action: () => {
        if (selectedId) insertKeyframePSR();
        else pushToast('info', 'Gravar Keyframe (K)', 'Selecione um objeto e posicione o playhead.');
      },
    },
    {
      id: 'easy-ease',
      name: 'Easy Ease / Suavizar',
      shortcut: 'F9',
      description: 'Aplica interpolação Bezier suave (easy ease) aos keyframes selecionados na Timeline, criando transições naturais.',
      icon: <Zap className="w-4 h-4" />,
      action: () => {
        if (selectedId) applyEasyEase();
        else pushToast('info', 'Easy Ease (F9)', 'Selecione um objeto com keyframes na Timeline.');
      },
    },
  ];

  const handleToolClick = useCallback((tool: ToolInfo) => {
    tool.action();
    setActiveToolInfo(tool);
    setShowHelpCard(true);
  }, []);

  const closeHelpCard = useCallback(() => {
    setShowHelpCard(false);
    setActiveToolInfo(null);
  }, []);

  const transformTools = tools.slice(0, 3);
  const editTools = tools.slice(3, 6);
  const hierarchyTools = tools.slice(6, 9);
  const creationTools = tools.slice(9, 13);
  const animationTools = tools.slice(13, 15);

  return (
    <div className="flex flex-col gap-2">
      {/* Quick Access Toolbar */}
      <div className="flex items-center gap-1.5 flex-wrap px-2 py-1.5 bg-[#0d131a]/92 border border-white/[0.08] rounded-2xl shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-0.5 border-r border-white/[0.08] pr-1.5 mr-1.5">
          {transformTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleToolClick(tool)}
              title={`${tool.name} (${tool.shortcut})`}
              className={`p-1.5 rounded-xl transition-colors flex items-center justify-center ${
                activeTool === tool.id.replace('move', 'translate').replace('rotate', 'rotate').replace('scale', 'scale')
                  ? 'bg-[#102e2a] text-[#6ee7b7]'
                  : 'text-[#cbd5e1] hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              {tool.icon}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 border-r border-white/[0.08] pr-1.5 mr-1.5">
          {editTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleToolClick(tool)}
              title={`${tool.name} (${tool.shortcut})`}
              className="p-1.5 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] transition-colors flex items-center justify-center"
            >
              {tool.icon}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 border-r border-white/[0.08] pr-1.5 mr-1.5">
          {hierarchyTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleToolClick(tool)}
              title={`${tool.name} (${tool.shortcut})`}
              className="p-1.5 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] transition-colors flex items-center justify-center"
            >
              {tool.icon}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 border-r border-white/[0.08] pr-1.5 mr-1.5">
          {creationTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleToolClick(tool)}
              title={tool.name}
              className="p-1.5 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] transition-colors flex items-center justify-center"
            >
              {tool.icon}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5">
          {animationTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleToolClick(tool)}
              title={`${tool.name} (${tool.shortcut})`}
              className="p-1.5 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/[0.04] transition-colors flex items-center justify-center"
            >
              {tool.icon}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Help Card */}
      {showHelpCard && activeToolInfo && (
        <div className="relative studio-glass-popover rounded-2xl p-3 shadow-2xl border border-white/[0.1] animate-fade-in">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#102e2a] border border-[#34d399]/35 flex items-center justify-center flex-shrink-0 text-[#6ee7b7]">
              {activeToolInfo.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-white text-sm">{activeToolInfo.name}</h4>
                  <span className="text-xs font-mono text-[#6ee7b7] bg-[#052e16] px-1.5 py-0.5 rounded">{activeToolInfo.shortcut}</span>
                </div>
                <button
                  type="button"
                  onClick={closeHelpCard}
                  className="p-1 rounded-lg text-[#64748b] hover:text-white hover:bg-white/[0.04] transition-colors flex-shrink-0"
                  aria-label="Fechar ajuda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-sm text-[#94a3b8] mt-1.5 leading-relaxed">{activeToolInfo.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};