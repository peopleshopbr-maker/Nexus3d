/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BlenderInterfacePreferences } from '../types/preferences';

export interface TranslationCatalog {
  spaces: {
    cena: string;
    pintura: string;
    uv: string;
    moodboard: string;
    rigging: string;
    camera: string;
    assets: string;
    textures: string;
    codebase: string;
  };
  topbar: {
    preferences: string;
    splash: string;
    pieMenu: string;
    mixieAgent: string;
  };
  outliner: {
    title: string;
    objectsCount: string;
    addCube: string;
    addSphere: string;
    delete: string;
  };
  inspector: {
    objectProperties: string;
    sceneProperties: string;
    name: string;
    transformPosition: string;
    materialPbr: string;
    baseColor: string;
    roughness: string;
    metalness: string;
    emptySelection: string;
  };
  tooltips: {
    translate: string;
    rotate: string;
    scale: string;
    addCube: string;
    addSphere: string;
    deleteObject: string;
    preferences: string;
    pieMenu: string;
  };
  newData: {
    cube: string;
    sphere: string;
    cylinder: string;
  };
  prefsModal: {
    title: string;
    subtitle: string;
    interfaceTab: string;
    display: string;
    resolutionScale: string;
    lineWidth: string;
    thin: string;
    auto: string;
    thick: string;
    splashScreen: string;
    tooltips: string;
    pythonTooltips: string;
    developerExtras: string;
    editors: string;
    regionOverlap: string;
    headerPosition: string;
    top: string;
    bottom: string;
    temporaryWindows: string;
    renderIn: string;
    fileBrowser: string;
    statusBar: string;
    sceneStats: string;
    memory: string;
    vram: string;
    version: string;
    textRendering: string;
    antiAliasing: string;
    subpixel: string;
    hinting: string;
    translation: string;
    enableTranslation: string;
    language: string;
    affect: string;
    affectInterface: string;
    affectTooltips: string;
    affectNewData: string;
    menus: string;
    openOnMouseOver: string;
    topLevelDelay: string;
    submenuDelay: string;
    pieMenus: string;
    animationTimeout: string;
    tapTimeout: string;
    initialTimeout: string;
    radius: string;
    threshold: string;
    confirmThreshold: string;
    savePrefs: string;
    resetDefaults: string;
    copyBpy: string;
    copied: string;
    savedNotice: string;
  };
}

