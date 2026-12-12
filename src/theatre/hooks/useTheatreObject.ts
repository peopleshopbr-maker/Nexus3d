import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  TheatreProject,
  TheatreSheet,
  TheatreSheetObject,
  type InferProps,
  type PropSchema,
  type SequenceOptions,
} from '../core/AnimationEngine';

export interface UseTheatreObjectOptions<S extends Record<string, PropSchema>> {
  props?: InferProps<S>;
  target?: unknown;
  sequence?: SequenceOptions;
}

export interface UseTheatreObjectResult<S extends Record<string, PropSchema>> {
  sheet: TheatreSheet;
  object: TheatreSheetObject<S>;
  /** Props reativas tipadas (proxy): leitura/escrita direta com auto-key. */
  props: InferProps<S>;
  revision: number;
}

/**
 * Registra (ou recupera) um Sheet Object na sheet indicada e o liga ao alvo
 * Three.js/objeto. O schema deve ser estável entre renders (memoizado pelo chamador).
 */
export function useTheatreObject<S extends Record<string, PropSchema>>(
  project: TheatreProject,
  sheetName: string,
  objectName: string,
  schema: S,
  options: UseTheatreObjectOptions<S> = {},
): UseTheatreObjectResult<S> {
  const handleRef = useRef<TheatreSheetObject<S> | null>(null);
  const sheetRef = useRef<TheatreSheet | null>(null);

  if (handleRef.current === null) {
    const sheet = project.sheet(sheetName, options.sequence);
    sheetRef.current = sheet;
    handleRef.current = sheet.object(objectName, schema, {
      props: options.props,
      target: options.target,
    });
  }

  const sheet = sheetRef.current as TheatreSheet;
  const handle = handleRef.current;

  useEffect(() => {
    if (options.target !== undefined && options.target !== handle.getTarget()) {
      handle.bindTarget(options.target);
    }
    // Somente quando a identidade do alvo muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.target]);

  const revision = useSyncExternalStore(
    (onStoreChange) => sheet.subscribe(onStoreChange),
    () => sheet.revision,
  );

  return { sheet, object: handle, props: handle.props, revision };
}

/** Assinatura simples da revisão de uma sheet (para re-render controlado). */
export function useTheatreRevision(sheet: TheatreSheet): number {
  return useSyncExternalStore(
    (onStoreChange) => sheet.subscribe(onStoreChange),
    () => sheet.revision,
  );
}

export function useTheatreAnimate(sheet: TheatreSheet): void {
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    const loop = (now: number) => {
      if (lastRef.current !== null) {
        sheet.advance((now - lastRef.current) / 1000);
      }
      lastRef.current = now;
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastRef.current = null;
    };
  }, [sheet]);
}
