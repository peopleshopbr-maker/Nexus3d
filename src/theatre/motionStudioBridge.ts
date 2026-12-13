import type { ProjectState, TheatreProject, TheatreSheet } from './core/AnimationEngine';
import { types } from './core/AnimationEngine';
import type { SceneObject } from '../store/types';

let activeProject: TheatreProject | null = null;
let activeSheet: TheatreSheet | null = null;

export function registerActiveMotionStudio(project: TheatreProject, sheet: TheatreSheet): void {
  activeProject = project;
  activeSheet = sheet;
}

export function getActiveMotionStudioSheet(): TheatreSheet | null {
  return activeSheet;
}

export function getActiveMotionStudioState(): ProjectState | null {
  if (!activeProject) return null;
  try {
    return activeProject.serialize();
  } catch {
    return null;
  }
}

const SYNCED_OBJECT_SCHEMA = {
  position: types.compound({
    x: types.number({ min: -50, max: 50, precision: 2 }),
    y: types.number({ min: -50, max: 50, precision: 2 }),
    z: types.number({ min: -50, max: 50, precision: 2 }),
  }),
  rotation: types.compound({
    x: types.number({ min: -Math.PI * 2, max: Math.PI * 2, precision: 3 }),
    y: types.number({ min: -Math.PI * 2, max: Math.PI * 2, precision: 3 }),
    z: types.number({ min: -Math.PI * 2, max: Math.PI * 2, precision: 3 }),
  }),
  scale: types.compound({
    x: types.number({ min: 0.01, max: 20, precision: 2 }),
    y: types.number({ min: 0.01, max: 20, precision: 2 }),
    z: types.number({ min: 0.01, max: 20, precision: 2 }),
  }),
};

/**
 * Sincroniza objetos criados na cena principal (Cena, MoGraph, Rigging)
 * para dentro da lista "Objetos da sequência" do Motion Studio.
 */
export function syncSceneObjectsToMotionSheet(
  sheet: TheatreSheet,
  sceneObjects: Record<string, SceneObject>,
): void {
  const defaultDemoNames = new Set(['Mixar_Core_Cube', 'Cyber_Sphere', 'Mixie_Ico', 'Key_Light', 'Main_Camera']);

  Object.values(sceneObjects).forEach(obj => {
    if (!obj || !obj.name) return;
    // Evita duplicar os itens estáticos iniciais da cena padrão se o usuário ainda não criou objetos novos
    const hasMograph = Boolean((obj as unknown as Record<string, unknown>).mographCloner || (obj as unknown as Record<string, unknown>).mographEffector);
    if (defaultDemoNames.has(obj.name) && !obj.rig && !hasMograph) return;

    const label = obj.rig
      ? `${obj.name} [Rig]`
      : hasMograph
        ? `${obj.name} [MoGraph]`
        : obj.name;

    if (!sheet.getObject(label)) {
      sheet.object(label, SYNCED_OBJECT_SCHEMA, {
        props: {
          position: { x: obj.transform.pos[0], y: obj.transform.pos[1], z: obj.transform.pos[2] },
          rotation: { x: obj.transform.rot[0], y: obj.transform.rot[1], z: obj.transform.rot[2] },
          scale: { x: obj.transform.scale[0], y: obj.transform.scale[1], z: obj.transform.scale[2] },
        },
      });
    }
  });
}