export const CATALOG_PT_BR: TranslationCatalog = {
  spaces: {
    cena: 'Cena',
    pintura: 'Pintura',
    uv: 'UV',
    moodboard: 'Moodboard',
    rigging: 'Rigging',
    camera: 'Câmera & Animação',
    assets: 'Assets',
    textures: 'Conjuntos de Textura',
    codebase: 'Código & Build',
  },
  topbar: {
    preferences: 'Preferências',
    splash: 'Tela Inicial',
    pieMenu: 'Menu Pizza (Q)',
    mixieAgent: 'Agente Nexus',
  },
  outliner: {
    title: 'ESTRUTURA DA CENA',
    objectsCount: 'objetos',
    addCube: '+ Cubo',
    addSphere: '+ Esfera',
    delete: 'Excluir',
  },
  inspector: {
    objectProperties: 'PROPRIEDADES DO OBJETO',
    sceneProperties: 'PROPRIEDADES DA CENA',
    name: 'Nome',
    transformPosition: 'Posição (Transformação)',
    materialPbr: 'Material Principled BSDF',
    baseColor: 'Cor Base',
    roughness: 'Rugosidade',
    metalness: 'Metálico',
    emptySelection: 'Selecione um objeto na viewport ou no outliner para inspecionar.',
  },
  tooltips: {
    translate: 'Mover objeto selecionado (Atalho: G)',
    rotate: 'Rotacionar objeto selecionado (Atalho: R)',
    scale: 'Escalonar objeto selecionado (Atalho: S)',
    addCube: 'Adicionar primitiva Cubo na origem',
    addSphere: 'Adicionar primitiva Esfera na origem',
    deleteObject: 'Remover objeto selecionado da cena (X / Del)',
    preferences: 'Abrir Preferências de Interface do Blender 5.3 (Ctrl+,)',
    pieMenu: 'Abrir Menu em Pizza contextual (Atalho: Q)',
  },
  newData: {
    cube: 'Cubo',
    sphere: 'Esfera',
    cylinder: 'Cilindro',
  },
  prefsModal: {
    title: 'Preferências do Blender 5.3',
    subtitle: 'Editar ‣ Preferências ‣ Interface',
    interfaceTab: 'Interface',
    display: 'Exibição',
    resolutionScale: 'Escala de Resolução',
    lineWidth: 'Largura da Linha',
    thin: 'Fina',
    auto: 'Padrão',
    thick: 'Grossa',
    splashScreen: 'Tela Inicial (Splash Screen)',
    tooltips: 'Dicas (Tooltips)',
    pythonTooltips: 'Dicas de Python',
    developerExtras: 'Extras de Desenvolvedor',
    editors: 'Editores',
    regionOverlap: 'Sobreposição de Região',
    headerPosition: 'Posição do Cabeçalho',
    top: 'Superior',
    bottom: 'Inferior',
    temporaryWindows: 'Janelas Temporárias',
    renderIn: 'Renderizar em',
    fileBrowser: 'Navegador de Arquivos',
    statusBar: 'Barra de Status',
    sceneStats: 'Estatísticas da Cena',
    memory: 'Memória',
    vram: 'Memória de Vídeo (VRAM)',
    version: 'Versão',
    textRendering: 'Renderização de Texto',
    antiAliasing: 'Suavização (Anti-Aliasing)',
    subpixel: 'Subpixel Anti-Aliasing',
    hinting: 'Hinting',
    translation: 'Tradução',
    enableTranslation: 'Ativar Tradução',
    language: 'Idioma',
    affect: 'Afetar',
    affectInterface: 'Interface',
    affectTooltips: 'Dicas',
    affectNewData: 'Novos Dados',
    menus: 'Menus',
    openOnMouseOver: 'Abrir ao Passar o Mouse',
    topLevelDelay: 'Atraso de Nível Superior (ms)',
    submenuDelay: 'Atraso de Submenu (ms)',
    pieMenus: 'Menus em Pizza (Pie Menus)',
    animationTimeout: 'Tempo de Animação (s)',
    tapTimeout: 'Tempo de Toque (s)',
    initialTimeout: 'Tempo Limite Inicial (s)',
    radius: 'Raio (px)',
    threshold: 'Limiar (px)',
    confirmThreshold: 'Limiar de Confirmação (px)',
    savePrefs: 'Salvar Preferências',
    resetDefaults: 'Restaurar Padrões',
    copyBpy: 'Copiar Script bpy 5.3',
    copied: 'Script bpy copiado!',
    savedNotice: 'Preferências salvas localmente.',
  },
};

