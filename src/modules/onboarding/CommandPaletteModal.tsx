import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Modal } from '../../components/ui';

export interface CommandItem {
  id: string;
  label: string;
  shortcut?: string;
  action: () => void;
}

export const CommandPaletteModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  commands: CommandItem[];
}> = ({ isOpen, onClose, commands }) => {
  const [query, setQuery] = useState('');
  const filtered = commands.filter(c => c.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Busca de Comandos" maxWidth="max-w-md">
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 px-2.5 h-8 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/60 focus-within:border-[#4169E1]">
          <Search className="w-3.5 h-3.5 text-[#8A8A8A]" />
          <input
            autoFocus
            type="text"
            placeholder="Digite um comando (ex: Cubo, Render, Preferências)..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-xs text-[#F2F2F2] focus:outline-none"
          />
        </div>
        <div className="max-h-64 overflow-y-auto space-y-1">
          {filtered.map(cmd => (
            <button
              key={cmd.id}
              type="button"
              onClick={() => {
                cmd.action();
                onClose();
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] bg-[#0C0C0D]/60 hover:bg-[#4169E1]/20 text-xs text-[#F2F2F2] cursor-pointer"
            >
              <span>{cmd.label}</span>
              {cmd.shortcut && (
                <span className="px-1.5 py-0.5 rounded bg-[#1C1C1E] font-mono text-[10px] text-[#8A8A8A]">
                  {cmd.shortcut}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};
