import React, { useState } from 'react';
import {
  Box,
  Lightbulb,
  Video,
  FolderOpen,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Copy,
  Paperclip,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import { useChatStore } from '../../store/chatStore';
import type { SceneObject } from '../../store/types';
import { IconButton, Button } from '../../components/ui';

export const OutlinerPanel: React.FC = () => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const selectObject = useProjectStore(s => s.selectObject);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const setParentById = useProjectStore(s => s.setParentById);
  const addPrimitiveObject = useProjectStore(s => s.addPrimitiveObject);
  const duplicateSelected = useProjectStore(s => s.duplicateSelected);
  const deleteSelected = useProjectStore(s => s.deleteSelected);
  const addAttachment = useChatStore(s => s.addAttachment);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const allObjects = Object.values(scene.objects);

  const renderIcon = (type: SceneObject['type']) => {
    if (type === 'LIGHT') return <Lightbulb className="w-3.5 h-3.5 text-[#E0A93B] shrink-0" />;
    if (type === 'CAMERA') return <Video className="w-3.5 h-3.5 text-[#BDBDBD] shrink-0" />;
    if (type === 'EMPTY') return <FolderOpen className="w-3.5 h-3.5 text-[#8A8A8A] shrink-0" />;
    return <Box className="w-3.5 h-3.5 text-[#4169E1] shrink-0" />;
  };

  const renderNode = (obj: SceneObject, depth: number) => {
    const children = allObjects.filter(o => o.parentId === obj.id);
    const hasChildren = children.length > 0;
    const isCollapsed = collapsed[obj.id];
    const isSelected = selectedId === obj.id;

    return (
      <div key={obj.id}>
        <div
          draggable
          onDragStart={e => {
            setDraggedId(obj.id);
            e.dataTransfer.setData('text/mixar-object', JSON.stringify({ id: obj.id, name: obj.name }));
          }}
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            if (draggedId && draggedId !== obj.id) {
              setParentById(draggedId, obj.id);
              setDraggedId(null);
            }
          }}
          onClick={e => selectObject(obj.id, e.shiftKey)}
          data-testid="outliner-object"
          data-object-id={obj.id}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={`group flex items-center justify-between pr-1.5 py-1 rounded-[6px] text-xs cursor-pointer transition-colors ${
            isSelected
              ? 'bg-[#4169E1]/22 border border-[#4169E1]/45 text-[#F2F2F2]'
              : 'text-[#BDBDBD] hover:bg-white/5 border border-transparent'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setCollapsed(prev => ({ ...prev, [obj.id]: !prev[obj.id] }));
                }}
                className="text-[#8A8A8A] hover:text-white"
              >
                {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            ) : (
              <span className="w-3 shrink-0" />
            )}
            {renderIcon(obj.type)}
            <span className="truncate">{obj.name}</span>
          </div>

          <div className="flex items-center gap-0.5 opacity-65 group-hover:opacity-100">
            <button
              type="button"
              title="Anexar objeto ao chat do Assistente Motion"
              onClick={e => {
                e.stopPropagation();
                addAttachment({ id: makeUuid(), kind: 'object', label: obj.name, objectId: obj.id });
              }}
              className="p-0.5 rounded hover:bg-white/10 text-[#8A8A8A] hover:text-[#4169E1] cursor-pointer"
            >
              <Paperclip className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={obj.visible ? 'Ocultar' : 'Mostrar'}
              onClick={e => {
                e.stopPropagation();
                mutateActiveScene(sc => {
                  if (sc.objects[obj.id]) sc.objects[obj.id].visible = !sc.objects[obj.id].visible;
                });
              }}
              className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
            >
              {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#5E5E5E]" />}
            </button>
            <button
              type="button"
              title={obj.locked ? 'Destravar' : 'Travar'}
              onClick={e => {
                e.stopPropagation();
                mutateActiveScene(sc => {
                  if (sc.objects[obj.id]) sc.objects[obj.id].locked = !sc.objects[obj.id].locked;
                });
              }}
              className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
            >
              {obj.locked ? <Lock className="w-3 h-3 text-[#E0A93B]" /> : <Unlock className="w-3 h-3 text-[#5E5E5E]" />}
            </button>
          </div>
        </div>

        {hasChildren && !isCollapsed && children.map(ch => renderNode(ch, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-[#414141]/40 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#BDBDBD]">
          Outliner ({allObjects.length})
        </span>
        <div className="flex items-center gap-1">
          <IconButton onClick={() => addPrimitiveObject('cube')} label="Novo Cubo">
            <Plus className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={duplicateSelected} disabled={!selectedId} label="Duplicar (Shift+D)">
            <Copy className="w-3.5 h-3.5" />
          </IconButton>
          <IconButton onClick={deleteSelected} disabled={!selectedId} variant="danger" label="Apagar (X)">
            <Trash2 className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Drop onto root header to unparent */}
      <div
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          if (draggedId) {
            setParentById(draggedId, null);
            setDraggedId(null);
          }
        }}
        className="flex-1 overflow-y-auto p-1.5 space-y-2"
      >
        {scene.collections.map(collName => {
          const rootsInColl = allObjects.filter(o => !o.parentId && o.collection === collName);
          return (
            <div key={collName} className="space-y-0.5">
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A8A8A] flex items-center gap-1.5">
                <FolderOpen className="w-3 h-3 text-[#4169E1]" />
                <span>{collName}</span>
                <span className="font-mono text-[#5E5E5E]">({rootsInColl.length})</span>
              </div>
              {rootsInColl.map(root => renderNode(root, 0))}
            </div>
          );
        })}
      </div>

      <div className="p-2 border-t border-[#414141]/40 grid grid-cols-2 gap-1.5">
        <Button size="xs" variant="secondary" onClick={() => addPrimitiveObject('cube')}>
          + Cubo
        </Button>
        <Button size="xs" variant="secondary" onClick={() => addPrimitiveObject('sphere')}>
          + Esfera
        </Button>
      </div>
    </div>
  );
};
