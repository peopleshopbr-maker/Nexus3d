import React, { useState } from 'react';
import { Sparkles, ArrowRight, Check } from 'lucide-react';
import { Modal, Button } from '../../components/ui';

const TOUR_STEPS = [
  {
    title: '1. Viewport 3D Desobstruído',
    body: 'Clique em qualquer objeto para selecionar e use G (Mover), R (Rotacionar), S (Escalar), F (Focar) e Tab para Modo Edição de vértices.',
  },
  {
    title: '2. Outliner & Propriedades',
    body: 'À esquerda você organiza coleções, arrasta objetos para criar hierarquias pai/filho, edita materiais PBR, modificadores e histórico de operações.',
  },
  {
    title: '3. Assistente Motion com Function Calling',
    body: 'À direita, peça ao Assistente Motion para modelar hierarquias ("crie uma mesa com 4 pernas e um vaso"), ajustar iluminação ou rabisque na tela com o botão Caneta!',
  },
  {
    title: '4. Multi-Cenas, Lanes e Persistência',
    body: 'Suas cenas, histórico de chat e layout são salvos automaticamente no IndexedDB. Use o modo Scene-build (Lane) para testar mudanças da IA antes de mesclar.',
  },
];

export const TourOverlay: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState(0);
  const cur = TOUR_STEPS[step];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tour Guiado • Motion Studio"
      subtitle={`Passo ${step + 1} de ${TOUR_STEPS.length}`}
      maxWidth="max-w-md"
      footer={
        <div className="flex items-center justify-between w-full">
          <Button variant="ghost" onClick={onClose}>Pular</Button>
          {step < TOUR_STEPS.length - 1 ? (
            <Button variant="primary" onClick={() => setStep(s => s + 1)}>
              Próximo <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          ) : (
            <Button variant="primary" onClick={onClose}>
              <Check className="w-3.5 h-3.5" /> Começar a Criar
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="flex items-center gap-2 text-[#4169E1] font-semibold">
          <Sparkles className="w-4 h-4" />
          <span>{cur.title}</span>
        </div>
        <p className="text-[#BDBDBD] leading-relaxed">{cur.body}</p>
        <div className="flex gap-1 pt-2">
          {TOUR_STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-[#4169E1]' : 'bg-[#262629]'}`}
            />
          ))}
        </div>
      </div>
    </Modal>
  );
};
