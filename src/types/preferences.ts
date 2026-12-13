/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type LineWidthMode = 'THIN' | 'AUTO' | 'THICK';
export type HeaderAlignMode = 'TOP' | 'BOTTOM';
export type RenderDisplayType = 'SCREEN' | 'AREA' | 'WINDOW' | 'NONE';
export type FileBrowserDisplayType = 'SCREEN' | 'WINDOW';
export type TextHintingMode = 'AUTO' | 'NONE' | 'SLIGHT' | 'FULL';
export type InterfaceLanguage = 'AUTO' | 'pt_BR' | 'en_US';
export type StudioTheme = 'dark' | 'navy' | 'midnight' | 'ocean' | 'forest' | 'purple' | 'studio-light';

export interface BlenderInterfacePreferences {
  // Exibição (Display)
  uiScale: number; // 0.75 - 1.50
  uiLineWidth: LineWidthMode;
  showSplash: boolean;
  showTooltips: boolean;
  showTooltipsPython: boolean;
  showDeveloperUi: boolean;

  // Editores (Editors)
  useRegionOverlap: boolean;
  headerAlign: HeaderAlignMode;
  renderDisplayType: RenderDisplayType;
  fileBrowserDisplayType: FileBrowserDisplayType;

  // Barra de Status (Status Bar)
  showStatusbarStats: boolean;
  showStatusbarMemory: boolean;
  showStatusbarVram: boolean;
  showStatusbarVersion: boolean;

  // Renderização de Texto (Text Rendering)
  useTextAntialiasing: boolean;
  useTextSubpixel: boolean;
  textHinting: TextHintingMode;

  // Tradução (Translation)
  useTranslation: boolean;
  language: InterfaceLanguage;
  useTranslateInterface: boolean;
  useTranslateTooltips: boolean;
  useTranslateNewDataname: boolean;

  // Menus & Menus em Pizza (Pie Menus)
  useMenuOpenOnHover: boolean;
  menuOpenDelayTop: number; // ms
  menuOpenDelaySub: number; // ms
  pieAnimationTimeout: number; // 0.0 - 1.0 s
  pieTapTimeout: number; // 0.0 - 1.0 s
  pieInitialTimeout: number; // 0.0 - 1.0 s
  pieMenuRadius: number; // px (50 - 200)
  pieMenuThreshold: number; // px (5 - 50)
  pieMenuConfirm: number; // px (0 - 200)

  /** Tema da interface Nexus (independente das preferências exportadas ao Blender). */
  theme?: StudioTheme;
}

export const DEFAULT_BLENDER_INTERFACE_PREFS: BlenderInterfacePreferences = {
  uiScale: 1.0,
  uiLineWidth: 'AUTO',
  showSplash: true,
  showTooltips: true,
  showTooltipsPython: false,
  showDeveloperUi: false,

  useRegionOverlap: true,
  headerAlign: 'TOP',
  renderDisplayType: 'WINDOW',
  fileBrowserDisplayType: 'WINDOW',

  showStatusbarStats: true,
  showStatusbarMemory: true,
  showStatusbarVram: true,
  showStatusbarVersion: true,

  useTextAntialiasing: true,
  useTextSubpixel: false,
  textHinting: 'AUTO',

  useTranslation: true,
  language: 'pt_BR',
  useTranslateInterface: true,
  useTranslateTooltips: true,
  useTranslateNewDataname: false,

  useMenuOpenOnHover: true,
  menuOpenDelayTop: 150,
  menuOpenDelaySub: 250,
  pieAnimationTimeout: 0.06,
  pieTapTimeout: 0.2,
  pieInitialTimeout: 0.15,
  pieMenuRadius: 100,
  pieMenuThreshold: 12,
  pieMenuConfirm: 0,
};

export const PREFS_STORAGE_KEY = 'nexus3d_blender_53_interface_prefs';

export function loadInterfacePrefs(): BlenderInterfacePreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_BLENDER_INTERFACE_PREFS;
    return { ...DEFAULT_BLENDER_INTERFACE_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BLENDER_INTERFACE_PREFS;
  }
}

export function saveInterfacePrefs(prefs: BlenderInterfacePreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
