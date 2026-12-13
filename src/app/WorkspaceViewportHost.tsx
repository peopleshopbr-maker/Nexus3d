import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { Viewport3D } from '../modules/viewport/Viewport3D';
import { ErrorBoundary } from '../components/ui';
import type { SpaceTab } from '../store/types';

/**
 * Host persistente da Viewport WebGL.
 *
 * PROBLEMA (antes): a `<Viewport3D />` era renderizada DENTRO de cada bloco
 * condicional de workspace (`{activeSpace === 'cena' && …}`), então trocar de
 * aba desmontava o componente → `WebGLRenderer.dispose()`, `THREE.Scene`
 * recriada, câmera resetada, perda do contexto WebGL e recompilação de shaders.
 *
 * SOLUÇÃO: o host aparece sempre com o MESMO `key` (ver App.tsx), então o
 * React reutiliza a mesma instância em todos os slots. A troca de aba só
 * altera `display` (esconder sem desmontar) e a props `compact`.
 *
 * Regra: o host nunca ramifica em condicional que devolva um componente
 * diferente; o slot interno só é criado uma vez (`mountedRef`).
 */

export interface WorkspaceViewportHostProps {
  active: SpaceTab;
  /** Layout compacto da Viewport: em Cena com painéis laterais abertos. */
  compact: boolean;
  /** Deve aparecer no espaço atual. */
  visible: boolean;
  /** Primeiro slot de viewport: monta o canvas imediatamente. */
  mount: boolean;
}

let activeSpaceGlobal: SpaceTab = 'cena';

/** Aba ativa compartilhada (usada pela Viewport para contextualizar helpers). */
export function getActiveSpace(): SpaceTab {
  return activeSpaceGlobal;
}

const SceneViewportSlot: React.FC<{ compact: boolean; visible: boolean; onMounted: () => void }> = ({
  compact,
  visible,
  onMounted,
}) => {
  useEffect(() => {
    onMounted();
    // Intencionalmente apenas no mount: o slot só existe uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="flex-1 flex flex-col min-w-0 min-h-0 relative bg-[#262626]"
      style={{ display: visible ? 'flex' : 'none' }}
      aria-hidden={!visible}
    >
      <ErrorBoundary name="Viewport Principal">
        <Viewport3D isPt compact={compact} />
      </ErrorBoundary>
    </div>
  );
};

export const WorkspaceViewportHost: React.FC<WorkspaceViewportHostProps> = ({
  active,
  compact,
  visible,
  mount,
}) => {
  // Atualiza a aba ativa ANTES do render do filho (helpers leem no build).
  useMemo(() => {
    activeSpaceGlobal = active;
  }, [active]);

  const mountedRef = useRef(false);
  const shouldMount = mount || mountedRef.current;
  // Cena com painéis abertos → layout compacto (menos chrome dentro da Viewport).
  const isCompact = active === 'cena' && compact;

  if (!shouldMount) {
    // Nenhuma aba WebGL ainda: placeholder leve, sem criar canvas.
    return (
      <div className="flex-1 flex items-center justify-center min-w-0 min-h-0 bg-[#262626] text-[11px] text-[#71717A]">
        <Suspense fallback={null}>
          <span>Abra Cena, UV, Texturas ou outra aba 3D para iniciar a Viewport.</span>
        </Suspense>
      </div>
    );
  }

  return (
    <div
      className="flex-1 flex flex-col min-w-0 min-h-0 relative"
      style={{ display: visible ? 'flex' : 'none' }}
      data-workspace={active}
      data-viewport-mounted="true"
      data-viewport-workspace={active}
    >
      <SceneViewportSlot
        compact={isCompact}
        visible={visible}
        onMounted={() => {
          mountedRef.current = true;
        }}
      />
    </div>
  );
};
