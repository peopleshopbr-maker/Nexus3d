import type { PieMenuKind } from '../../components/PieMenuOverlay';
import type { InteractionMode } from '../../store/projectStore';
import type { ModifierType, SpaceTab } from '../../store/types';

export type EditElementMode = 'vertex' | 'edge' | 'face';

export interface BlenderShortcutEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isTextInput: boolean;
  preventDefault: () => void;
}

export interface BlenderShortcutContext {
  activeSpace: SpaceTab;
  interactionMode: InteractionMode;
  selectedId: string | null;
  selectedIds: string[];
  selectedBoneId: string | null;
  timelineFrame: number;
  startFrame: number;
  endFrame: number;
  isPlayingTimeline: boolean;

  toggleCmdPalette: () => void;
  openPrefs: () => void;
  openRenameModal: () => void;
  renderImage: () => void;
  showLastRender: () => void;
  openCameraRenderSpace: () => void;
  openPie: (kind: PieMenuKind) => void;
  closePie: () => void;
  isPieOpen: boolean;

  saveProject: () => void;
  openProjectDialog: () => void;
  requestNewProject: () => void;
  undo: () => void;
  redo: () => void;

  toggleOutliner: () => void;
  toggleToolbar: () => void;
  setInteractionMode: (mode: InteractionMode) => void;
  setEditElementMode: (mode: EditElementMode) => void;

  selectAllObjects: () => void;
  deselectAll: () => void;
  invertSelection: () => void;
  selectSimilarObjects: () => void;
  startSelectMode: (mode: 'box' | 'circle' | null) => void;

  startModalTransform: (tool: 'translate' | 'rotate' | 'scale') => void;
  openAddMenu: () => void;
  duplicateSelected: () => void;
  duplicateLinked: () => void;
  deleteSelected: () => void;
  joinSelectedMeshes: () => void;
  applyObjectTransform: (id: string) => void;
  resetTransform?: (kind: 'all' | 'pos' | 'rot' | 'scale') => void;
  mirrorSelectedAxis: (axis: 'x' | 'y' | 'z') => void;
  setParent: () => void;
  clearParent: () => void;
  cycleCollection: () => void;
  hideSelected: () => void;
  unhideAllObjects: () => void;
  hideUnselected: () => void;
  addModifier: (id: string, mod: ModifierType) => void;
  toggleProportionalEdit: () => void;
  cycleProportionalFalloff: () => void;