export const CATALOG_EN_US: TranslationCatalog = {
  spaces: {
    cena: 'Scene',
    pintura: 'Texture Paint',
    uv: 'UV Editor',
    moodboard: 'Moodboard',
    rigging: 'Rigging',
    camera: 'Camera & Animation',
    assets: 'Assets',
    textures: 'Texture Sets',
    codebase: 'Code & Build',
  },
  topbar: {
    preferences: 'Preferences',
    splash: 'Splash Screen',
    pieMenu: 'Pie Menu (Q)',
    mixieAgent: 'Nexus Agent',
  },
  outliner: {
    title: 'SCENE OUTLINER',
    objectsCount: 'objects',
    addCube: '+ Cube',
    addSphere: '+ Sphere',
    delete: 'Delete',
  },
  inspector: {
    objectProperties: 'OBJECT PROPERTIES',
    sceneProperties: 'SCENE PROPERTIES',
    name: 'Name',
    transformPosition: 'Transform Position',
    materialPbr: 'Principled BSDF Material',
    baseColor: 'Base Color',
    roughness: 'Roughness',
    metalness: 'Metalness',
    emptySelection: 'Select an object in the viewport or outliner to inspect properties.',
  },
  tooltips: {
    translate: 'Move selected object (Shortcut: G)',
    rotate: 'Rotate selected object (Shortcut: R)',
    scale: 'Scale selected object (Shortcut: S)',
    addCube: 'Add Cube primitive at origin',
    addSphere: 'Add Sphere primitive at origin',
    deleteObject: 'Delete selected object from scene (X / Del)',
    preferences: 'Open Blender 5.3 Interface Preferences (Ctrl+,)',
    pieMenu: 'Open contextual Pie Menu (Shortcut: Q)',
  },
  newData: {
    cube: 'Cube',
    sphere: 'Sphere',
    cylinder: 'Cylinder',
  },
  prefsModal: {
    title: 'Blender 5.3 Preferences',
    subtitle: 'Edit ‣ Preferences ‣ Interface',
    interfaceTab: 'Interface',
    display: 'Display',
    resolutionScale: 'Resolution Scale',
    lineWidth: 'Line Width',
    thin: 'Thin',
    auto: 'Default',
    thick: 'Thick',
    splashScreen: 'Splash Screen',
    tooltips: 'Tooltips',
    pythonTooltips: 'Python Tooltips',
    developerExtras: 'Developer Extras',
    editors: 'Editors',
    regionOverlap: 'Region Overlap',
    headerPosition: 'Header Position',
    top: 'Top',
    bottom: 'Bottom',
    temporaryWindows: 'Temporary Windows',
    renderIn: 'Render In',
    fileBrowser: 'File Browser',
    statusBar: 'Status Bar',
    sceneStats: 'Scene Statistics',
    memory: 'Memory',
    vram: 'Video Memory (VRAM)',
    version: 'Version',
    textRendering: 'Text Rendering',
    antiAliasing: 'Anti-Aliasing',
    subpixel: 'Subpixel Anti-Aliasing',
    hinting: 'Hinting',
    translation: 'Translation',
    enableTranslation: 'Enable Translation',
    language: 'Language',
    affect: 'Affect',
    affectInterface: 'Interface',
    affectTooltips: 'Tooltips',
    affectNewData: 'New Data',
    menus: 'Menus',
    openOnMouseOver: 'Open on Mouse Over',
    topLevelDelay: 'Top Level Delay (ms)',
    submenuDelay: 'Submenu Delay (ms)',
    pieMenus: 'Pie Menus',
    animationTimeout: 'Animation Timeout (s)',
    tapTimeout: 'Tap Timeout (s)',
    initialTimeout: 'Initial Timeout (s)',
    radius: 'Radius (px)',
    threshold: 'Threshold (px)',
    confirmThreshold: 'Confirm Threshold (px)',
    savePrefs: 'Save Preferences',
    resetDefaults: 'Load Factory Defaults',
    copyBpy: 'Copy bpy 5.3 Script',
    copied: 'bpy script copied!',
    savedNotice: 'Preferences saved locally.',
  },
};

export function resolveCatalog(prefs: BlenderInterfacePreferences): {
  ui: TranslationCatalog;
  tooltips: TranslationCatalog;
  newData: TranslationCatalog;
} {
  const isPt = prefs.useTranslation && (prefs.language === 'pt_BR' || prefs.language === 'AUTO');
  const target = isPt ? CATALOG_PT_BR : CATALOG_EN_US;

  return {
    ui: prefs.useTranslateInterface ? target : CATALOG_EN_US,
    tooltips: prefs.useTranslateTooltips ? target : CATALOG_EN_US,
    newData: prefs.useTranslateNewDataname ? target : CATALOG_EN_US,
  };
}
