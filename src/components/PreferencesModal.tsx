/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Sliders, Monitor, Layout, Type, Globe, MousePointerClick,
  ChevronDown, ChevronRight, RotateCcw, Save, Copy, Check, X, Code2,
  Sparkles, KeyRound, PlugZap, CheckCircle2, AlertTriangle, ExternalLink
} from 'lucide-react';
import { useSettingsStore } from '../store/settingsStore';
import { GEMINI_MODELS, normalizeGeminiModelId } from '../config/geminiModels';
import type {
  BlenderInterfacePreferences,
  LineWidthMode,
  HeaderAlignMode,
  RenderDisplayType,
  FileBrowserDisplayType,
  TextHintingMode,
  InterfaceLanguage,
} from '../types/preferences';
import { DEFAULT_BLENDER_INTERFACE_PREFS } from '../types/preferences';
import type { TranslationCatalog } from '../i18n/translations';

interface PreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: BlenderInterfacePreferences;
  onChange: (next: BlenderInterfacePreferences) => void;
  onSave: () => void;
  t: TranslationCatalog['prefsModal'];
}

function generateBpyScript(prefs: BlenderInterfacePreferences): string {
  return `import bpy

view = bpy.context.preferences.view
view.ui_scale = ${prefs.uiScale.toFixed(2)}
view.ui_line_width = '${prefs.uiLineWidth}'
view.show_splash = ${prefs.showSplash ? 'True' : 'False'}
view.show_tooltips = ${prefs.showTooltips ? 'True' : 'False'}
view.show_tooltips_python = ${prefs.showTooltipsPython ? 'True' : 'False'}
view.show_developer_ui = ${prefs.showDeveloperUi ? 'True' : 'False'}

view.use_region_overlap = ${prefs.useRegionOverlap ? 'True' : 'False'}
view.render_display_type = '${prefs.renderDisplayType}'
view.filebrowser_display_type = '${prefs.fileBrowserDisplayType}'

view.show_statusbar_stats = ${prefs.showStatusbarStats ? 'True' : 'False'}
view.show_statusbar_memory = ${prefs.showStatusbarMemory ? 'True' : 'False'}
view.show_statusbar_vram = ${prefs.showStatusbarVram ? 'True' : 'False'}
view.show_statusbar_version = ${prefs.showStatusbarVersion ? 'True' : 'False'}

view.use_text_antialiasing = ${prefs.useTextAntialiasing ? 'True' : 'False'}
view.text_hinting = '${prefs.textHinting}'

view.language = '${prefs.language}'
view.use_translate_interface = ${prefs.useTranslateInterface ? 'True' : 'False'}
view.use_translate_tooltips = ${prefs.useTranslateTooltips ? 'True' : 'False'}
view.use_translate_new_dataname = ${prefs.useTranslateNewDataname ? 'True' : 'False'}

view.use_mouse_over_open = ${prefs.useMenuOpenOnHover ? 'True' : 'False'}
view.pie_animation_timeout = ${Math.round(prefs.pieAnimationTimeout * 100)}
view.pie_tap_timeout = ${Math.round(prefs.pieTapTimeout * 100)}
view.pie_initial_timeout = ${Math.round(prefs.pieInitialTimeout * 100)}
view.pie_menu_radius = ${prefs.pieMenuRadius}
view.pie_menu_threshold = ${prefs.pieMenuThreshold}
view.pie_menu_confirm = ${prefs.pieMenuConfirm}

bpy.ops.wm.save_userpref()
`;
}

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  isOpen,
  onClose,
  prefs,
  onChange,
  onSave,
  t,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    display: true,
    editors: true,
    text: false,
    translation: true,
    menus: true,
  });
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'interface' | 'google-ai'>('interface');
  const llm = useSettingsStore(s => s.llm);
  const updateProviderConfig = useSettingsStore(s => s.updateProviderConfig);
  const setLlmModels = useSettingsStore(s => s.setLlmModels);
  const setActiveProvider = useSettingsStore(s => s.setActiveProvider);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const geminiCfg = llm.providers.gemini;
  const freeModels = GEMINI_MODELS.filter(m => m.tier === 'free' && (m.role === 'agent' || m.role === 'fast'));
  const paidModels = GEMINI_MODELS.filter(m => m.tier === 'paid' && (m.role === 'agent' || m.role === 'image'));

  const handleTestGoogleAi = async () => {
    setAiTesting(true);
    setAiTestMsg(null);
    setActiveProvider('gemini');
    const key = geminiCfg?.apiKey?.trim();
    if (!key) { setAiTestMsg({ ok: false, text: 'Insira sua chave API gratuita do Google AI Studio (AIzaSy...).' }); setAiTesting(false); return; }
    try {
      const model = normalizeGeminiModelId(llm.textModel, 'agent');
      const res = await fetch(`https://googleapis.com${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'OK' }] }] }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      setAiTestMsg(res.ok ? { ok: true, text: `Conectado ao Google Gemini (${model})!` } : { ok: false, text: `Erro (${res.status}): ${data?.error?.message || 'Falha'}` });
    } catch (e) { setAiTestMsg({ ok: false, text: e instanceof Error ? e.message : 'Erro de rede' }); }
    setAiTesting(false);
  };
  const [savedToast, setSavedToast] = useState(false);

  if (!isOpen) return null;

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const update = <K extends keyof BlenderInterfacePreferences>(
    key: K,
    value: BlenderInterfacePreferences[K]
  ) => {
    onChange({ ...prefs, [key]: value });
  };

  const handleCopyBpy = async () => {
    try {
      await navigator.clipboard.writeText(generateBpyScript(prefs));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSave = () => {
    onSave();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[82vh] bg-[#161617]/95 backdrop-blur-2xl border border-[#414141] rounded-xl shadow-2xl flex flex-col overflow-hidden text-xs text-[#F2F2F2]">
        {/* Header */}
        <div className="h-11 px-4 border-b border-[#414141]/60 bg-[#121212]/90 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-[#4169E1]" />
            <span className="font-semibold text-sm">{t.title}</span>
            <span className="text-[11px] text-[#8A8A8A] bg-[#0C0C0D] px-2 py-0.5 rounded border border-[#414141]/40">
              {t.subtitle}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8A8A8A] hover:text-white hover:bg-[#222224] transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Navigation Column (Blender Preferences Sidebar) */}
          <aside className="w-48 bg-[#121212]/80 border-r border-[#414141]/50 p-2 space-y-1 shrink-0">
            <button type="button" onClick={() => setActiveTab('interface')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition cursor-pointer ${activeTab === 'interface' ? 'bg-[#4169E1] text-white shadow-sm' : 'text-[#BDBDBD] hover:bg-[#1E1E22] hover:text-white'}`}><Monitor className="w-3.5 h-3.5" /><span>{t.interfaceTab}</span></button>
            <button type="button" onClick={() => setActiveTab('google-ai')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition cursor-pointer ${activeTab === 'google-ai' ? 'bg-[#4169E1] text-white shadow-sm' : 'text-[#BDBDBD] hover:bg-[#1E1E22] hover:text-white'}`}><Sparkles className="w-3.5 h-3.5" /><span>IA Google Gemini</span></button>
            <div className="pt-3 px-2 text-[11px] text-[#8A8A8A] leading-relaxed">
              Motion Studio <span className="font-mono text-[#4169E1]">Configurações Globais</span>
            </div>
            {prefs.showDeveloperUi && (
              <div className="mt-2 mx-2 p-2 rounded-lg bg-[#0C0C0D] border border-[#414141]/50 text-[10px] font-mono text-[#6B8EFF]">
                Developer Extras: ON
                <br />
                context.preferences.view
              </div>
            )}
          </aside>

          {/* Right Settings Scroll Area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#161617]/60">
{activeTab === 'google-ai' ? (
  <div className="space-y-4 max-w-2xl">
    <div className="p-4 rounded-xl bg-[#1C1C1E] border border-[#4169E1]/40 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#4EC9D3]" /><h3 className="text-sm font-semibold text-white">Integração Google Gemini AI</h3></div>
        <a href="https://google.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-[#6B8EFF] hover:underline"><span>Chave Gratuita AI Studio</span><ExternalLink className="w-3 h-3" /></a>
      </div>
      <p className="text-[11px] text-[#A1A1AA]">Configure a chave do Google para usar o Assistente Motion AI em todo o site. Modelos gratuitos ativos agora e modelos pagos do Google prontos para o futuro.</p>
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#E4E4E7]"><KeyRound className="w-3.5 h-3.5 text-[#4169E1]" /><span>Chave API Google AI Studio (AIzaSy...)</span></label>
        <input type="password" placeholder="AIzaSy..." value={geminiCfg?.apiKey ?? ''} onChange={e => { setActiveProvider('gemini'); updateProviderConfig('gemini', { apiKey: e.target.value }); }} className="w-full h-9 px-3 rounded-lg bg-[#0C0C0D] border border-[#414141]/70 text-xs font-mono text-white focus:border-[#4169E1] focus:outline-none" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-emerald-400">Modelos Google Gratuitos (Ativos)</label>
          <select value={llm.textModel} onChange={e => { setActiveProvider('gemini'); setLlmModels({ textModel: e.target.value }); updateProviderConfig('gemini', { selectedModel: e.target.value }); }} className="w-full h-9 px-2.5 rounded-lg bg-[#0C0C0D] border border-[#414141]/70 text-xs text-white focus:border-[#4169E1] focus:outline-none">
            {freeModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[#8A8A8A]">Modelos Google Pagos (Futuro)</label>
          <select value={paidModels.some(m => m.id === llm.textModel) ? llm.textModel : ''} onChange={e => { if (!e.target.value) return; setActiveProvider('gemini'); setLlmModels({ textModel: e.target.value }); updateProviderConfig('gemini', { selectedModel: e.target.value }); }} className="w-full h-9 px-2.5 rounded-lg bg-[#0C0C0D] border border-[#414141]/50 text-xs text-[#BDBDBD] focus:border-[#4169E1] focus:outline-none">
            <option value="">Selecionar modelo pago Google...</option>
            {paidModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3 pt-1">
        <button type="button" onClick={() => { void handleTestGoogleAi(); }} disabled={aiTesting} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4169E1] hover:bg-[#3557C0] disabled:opacity-50 text-white text-xs font-medium cursor-pointer transition"><PlugZap className="w-3.5 h-3.5" /><span>{aiTesting ? 'Testando...' : 'Testar Conexão Google'}</span></button>
        {aiTestMsg && <span className={`inline-flex items-center gap-1 text-[11px] ${aiTestMsg.ok ? 'text-emerald-400' : 'text-amber-400'}`}>{aiTestMsg.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}{aiTestMsg.text}</span>}
      </div>
    </div>
  </div>
) : (<>
            {/* 1. Exibição (Display) */}
            <section className="bg-[#121212]/90 border border-[#414141]/50 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('display')}
                className="w-full px-4 py-2.5 flex items-center justify-between bg-[#1c1c1e]/70 hover:bg-[#222224] transition font-semibold text-xs"
              >
                <span className="flex items-center gap-2">
                  <Monitor className="w-3.5 h-3.5 text-[#4169E1]" />
                  {t.display}
                </span>
                {openSections.display ? <ChevronDown className="w-4 h-4 text-[#8A8A8A]" /> : <ChevronRight className="w-4 h-4 text-[#8A8A8A]" />}
              </button>

              {openSections.display && (
                <div className="p-4 space-y-3">
                  {/* Resolution Scale */}
                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.resolutionScale}</label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0.75}
                        max={1.4}
                        step={0.05}
                        value={prefs.uiScale}
                        onChange={e => update('uiScale', parseFloat(e.target.value))}
                        className="flex-1 accent-[#4169E1]"
                      />
                      <span className="w-12 text-right font-mono bg-[#0C0C0D] border border-[#414141]/60 px-2 py-1 rounded">
                        {prefs.uiScale.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Line Width */}
                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.lineWidth}</label>
                    <div className="flex bg-[#0C0C0D] p-0.5 rounded-lg border border-[#414141]/60">
                      {([
                        ['THIN', t.thin],
                        ['AUTO', t.auto],
                        ['THICK', t.thick],
                      ] as [LineWidthMode, string][]).map(([val, label]) => (
                        <button
                          key={val}
                          onClick={() => update('uiLineWidth', val)}
                          className={`flex-1 py-1 rounded-md transition text-[11px] ${
                            prefs.uiLineWidth === val ? 'bg-[#4169E1] text-white font-medium' : 'text-[#BDBDBD] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Checkboxes */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div />
                    <div className="space-y-2">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.showSplash}
                          onChange={e => update('showSplash', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.splashScreen}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.showTooltips}
                          onChange={e => update('showTooltips', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.tooltips}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.showTooltipsPython}
                          onChange={e => update('showTooltipsPython', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.pythonTooltips}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.showDeveloperUi}
                          onChange={e => update('showDeveloperUi', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.developerExtras}</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Editores (Editors) */}
            <section className="bg-[#121212]/90 border border-[#414141]/50 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('editors')}
                className="w-full px-4 py-2.5 flex items-center justify-between bg-[#1c1c1e]/70 hover:bg-[#222224] transition font-semibold text-xs"
              >
                <span className="flex items-center gap-2">
                  <Layout className="w-3.5 h-3.5 text-[#4169E1]" />
                  {t.editors}
                </span>
                {openSections.editors ? <ChevronDown className="w-4 h-4 text-[#8A8A8A]" /> : <ChevronRight className="w-4 h-4 text-[#8A8A8A]" />}
              </button>

              {openSections.editors && (
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 items-center gap-4">
                    <div />
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefs.useRegionOverlap}
                        onChange={e => update('useRegionOverlap', e.target.checked)}
                        className="accent-[#4169E1] w-3.5 h-3.5"
                      />
                      <span>{t.regionOverlap}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.headerPosition}</label>
                    <div className="flex bg-[#0C0C0D] p-0.5 rounded-lg border border-[#414141]/60">
                      {([
                        ['TOP', t.top],
                        ['BOTTOM', t.bottom],
                      ] as [HeaderAlignMode, string][]).map(([val, label]) => (
                        <button
                          key={val}
                          onClick={() => update('headerAlign', val)}
                          className={`flex-1 py-1 rounded-md transition text-[11px] ${
                            prefs.headerAlign === val ? 'bg-[#4169E1] text-white font-medium' : 'text-[#BDBDBD] hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Temporary Windows */}
                  <div className="pt-2 border-t border-[#414141]/30 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider">
                      {t.temporaryWindows}
                    </div>
                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.renderIn}</label>
                      <select
                        value={prefs.renderDisplayType}
                        onChange={e => update('renderDisplayType', e.target.value as RenderDisplayType)}
                        className="bg-[#0C0C0D] border border-[#414141]/60 rounded-md px-2.5 py-1.5 text-white focus:outline-none focus:border-[#4169E1]"
                      >
                        <option value="WINDOW">New Window</option>
                        <option value="AREA">Image Editor</option>
                        <option value="SCREEN">Maximized Area</option>
                        <option value="NONE">Keep User Interface</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.fileBrowser}</label>
                      <select
                        value={prefs.fileBrowserDisplayType}
                        onChange={e => update('fileBrowserDisplayType', e.target.value as FileBrowserDisplayType)}
                        className="bg-[#0C0C0D] border border-[#414141]/60 rounded-md px-2.5 py-1.5 text-white focus:outline-none focus:border-[#4169E1]"
                      >
                        <option value="WINDOW">New Window</option>
                        <option value="SCREEN">Maximized Area</option>
                      </select>
                    </div>
                  </div>

                  {/* Status Bar */}
                  <div className="pt-2 border-t border-[#414141]/30 space-y-2">
                    <div className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider">
                      {t.statusBar}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div />
                      <div className="space-y-1.5">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prefs.showStatusbarStats}
                            onChange={e => update('showStatusbarStats', e.target.checked)}
                            className="accent-[#4169E1] w-3.5 h-3.5"
                          />
                          <span>{t.sceneStats}</span>
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prefs.showStatusbarMemory}
                            onChange={e => update('showStatusbarMemory', e.target.checked)}
                            className="accent-[#4169E1] w-3.5 h-3.5"
                          />
                          <span>{t.memory}</span>
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prefs.showStatusbarVram}
                            onChange={e => update('showStatusbarVram', e.target.checked)}
                            className="accent-[#4169E1] w-3.5 h-3.5"
                          />
                          <span>{t.vram}</span>
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={prefs.showStatusbarVersion}
                            onChange={e => update('showStatusbarVersion', e.target.checked)}
                            className="accent-[#4169E1] w-3.5 h-3.5"
                          />
                          <span>{t.version}</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 3. Renderização de Texto (Text Rendering) */}
            <section className="bg-[#121212]/90 border border-[#414141]/50 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('text')}
                className="w-full px-4 py-2.5 flex items-center justify-between bg-[#1c1c1e]/70 hover:bg-[#222224] transition font-semibold text-xs"
              >
                <span className="flex items-center gap-2">
                  <Type className="w-3.5 h-3.5 text-[#4169E1]" />
                  {t.textRendering}
                </span>
                {openSections.text ? <ChevronDown className="w-4 h-4 text-[#8A8A8A]" /> : <ChevronRight className="w-4 h-4 text-[#8A8A8A]" />}
              </button>

              {openSections.text && (
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div />
                    <div className="space-y-2">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.useTextAntialiasing}
                          onChange={e => update('useTextAntialiasing', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.antiAliasing}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prefs.useTextSubpixel}
                          onChange={e => update('useTextSubpixel', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.subpixel}</span>
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.hinting}</label>
                    <select
                      value={prefs.textHinting}
                      onChange={e => update('textHinting', e.target.value as TextHintingMode)}
                      className="bg-[#0C0C0D] border border-[#414141]/60 rounded-md px-2.5 py-1.5 text-white focus:outline-none focus:border-[#4169E1]"
                    >
                      <option value="AUTO">Auto</option>
                      <option value="NONE">None</option>
                      <option value="SLIGHT">Slight</option>
                      <option value="FULL">Full</option>
                    </select>
                  </div>
                </div>
              )}
            </section>

            {/* 4. Tradução (Translation) */}
            <section className="bg-[#121212]/90 border border-[#414141]/50 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('translation')}
                className="w-full px-4 py-2.5 flex items-center justify-between bg-[#1c1c1e]/70 hover:bg-[#222224] transition font-semibold text-xs"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-[#4169E1]" />
                  {t.translation}
                </span>
                {openSections.translation ? <ChevronDown className="w-4 h-4 text-[#8A8A8A]" /> : <ChevronRight className="w-4 h-4 text-[#8A8A8A]" />}
              </button>

              {openSections.translation && (
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 items-center gap-4">
                    <div />
                    <label className="flex items-center gap-2.5 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={prefs.useTranslation}
                        onChange={e => update('useTranslation', e.target.checked)}
                        className="accent-[#4169E1] w-3.5 h-3.5"
                      />
                      <span>{t.enableTranslation}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.language}</label>
                    <select
                      disabled={!prefs.useTranslation}
                      value={prefs.language}
                      onChange={e => update('language', e.target.value as InterfaceLanguage)}
                      className="bg-[#0C0C0D] border border-[#414141]/60 rounded-md px-2.5 py-1.5 text-white focus:outline-none focus:border-[#4169E1] disabled:opacity-40"
                    >
                      <option value="AUTO">Automatic (OS)</option>
                      <option value="pt_BR">Português (Brasil) - 100%</option>
                      <option value="en_US">English (United States)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <label className="text-[#BDBDBD] text-right">{t.affect}</label>
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!prefs.useTranslation}
                          checked={prefs.useTranslateInterface}
                          onChange={e => update('useTranslateInterface', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.affectInterface}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!prefs.useTranslation}
                          checked={prefs.useTranslateTooltips}
                          onChange={e => update('useTranslateTooltips', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.affectTooltips}</span>
                      </label>
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!prefs.useTranslation}
                          checked={prefs.useTranslateNewDataname}
                          onChange={e => update('useTranslateNewDataname', e.target.checked)}
                          className="accent-[#4169E1] w-3.5 h-3.5"
                        />
                        <span>{t.affectNewData}</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 5. Menus & Pie Menus */}
            <section className="bg-[#121212]/90 border border-[#414141]/50 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('menus')}
                className="w-full px-4 py-2.5 flex items-center justify-between bg-[#1c1c1e]/70 hover:bg-[#222224] transition font-semibold text-xs"
              >
                <span className="flex items-center gap-2">
                  <MousePointerClick className="w-3.5 h-3.5 text-[#4169E1]" />
                  {t.menus}
                </span>
                {openSections.menus ? <ChevronDown className="w-4 h-4 text-[#8A8A8A]" /> : <ChevronRight className="w-4 h-4 text-[#8A8A8A]" />}
              </button>

              {openSections.menus && (
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 items-center gap-4">
                    <div />
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefs.useMenuOpenOnHover}
                        onChange={e => update('useMenuOpenOnHover', e.target.checked)}
                        className="accent-[#4169E1] w-3.5 h-3.5"
                      />
                      <span>{t.openOnMouseOver}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.topLevelDelay}</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step={10}
                      value={prefs.menuOpenDelayTop}
                      onChange={e => update('menuOpenDelayTop', Number(e.target.value) || 0)}
                      className="w-28 bg-[#0C0C0D] border border-[#414141]/60 rounded px-2.5 py-1 font-mono text-right"
                    />
                  </div>

                  <div className="grid grid-cols-2 items-center gap-4">
                    <label className="text-[#BDBDBD] text-right">{t.submenuDelay}</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step={10}
                      value={prefs.menuOpenDelaySub}
                      onChange={e => update('menuOpenDelaySub', Number(e.target.value) || 0)}
                      className="w-28 bg-[#0C0C0D] border border-[#414141]/60 rounded px-2.5 py-1 font-mono text-right"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#414141]/30 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#8A8A8A] uppercase tracking-wider">
                      {t.pieMenus}
                    </div>

                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.animationTimeout}</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={0.5}
                          step={0.01}
                          value={prefs.pieAnimationTimeout}
                          onChange={e => update('pieAnimationTimeout', parseFloat(e.target.value))}
                          className="flex-1 accent-[#4169E1]"
                        />
                        <span className="w-12 text-right font-mono bg-[#0C0C0D] border border-[#414141]/60 px-2 py-1 rounded">
                          {prefs.pieAnimationTimeout.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.tapTimeout}</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0.05}
                          max={1.0}
                          step={0.05}
                          value={prefs.pieTapTimeout}
                          onChange={e => update('pieTapTimeout', parseFloat(e.target.value))}
                          className="flex-1 accent-[#4169E1]"
                        />
                        <span className="w-12 text-right font-mono bg-[#0C0C0D] border border-[#414141]/60 px-2 py-1 rounded">
                          {prefs.pieTapTimeout.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.radius}</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={70}
                          max={160}
                          step={5}
                          value={prefs.pieMenuRadius}
                          onChange={e => update('pieMenuRadius', parseInt(e.target.value, 10))}
                          className="flex-1 accent-[#4169E1]"
                        />
                        <span className="w-12 text-right font-mono bg-[#0C0C0D] border border-[#414141]/60 px-2 py-1 rounded">
                          {prefs.pieMenuRadius}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 items-center gap-4">
                      <label className="text-[#BDBDBD] text-right">{t.threshold}</label>
                      <input
                        type="number"
                        min={5}
                        max={50}
                        value={prefs.pieMenuThreshold}
                        onChange={e => update('pieMenuThreshold', Number(e.target.value) || 12)}
                        className="w-28 bg-[#0C0C0D] border border-[#414141]/60 rounded px-2.5 py-1 font-mono text-right"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
</>)}
          </div>
        </div>

        {/* Footer */}
        <div className="h-12 px-4 border-t border-[#414141]/60 bg-[#121212]/90 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onChange(DEFAULT_BLENDER_INTERFACE_PREFS)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#222224] hover:bg-[#2c2c2e] text-[#BDBDBD] hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetDefaults}</span>
            </button>
{/* Botão técnico bpy oculto na UI */}
          </div>

          <div className="flex items-center gap-3">
            {savedToast && (
              <span className="text-[#6B8EFF] text-[11px] flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> {t.savedNotice}
              </span>
            )}
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4169E1] hover:bg-[#4169E1]/85 text-white font-semibold shadow transition"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t.savePrefs}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