  resetCursorAndFrameAll: () => void;
  focusSelected: () => void;
  focusAll: () => void;
  setCameraPreset: (preset: 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom' | 'iso') => void;
  activateCameraView: () => void;
  invertView: () => void;
  toggleOrtho: () => void;
  stepOrbit: (dThetaDeg: number, dPhiDeg: number) => void;
  stepZoom: (factor: number) => void;
  toggleIsolateSelected: () => void;
  toggleWalkMode: () => void;

  toggleWireframeShading: () => void;
  toggleXrayMode: () => void;

  toggleTimelinePlay: () => void;
  setAnimationFrame: (frame: number, persist?: boolean) => void;
  insertKeyframe: () => void;
  deleteKeyframeAtFrame: () => void;
}

/**
 * Pure Blender shortcut router returning the handled command identifier (or null if ignored).
 */
export function handleBlenderKeyDown(e: BlenderShortcutEvent, ctx: BlenderShortcutContext): string | null {
  const ctrl = e.ctrlKey || e.metaKey;
  const shift = e.shiftKey;
  const alt = e.altKey;
  const low = e.key.toLowerCase();
  const code = e.code;

  // Global shortcuts active even when input is focused
  if (ctrl && low === 'k') {
    e.preventDefault();
    ctx.toggleCmdPalette();
    return 'command_palette';
  }
  if (ctrl && (e.key === ',' || code === 'Comma')) {
    e.preventDefault();
    ctx.openPrefs();
    return 'preferences';
  }
  if (e.key === 'Escape' && ctx.isPieOpen) {
    e.preventDefault();
    ctx.closePie();
    return 'close_pie';
  }

  if (e.isTextInput) return null;

  // File operations
  if (ctrl && low === 'z') {
    e.preventDefault();
    if (shift) {
      ctx.redo();
      return 'redo';
    }
    ctx.undo();
    return 'undo';
  }
  if (ctrl && low === 's') {
    e.preventDefault();
    ctx.saveProject();
    return shift ? 'save_as' : 'save';
  }
  if (ctrl && low === 'o') {
    e.preventDefault();
    ctx.openProjectDialog();
    return 'open';
  }
  if (ctrl && low === 'n') {
    e.preventDefault();
    ctx.requestNewProject();
    return 'new_project';
  }

  // Function keys
  if (code === 'F2' || e.key === 'F2') {
    e.preventDefault();
    ctx.openRenameModal();
    return 'rename';
  }
  if (code === 'F3' || e.key === 'F3') {
    e.preventDefault();
    ctx.toggleCmdPalette();
    return 'search_operators';
  }
  if (code === 'F4' || e.key === 'F4') {
    e.preventDefault();
    ctx.openPie('file');
    return 'pie_file';
  }
  if (code === 'F11' || e.key === 'F11') {
    e.preventDefault();
    ctx.showLastRender();
    return 'show_last_render';
  }
  if (code === 'F12' || e.key === 'F12') {
    e.preventDefault();
    if (ctrl) {
      ctx.openCameraRenderSpace();
      return 'render_animation';
    }
    ctx.renderImage();
    return 'render_image';
  }

  // Modes & Tab
  if (code === 'Tab' || e.key === 'Tab') {
    e.preventDefault();
    if (ctrl) {
      ctx.openPie('modes');
      return 'pie_modes';
    }
    if (ctx.selectedId) {
      ctx.setInteractionMode(ctx.interactionMode === 'OBJECT' ? 'EDIT' : 'OBJECT');
    }
    return 'toggle_edit_mode';
  }

  // Numpad & Navigation
  if (code === 'Numpad0') {
    e.preventDefault();
    ctx.activateCameraView();
    return 'view_camera';
  }
  if (code === 'Numpad1') {
    e.preventDefault();
    ctx.setCameraPreset(ctrl ? 'back' : 'front');
    return ctrl ? 'view_back' : 'view_front';
  }
  if (code === 'Numpad3') {
    e.preventDefault();
    ctx.setCameraPreset(ctrl ? 'left' : 'right');
    return ctrl ? 'view_left' : 'view_right';
  }
  if (code === 'Numpad7') {
    e.preventDefault();
    ctx.setCameraPreset(ctrl ? 'bottom' : 'top');
    return ctrl ? 'view_bottom' : 'view_top';
  }
  if (code === 'Numpad9') {
    e.preventDefault();
    ctx.invertView();
    return 'view_invert';
  }
  if (code === 'Numpad5') {
    e.preventDefault();
    ctx.toggleOrtho();
    return 'toggle_ortho';
  }
  if (code === 'Numpad4') {
    e.preventDefault();
    ctx.stepOrbit(-15, 0);
    return 'orbit_left';
  }
  if (code === 'Numpad6') {
    e.preventDefault();
    ctx.stepOrbit(15, 0);
    return 'orbit_right';
  }
  if (code === 'Numpad8') {
    e.preventDefault();
    ctx.stepOrbit(0, -15);
    return 'orbit_up';
  }
  if (code === 'Numpad2') {
    e.preventDefault();
    ctx.stepOrbit(0, 15);
    return 'orbit_down';
  }
  if (code === 'NumpadDecimal') {
    e.preventDefault();
    ctx.focusSelected();
    return 'frame_selected';
  }
  if (code === 'Home' || e.key === 'Home') {
    e.preventDefault();
    ctx.focusAll();
    return 'frame_all';
  }
  if (code === 'NumpadAdd' || (e.key === '+' && !ctrl)) {
    e.preventDefault();
    if (ctrl) {
      ctx.selectSimilarObjects();
      return 'select_more';
    }
    ctx.stepZoom(0.84);
    return 'zoom_in';
  }
  if (code === 'NumpadSubtract' || (e.key === '-' && !ctrl)) {
    e.preventDefault();
    if (ctrl) {
      ctx.deselectAll();
      return 'select_less';
    }
    ctx.stepZoom(1.18);
    return 'zoom_out';
  }

  // Backquote (crase) -> Views Pie or Walk/Fly Mode
  if (code === 'Backquote' || e.key === '`' || e.key === '~') {
    e.preventDefault();
    if (shift) {
      ctx.toggleWalkMode();
      return 'walk_mode';
    }
    ctx.openPie('views');
    return 'pie_views';
  }

  // Local View (/)
  if (code === 'Slash' || code === 'NumpadDivide' || e.key === '/') {
    e.preventDefault();
    ctx.toggleIsolateSelected();
    return 'local_view';
  }

  // Timeline / Animation Arrows & Space
  if (e.key === ' ') {
    e.preventDefault();
    ctx.toggleTimelinePlay();
    return 'play_pause';
  }
  if (code === 'ArrowLeft' || e.key === 'ArrowLeft') {
    e.preventDefault();
    const target = shift ? ctx.startFrame : ctx.timelineFrame - 1;
    ctx.setAnimationFrame(target);
    return shift ? 'frame_start' : 'frame_prev';
  }
  if (code === 'ArrowRight' || e.key === 'ArrowRight') {
    e.preventDefault();
    const target = shift ? ctx.endFrame : ctx.timelineFrame + 1;
    ctx.setAnimationFrame(target);
    return shift ? 'frame_end' : 'frame_next';
  }
  if (code === 'ArrowUp' || e.key === 'ArrowUp') {
    e.preventDefault();
    ctx.setAnimationFrame(ctx.timelineFrame + 10);
    return 'frame_plus_10';
  }
  if (code === 'ArrowDown' || e.key === 'ArrowDown') {
    e.preventDefault();
    ctx.setAnimationFrame(ctx.timelineFrame - 10);
    return 'frame_minus_10';
  }

  // Ctrl modifiers (Object Management & Modeling)
  if (ctrl) {
    if (low === 'i') {
      e.preventDefault();
      ctx.invertSelection();
      return 'invert_selection';
    }
    if (low === 'a') {
      e.preventDefault();
      if (ctx.selectedId) ctx.applyObjectTransform(ctx.selectedId);
      return 'apply_transform';
    }
    if (low === 'p') {
      e.preventDefault();
      ctx.setParent();
      return 'set_parent';
    }
    if (low === 'j') {
      e.preventDefault();
      ctx.joinSelectedMeshes();
      return 'join_meshes';
    }
    if (low === 'm') {
      e.preventDefault();
      ctx.mirrorSelectedAxis('x');
      return 'mirror_x';
    }
    if (low === 'b') {
      e.preventDefault();
      if (ctx.selectedId) ctx.addModifier(ctx.selectedId, 'bevel');
      return 'bevel';
    }
    if (low === 'r') {
      e.preventDefault();
      if (ctx.selectedId) ctx.addModifier(ctx.selectedId, 'subdivision');
      return 'subdivide';
    }
    if (low === 'l') {
      e.preventDefault();
      ctx.selectSimilarObjects();
      return 'select_all_linked';
    }
    return null;
  }

  // Alt modifiers
  if (alt) {
    if (low === 'a') {
      e.preventDefault();
      ctx.deselectAll();
      return 'deselect_all';
    }
    if (low === 'p') {
      e.preventDefault();
      ctx.clearParent();
      return 'clear_parent';
    }
    if (low === 'd') {
      e.preventDefault();
      ctx.duplicateLinked();
      return 'duplicate_linked';
    }
    if (low === 'h') {
      e.preventDefault();
      ctx.unhideAllObjects();
      return 'unhide_all';
    }
    if (low === 'g') {
      e.preventDefault();
      ctx.resetTransform?.('pos');
      return 'reset_location';
    }
    if (low === 'r') {
      e.preventDefault();
      ctx.resetTransform?.('rot');
      return 'reset_rotation';
    }
    if (low === 's') {
      e.preventDefault();
      ctx.resetTransform?.('scale');
      return 'reset_scale';
    }
    if (low === 'z') {
      e.preventDefault();
      ctx.toggleXrayMode();
      return 'toggle_xray';
    }
    if (low === 'i') {
      e.preventDefault();
      ctx.deleteKeyframeAtFrame();
      return 'delete_keyframe';
    }
    return null;
  }

  // Shift modifiers
  if (shift) {
    if (low === 'a') {
      e.preventDefault();
      ctx.openAddMenu();
      return 'add_menu';
    }
    if (low === 'd') {
      e.preventDefault();
      ctx.duplicateSelected();
      return 'duplicate';
    }
    if (low === 'c') {
      e.preventDefault();
      ctx.resetCursorAndFrameAll();
      return 'reset_cursor';
    }
    if (low === 's') {
      e.preventDefault();
      ctx.openPie('snap');
      return 'pie_snap';
    }
    if (low === 'h') {
      e.preventDefault();
      ctx.hideUnselected();
      return 'hide_unselected';
    }
    if (low === 'g') {
      e.preventDefault();
      ctx.selectSimilarObjects();
      return 'select_similar';
    }
    if (low === 'z') {
      e.preventDefault();
      ctx.toggleWireframeShading();
      return 'toggle_wireframe';
    }
    if (low === 'o') {
      e.preventDefault();
      ctx.cycleProportionalFalloff();
      return 'cycle_proportional_falloff';
    }
    if (low === 'r') {
      e.preventDefault();
      ctx.duplicateSelected();
      return 'repeat_last';
    }
  }

  // Single key actions (no Ctrl / Alt / Shift)
  if (code === 'Period' || e.key === '.') {
    e.preventDefault();
    ctx.openPie('pivot');
    return 'pie_pivot';
  }

  switch (low) {
    case 'a':
      ctx.selectAllObjects();
      return 'select_all';
    case 'b':
      ctx.startSelectMode('box');
      return 'box_select';
    case 'c':
      ctx.startSelectMode('circle');
      return 'circle_select';
    case 'l':
      ctx.selectSimilarObjects();
      return 'select_linked';
    case 'g':
      ctx.startModalTransform('translate');
      return 'grab';
    case 'r':
      ctx.startModalTransform('rotate');
      return 'rotate';
    case 's':
      ctx.startModalTransform('scale');
      return 'scale';
    case 'x':
    case 'delete':
      ctx.deleteSelected();
      return 'delete';
    case 'f':
      ctx.focusSelected();
      return 'focus_selected';
    case 'h':
      ctx.hideSelected();
      return 'hide_selected';
    case 'm':
      ctx.cycleCollection();
      return 'move_collection';
    case 'n':
      ctx.toggleOutliner();
      return 'toggle_sidebar';
    case 't':
      ctx.toggleToolbar();
      return 'toggle_toolbar';
    case 'o':
      ctx.toggleProportionalEdit();
      return 'toggle_proportional';
    case 'q':
      e.preventDefault();
      ctx.openPie('quick');
      return 'pie_quick';
    case 'z':
      e.preventDefault();
      ctx.openPie('shading');
      return 'pie_shading';
    case 'i':
      if (ctx.selectedId) {
        e.preventDefault();
        ctx.insertKeyframe();
        return 'insert_keyframe';
      }
      return null;
    case '1':
      if (ctx.interactionMode === 'EDIT') {
        ctx.setEditElementMode('vertex');
        return 'edit_vertex';
      }
      ctx.setCameraPreset('front');
      return 'view_front_digit';
    case '2':
      if (ctx.interactionMode === 'EDIT') {
        ctx.setEditElementMode('edge');
        return 'edit_edge';
      }
      return null;
    case '3':
      if (ctx.interactionMode === 'EDIT') {
        ctx.setEditElementMode('face');
        return 'edit_face';
      }
      ctx.setCameraPreset('right');
      return 'view_right_digit';
    case '7':
      ctx.setCameraPreset('top');
      return 'view_top_digit';
    default:
      return null;
  }
}
