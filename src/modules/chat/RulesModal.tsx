import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useProjectStore, makeUuid } from '../../store/projectStore';
import { Modal, Button, Toggle, Select } from '../../components/ui';

export const RulesModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const rules = useProjectStore(s => s.project.rules);
  const mutateRules = (updater: (prev: typeof rules) => typeof rules) => {
    useProjectStore.setState(state => ({
      project: { ...state.project, rules: updater(state.project.rules), updatedAt: new Date().toISOString() },
    }));
  };

  const [draft, setDraft] = useState('');
  const [scope, setScope] = useState<'global' | 'project'>('project');

  const addRule = () => {
    if (!draft.trim()) return;
    mutateRules(prev => [...prev, { id: makeUuid(), scope, text: draft.trim(), enabled: true }]);
    setDraft('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Regras do Assistente Motion"
      subtitle="Instruções personalizadas injetadas no prompt de sistema do Assistente Motion."
      footer={<Button variant="primary" onClick={onClose}>Fechar</Button>}
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <Select
            value={scope}
            onChange={v => setScope(v as 'global' | 'project')}
            options={[
              { value: 'project', label: 'Projeto' },
              { value: 'global', label: 'Global' },
            ]}
          />
          <input
            type="text"
            placeholder="Ex: Sempre use estilo low-poly e paleta cyberpunk..."
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addRule()}
            className="flex-1 h-7 px-2.5 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/60 text-[#F2F2F2] focus:outline-none focus:border-[#4169E1]"
          />
          <Button size="sm" variant="primary" onClick={addRule}>
            <Plus className="w-3.5 h-3.5" /> Adicionar
          </Button>
        </div>

        <div className="space-y-2">
          {rules.map(rule => (
            <div
              key={rule.id}
              className="p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2.5 flex-1">
                <Toggle
                  checked={rule.enabled}
                  onChange={checked =>
                    mutateRules(prev => prev.map(r => (r.id === rule.id ? { ...r, enabled: checked } : r)))
                  }
                />
                <div className="space-y-0.5">
                  <span className="inline-block px-1.5 py-0.2 rounded bg-[#1C1C1E] text-[10px] font-mono text-[#4169E1]">
                    {rule.scope}
                  </span>
                  <p className="text-[#F2F2F2]">{rule.text}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => mutateRules(prev => prev.filter(r => r.id !== rule.id))}
                className="text-[#8A8A8A] hover:text-[#E5484D] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
};
