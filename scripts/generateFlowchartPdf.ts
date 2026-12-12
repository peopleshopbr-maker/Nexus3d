import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROMIUM_EXEC =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ??
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const OUT_PDF = path.resolve('docs/FLUXOGRAMA_LOGICA_SISTEMA.pdf');
const PUBLIC_PDF = path.resolve('public/FLUXOGRAMA_LOGICA_SISTEMA.pdf');

const HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>Fluxograma da Lógica do Sistema — LabActions</title>
<style>
  @page {
    size: A4 landscape;
    margin: 10mm 11mm;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  body {
    font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
    background: #ffffff;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 100%;
    page-break-after: always;
  }
  .page:last-child {
    page-break-after: auto;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 6px;
    margin-bottom: 8px;
  }
  .header-title {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .badge {
    background: #0d9488;
    color: #ffffff;
    font-weight: 700;
    font-size: 11px;
    letter-spacing: 0.06em;
    padding: 4px 8px;
    border-radius: 5px;
    text-transform: uppercase;
  }
  h1 {
    font-size: 17px;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: -0.02em;
  }
  .subtitle {
    font-size: 10.5px;
    color: #475569;
    margin-top: 2px;
  }
  .meta {
    text-align: right;
    font-size: 9.5px;
    color: #475569;
    line-height: 1.35;
  }
  .section-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #f1f5f9;
    border-left: 4px solid #0d9488;
    padding: 5px 10px;
    margin-bottom: 8px;
    border-radius: 0 5px 5px 0;
  }
  .section-bar h2 {
    font-size: 12px;
    font-weight: 700;
    color: #0f172a;
  }
  .section-bar span {
    font-size: 9.5px;
    color: #475569;
    font-family: ui-monospace, monospace;
  }
  .svg-wrap {
    width: 100%;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    padding: 6px;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .legend-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-top: 8px;
  }
  .legend-pill {
    border: 1px solid #cbd5e1;
    background: #ffffff;
    border-radius: 6px;
    padding: 5px 8px;
    font-size: 9.2px;
    line-height: 1.35;
    color: #334155;
  }
  .legend-pill strong {
    display: block;
    color: #0f172a;
    font-size: 9.8px;
    margin-bottom: 1px;
  }

  /* Page 2 Layout */
  .grid-2 {
    display: grid;
    grid-template-columns: 1.05fr 0.95fr;
    gap: 12px;
    margin-bottom: 10px;
  }
  .card {
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 8px 10px;
    background: #ffffff;
  }
  .card h3 {
    font-size: 11px;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 6px;
    padding-bottom: 4px;
    border-bottom: 1px solid #e2e8f0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.2px;
  }
  th, td {
    text-align: left;
    padding: 4.5px 6px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: top;
    line-height: 1.35;
  }
  th {
    background: #f8fafc;
    font-weight: 700;
    color: #334155;
  }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 8.6px;
    background: #f1f5f9;
    padding: 1px 3.5px;
    border-radius: 3px;
    color: #0f172a;
  }
  .rules-list {
    padding-left: 15px;
    font-size: 9.3px;
    line-height: 1.42;
    color: #1e293b;
  }
  .rules-list li {
    margin-bottom: 4px;
  }
  .chip {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 4px;
    font-family: ui-monospace, monospace;
    font-size: 8.3px;
    font-weight: 600;
    border: 1px solid transparent;
  }
  .chip-gray { background: #f1f5f9; border-color: #cbd5e1; color: #334155; }
  .chip-amber { background: #fef3c7; border-color: #fcd34d; color: #92400e; }
  .chip-blue { background: #dbeafe; border-color: #93c5fd; color: #1e40af; }
  .chip-red { background: #fee2e2; border-color: #fca5a5; color: #991b1b; }
  .chip-green { background: #d1fae5; border-color: #6ee7b7; color: #065f46; }
  .note-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 8px;
  }
  .note-box {
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 7px 10px;
    background: #f8fafc;
    font-size: 9px;
    line-height: 1.4;
    color: #334155;
  }
  .note-box strong {
    color: #0f172a;
  }
</style>
</head>
<body>

<!-- PAGE 1: MAIN HORIZONTAL FLOWCHART (COLS 1 -> 6) -->
<section class="page">
  <div class="header">
    <div class="header-title">
      <span class="badge">LabActions 3D</span>
      <div>
        <h1>Fluxograma Completo da Lógica do Sistema</h1>
        <div class="subtitle">Arquitetura determinística (React 19 · Three.js WebGL · Stepper State Machine · Revisão Monotônica · MotionGen BVH · Exportação Sem Mutação)</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>Documento:</strong> docs/FLUXOGRAMA_LOGICA_SISTEMA.md</div>
      <div><strong>Referência:</strong> stepperState.ts · revisionHistory.ts · studioExporter.ts</div>
    </div>
  </div>

  <div class="section-bar">
    <h2>1. Fluxo Principal do Sistema (Colunas 1 → 6, Esquerda para Direita)</h2>
    <span>flowchart LR · Skip explícito: Etapa 02 -->|sem ajuste| Etapa 04</span>
  </div>

  <div class="svg-wrap">
    <svg viewBox="0 0 1380 655" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Segoe UI, system-ui, sans-serif">
      <defs>
        <marker id="arr-dark" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#334155" />
        </marker>
        <marker id="arr-teal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0d9488" />
        </marker>
        <marker id="arr-blue" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#2563eb" />
        </marker>
        <marker id="arr-amber" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#d97706" />
        </marker>
        <marker id="arr-purple" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7c3aed" />
        </marker>
      </defs>

      <!-- COLUMN BACKGROUNDS (6 Columns) -->
      <!-- Col 1 -->
      <rect x="10" y="10" width="205" height="635" rx="9" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />
      <rect x="10" y="10" width="205" height="28" rx="9" fill="#e2e8f0" />
      <text x="112" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">1. Entrada e Orquestração</text>

      <!-- Col 2 -->
      <rect x="235" y="10" width="205" height="635" rx="9" fill="#ffffff" stroke="#99f6e4" stroke-width="1.3" />
      <rect x="235" y="10" width="205" height="28" rx="9" fill="#ccfbf1" />
      <text x="337" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#115e59">2. Etapa 01 — Modelo</text>

      <!-- Col 3 -->
      <rect x="460" y="10" width="225" height="635" rx="9" fill="#ffffff" stroke="#bfdbfe" stroke-width="1.3" />
      <rect x="460" y="10" width="225" height="28" rx="9" fill="#dbeafe" />
      <text x="572" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#1e3a8a">3. Etapa 02 — Ação &amp; IA</text>

      <!-- Col 4 -->
      <rect x="705" y="10" width="215" height="635" rx="9" fill="#ffffff" stroke="#fde68a" stroke-width="1.3" />
      <rect x="705" y="10" width="215" height="28" rx="9" fill="#fef3c7" />
      <text x="812" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#78350f">4. Etapa 03 — Ajuste</text>

      <!-- Col 5 -->
      <rect x="940" y="10" width="210" height="635" rx="9" fill="#ffffff" stroke="#ddd6fe" stroke-width="1.3" />
      <rect x="940" y="10" width="210" height="28" rx="9" fill="#ede9fe" />
      <text x="1045" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#4c1d95">5. Etapa 04 — Exportar</text>

      <!-- Col 6 -->
      <rect x="1170" y="10" width="200" height="635" rx="9" fill="#ffffff" stroke="#a7f3d0" stroke-width="1.3" />
      <rect x="1170" y="10" width="200" height="28" rx="9" fill="#d1fae5" />
      <text x="1270" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="#064e3b">6. Saída e Verificação</text>

      <!-- ================= NODES ================= -->
      <!-- Col 1 Nodes -->
      <rect x="24" y="58" width="177" height="46" rx="20" fill="#f8fafc" stroke="#475569" stroke-width="1.3" />
      <text x="112" y="78" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">Usuário / UI React</text>
      <text x="112" y="93" text-anchor="middle" font-size="8.8" fill="#475569">TopBar · Left/Right · Timeline</text>

      <rect x="24" y="138" width="177" height="60" rx="8" fill="#f8fafc" stroke="#475569" stroke-width="1.3" />
      <text x="112" y="156" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Arquivos Locais</text>
      <text x="112" y="170" text-anchor="middle" font-size="8.5" fill="#334155">.glb .gltf .fbx .obj .bvh</text>
      <text x="112" y="183" text-anchor="middle" font-size="8.5" fill="#334155">.blend .hdr .alex3d.zip</text>

      <rect x="24" y="248" width="177" height="86" rx="8" fill="#eef2ff" stroke="#4f46e5" stroke-width="1.5" />
      <text x="112" y="268" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1e1b4b">src/App.tsx</text>
      <text x="112" y="283" text-anchor="middle" font-size="8.8" fill="#312e81">Orquestrador + UndoRedoStack</text>
      <text x="112" y="297" text-anchor="middle" font-size="8.5" font-family="ui-monospace, monospace" fill="#3730a3">revision / committedRevision</text>
      <text x="112" y="311" text-anchor="middle" font-size="8.5" fill="#4338ca">pipelineError · Toast · Modals</text>

      <rect x="24" y="382" width="177" height="72" rx="8" fill="#f8fafc" stroke="#64748b" stroke-width="1.3" />
      <text x="112" y="401" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">revisionHistory.ts</text>
      <text x="112" y="416" text-anchor="middle" font-size="8.5" fill="#334155">advanceRevision()</text>
      <text x="112" y="429" text-anchor="middle" font-size="8.5" fill="#334155">applyUndo / RedoSnapshot()</text>
      <text x="112" y="442" text-anchor="middle" font-size="8.3" fill="#475569">revision += 1 (nunca retrocede)</text>

      <rect x="24" y="505" width="177" height="82" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.5" />
      <text x="112" y="525" text-anchor="middle" font-size="10" font-weight="800" fill="#064e3b">stepperState.ts</text>
      <text x="112" y="540" text-anchor="middle" font-size="8.7" font-family="ui-monospace, monospace" fill="#065f46">deriveStepperState(signals)</text>
      <text x="112" y="555" text-anchor="middle" font-size="8.3" fill="#047857">Função pura determinística</text>
      <text x="112" y="569" text-anchor="middle" font-size="8.3" fill="#047857">Decisões Sim/Não + bloqueios</text>

      <!-- Col 2 Nodes -->
      <rect x="248" y="64" width="179" height="74" rx="8" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.3" />
      <text x="337" y="83" text-anchor="middle" font-size="10" font-weight="700" fill="#134e4a">glbCharacterLoader.ts +</text>
      <text x="337" y="96" text-anchor="middle" font-size="10" font-weight="700" fill="#134e4a">characterPreprocessor.ts</text>
      <text x="337" y="112" text-anchor="middle" font-size="8.5" fill="#115e59">sanitizeAndPreloadModel(1.78m)</text>
      <text x="337" y="125" text-anchor="middle" font-size="8.3" fill="#115e59">originalHeightMeters · 19 ossos</text>

      <rect x="248" y="182" width="179" height="68" rx="8" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.3" />
      <text x="337" y="201" text-anchor="middle" font-size="10" font-weight="700" fill="#134e4a">al3dExternalAdapter.ts</text>
      <text x="337" y="216" text-anchor="middle" font-size="8.5" fill="#115e59">inspectBlendFile()</text>
      <text x="337" y="229" text-anchor="middle" font-size="8.3" fill="#115e59">Blender 2.x–5.3+ (F17) + Zstd</text>

      <rect x="248" y="302" width="179" height="66" rx="8" fill="#fefce8" stroke="#ca8a04" stroke-width="1.3" />
      <text x="337" y="321" text-anchor="middle" font-size="10" font-weight="700" fill="#713f12">LeftColumn.tsx — Wizard</text>
      <text x="337" y="336" text-anchor="middle" font-size="8.5" fill="#854d0e">1. Dots (7 marcadores)</text>
      <text x="337" y="349" text-anchor="middle" font-size="8.5" fill="#854d0e">2. Skeleton → 3. Bound</text>

      <rect x="248" y="468" width="179" height="70" rx="10" fill="#0d9488" stroke="#115e59" stroke-width="1.8" />
      <text x="337" y="494" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">Etapa 01 — Modelo</text>
      <text x="337" y="510" text-anchor="middle" font-size="8.6" fill="#ccfbf1">READY + hasSkeleton === true</text>
      <text x="337" y="524" text-anchor="middle" font-size="8.4" fill="#99f6e4">Libera canExportRestPose</text>

      <!-- Col 3 Nodes -->
      <rect x="474" y="64" width="197" height="74" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="1.4" />
      <text x="572" y="83" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a">motionGenClient.ts</text>
      <text x="572" y="98" text-anchor="middle" font-size="8.5" fill="#1d4ed8">localhost:8000 / VITE_MOTION_GEN_URL</text>
      <text x="572" y="112" text-anchor="middle" font-size="8.3" fill="#1e40af">GET /health · Retry 3x · AbortController</text>
      <text x="572" y="125" text-anchor="middle" font-size="8.3" fill="#1e40af">validateBvhContent() estrito</text>

      <rect x="474" y="182" width="197" height="72" rx="8" fill="#eff6ff" stroke="#2563eb" stroke-width="1.4" />
      <text x="572" y="201" text-anchor="middle" font-size="9.8" font-weight="700" fill="#1e3a8a">retargetSomaMotionWithReport()</text>
      <text x="572" y="216" text-anchor="middle" font-size="8.4" fill="#1e40af">detectTargetRigKind(): UE5 | Mixamo</text>
      <text x="572" y="229" text-anchor="middle" font-size="8.4" fill="#1e40af">Unity | Blender | ActionForge | Custom</text>
      <text x="572" y="242" text-anchor="middle" font-size="8.3" fill="#1d4ed8">analyzeSomaBoneMapping() (confiança)</text>

      <rect x="474" y="294" width="197" height="58" rx="8" fill="#fff7ed" stroke="#ea580c" stroke-width="1.3" />
      <text x="572" y="313" text-anchor="middle" font-size="9.8" font-weight="700" fill="#7c2d12">BoneMappingReviewModal</text>
      <text x="572" y="328" text-anchor="middle" font-size="8.4" fill="#9a3412">Modals.tsx (se lowConfidence)</text>
      <text x="572" y="341" text-anchor="middle" font-size="8.3" fill="#9a3412">Ajusta pares → manualOverrides</text>

      <rect x="474" y="384" width="197" height="58" rx="8" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.3" />
      <text x="572" y="403" text-anchor="middle" font-size="9.8" font-weight="700" fill="#1e3a8a">TimelineDock / Library / .bvh</text>
      <text x="572" y="418" text-anchor="middle" font-size="8.4" fill="#1e40af">85+ clipes, NLA Strips, Keyframes</text>
      <text x="572" y="431" text-anchor="middle" font-size="8.3" fill="#1d4ed8">FPS: 24 · 30 · 60 · 120 · Graph 53 ch</text>

      <rect x="474" y="476" width="197" height="72" rx="10" fill="#2563eb" stroke="#1e40af" stroke-width="1.8" />
      <text x="572" y="502" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">Etapa 02 — Ação</text>
      <text x="572" y="518" text-anchor="middle" font-size="8.5" fill="#dbeafe">actionConfirmedForModel</text>
      <text x="572" y="532" text-anchor="middle" font-size="8.3" fill="#bfdbfe">+ clipe ativo ou strip não-mutada</text>

      <!-- Col 4 Nodes -->
      <rect x="719" y="64" width="187" height="74" rx="8" fill="#fffbeb" stroke="#d97706" stroke-width="1.3" />
      <text x="812" y="83" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f">animationEngine.ts</text>
      <text x="812" y="98" text-anchor="middle" font-size="8.4" fill="#92400e">evaluateFullPoseAtFrame()</text>
      <text x="812" y="112" text-anchor="middle" font-size="8.3" fill="#92400e">Two-Bone IK · Clamps · Mirror</text>
      <text x="812" y="125" text-anchor="middle" font-size="8.3" fill="#b45309">autoSmartBlendStrips()</text>

      <rect x="719" y="182" width="187" height="72" rx="8" fill="#fffbeb" stroke="#d97706" stroke-width="1.3" />
      <text x="812" y="201" text-anchor="middle" font-size="9.8" font-weight="700" fill="#78350f">Viewport3D + armPhysicsSolver</text>
      <text x="812" y="216" text-anchor="middle" font-size="8.4" fill="#92400e">Three.js WebGL · Orbit / Gizmos</text>
      <text x="812" y="229" text-anchor="middle" font-size="8.3" fill="#92400e">applyArmPhysicsToRig()</text>
      <text x="812" y="242" text-anchor="middle" font-size="8.3" fill="#b45309">applyPoseToRig() (19 ossos)</text>

      <rect x="719" y="294" width="187" height="74" rx="8" fill="#fffbeb" stroke="#d97706" stroke-width="1.4" />
      <text x="812" y="313" text-anchor="middle" font-size="10" font-weight="700" fill="#78350f">deformationSuite.ts</text>
      <text x="812" y="328" text-anchor="middle" font-size="8.4" fill="#92400e">runRigDeformationSuite(12 estágios)</text>
      <text x="812" y="341" text-anchor="middle" font-size="8.3" fill="#92400e">Simetria L/R · skinWeight · NaN</text>
      <text x="812" y="354" text-anchor="middle" font-size="8.3" fill="#b45309">commitRevisionForDeformationTests()</text>

      <rect x="719" y="422" width="187" height="74" rx="10" fill="#d97706" stroke="#92400e" stroke-width="1.8" />
      <text x="812" y="447" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">Etapa 03 — Ajuste</text>
      <text x="812" y="463" text-anchor="middle" font-size="8.5" fill="#fef3c7">Opcional por desenho</text>
      <text x="812" y="477" text-anchor="middle" font-size="8.3" fill="#fde68a">Invalida em Edição / Undo / Redo</text>

      <!-- Col 5 Nodes -->
      <rect x="954" y="64" width="182" height="86" rx="8" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.4" />
      <text x="1045" y="83" text-anchor="middle" font-size="10" font-weight="700" fill="#4c1d95">animatedExportPolicy</text>
      <text x="1045" y="99" text-anchor="middle" font-size="8.2" font-family="ui-monospace, monospace" fill="#5b21b6">allowed | blocked</text>
      <text x="1045" y="112" text-anchor="middle" font-size="8.2" font-family="ui-monospace, monospace" fill="#5b21b6">warn_optional_or_outdated</text>
      <text x="1045" y="125" text-anchor="middle" font-size="8.2" font-family="ui-monospace, monospace" fill="#5b21b6">blocked_failed_needs_confirm</text>
      <text x="1045" y="139" text-anchor="middle" font-size="8.2" fill="#6d28d9">confirmFailedExport? / Continuar</text>

      <rect x="954" y="210" width="182" height="76" rx="8" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.3" />
      <text x="1045" y="229" text-anchor="middle" font-size="9.8" font-weight="700" fill="#4c1d95">Checklist &amp; Escala</text>
      <text x="1045" y="244" text-anchor="middle" font-size="8.3" fill="#5b21b6">buildExportChecklistInfo()</text>
      <text x="1045" y="257" text-anchor="middle" font-size="8.3" fill="#5b21b6">computeExportUnitScale()</text>
      <text x="1045" y="270" text-anchor="middle" font-size="8.1" fill="#6d28d9">UE5 100× · Unity/Blender 1×</text>

      <rect x="954" y="346" width="182" height="78" rx="8" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.3" />
      <text x="1045" y="365" text-anchor="middle" font-size="9.8" font-weight="700" fill="#4c1d95">Clean Export Hierarchy</text>
      <text x="1045" y="380" text-anchor="middle" font-size="8.3" fill="#5b21b6">withCleanExportHierarchy()</text>
      <text x="1045" y="393" text-anchor="middle" font-size="8.3" fill="#5b21b6">validateRigForExport()</text>
      <text x="1045" y="407" text-anchor="middle" font-size="8.2" fill="#6d28d9">Oculta helpers e restaura no finally</text>

      <rect x="954" y="484" width="182" height="72" rx="10" fill="#7c3aed" stroke="#5b21b6" stroke-width="1.8" />
      <text x="1045" y="510" text-anchor="middle" font-size="11.5" font-weight="800" fill="#ffffff">Etapa 04 — Exportar</text>
      <text x="1045" y="526" text-anchor="middle" font-size="8.5" fill="#ede9fe">Requer Etapa 01 e Etapa 02</text>
      <text x="1045" y="540" text-anchor="middle" font-size="8.3" fill="#ddd6fe">Rest Pose livre após Etapa 01</text>

      <!-- Col 6 Nodes -->
      <rect x="1183" y="88" width="174" height="92" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.4" />
      <text x="1270" y="107" text-anchor="middle" font-size="10" font-weight="700" fill="#064e3b">studioExporter.ts</text>
      <text x="1270" y="123" text-anchor="middle" font-size="8.4" fill="#065f46">• GLB binário / Batch multi</text>
      <text x="1270" y="136" text-anchor="middle" font-size="8.4" fill="#065f46">• GLTF + BIN + Texturas ZIP</text>
      <text x="1270" y="149" text-anchor="middle" font-size="8.4" fill="#065f46">• FBX_JSON Take Package</text>
      <text x="1270" y="162" text-anchor="middle" font-size="8.4" fill="#065f46">• STUDIO ZIP + blender_5_3_plus</text>

      <rect x="1183" y="256" width="174" height="82" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.4" />
      <text x="1270" y="275" text-anchor="middle" font-size="9.8" font-weight="700" fill="#064e3b">verifyExportedGlbIntegrity()</text>
      <text x="1270" y="291" text-anchor="middle" font-size="8.3" fill="#065f46">Re-parse via GLTFLoader.parseAsync</text>
      <text x="1270" y="304" text-anchor="middle" font-size="8.3" fill="#065f46">Confirma malhas, ossos, ações,</text>
      <text x="1270" y="317" text-anchor="middle" font-size="8.3" fill="#065f46">coords finitas &amp; 0 helpers vazados</text>

      <rect x="1183" y="424" width="174" height="72" rx="20" fill="#059669" stroke="#064e3b" stroke-width="1.6" />
      <text x="1270" y="451" text-anchor="middle" font-size="10.5" font-weight="800" fill="#ffffff">Download +</text>
      <text x="1270" y="466" text-anchor="middle" font-size="10.5" font-weight="800" fill="#ffffff">ExportReportModal</text>
      <text x="1270" y="481" text-anchor="middle" font-size="8.2" fill="#d1fae5">commitRevisionForExport()</text>

      <!-- ================= ARROWS WITH LABELS ================= -->
      <!-- Col 1 internal -->
      <path d="M 112 104 L 112 246" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr-dark)" />
      <rect x="74" y="206" width="76" height="14" rx="3" fill="#ffffff" />
      <text x="112" y="216" text-anchor="middle" font-size="8.3" font-weight="600" fill="#334155">interação UI</text>

      <path d="M 92 334 L 92 380" fill="none" stroke="#334155" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <path d="M 132 382 L 132 336" fill="none" stroke="#4f46e5" stroke-width="1.3" marker-end="url(#arr-dark)" />
      <rect x="40" y="349" width="144" height="14" rx="3" fill="#ffffff" />
      <text x="112" y="359" text-anchor="middle" font-size="8.2" font-weight="600" fill="#334155">edição / Undo / Redo → revision += 1</text>

      <path d="M 112 454 L 112 503" fill="none" stroke="#059669" stroke-width="1.4" marker-end="url(#arr-teal)" />
      <rect x="64" y="471" width="96" height="14" rx="3" fill="#ffffff" />
      <text x="112" y="481" text-anchor="middle" font-size="8.2" font-weight="600" fill="#065f46">sinais atualizados</text>

      <!-- Files -> Col 2 Preload & BlendAudit -->
      <path d="M 201 154 L 222 154 L 222 101 L 246 101" fill="none" stroke="#0d9488" stroke-width="1.5" marker-end="url(#arr-teal)" />
      <rect x="192" y="114" width="66" height="14" rx="3" fill="#ffffff" stroke="#99f6e4" stroke-width="0.6" />
      <text x="225" y="124" text-anchor="middle" font-size="8.1" font-weight="600" fill="#0f766e">drop / import</text>

      <path d="M 201 178 L 222 178 L 222 216 L 246 216" fill="none" stroke="#0d9488" stroke-width="1.4" marker-end="url(#arr-teal)" />
      <rect x="192" y="191" width="66" height="14" rx="3" fill="#ffffff" stroke="#99f6e4" stroke-width="0.6" />
      <text x="225" y="201" text-anchor="middle" font-size="8.1" font-weight="600" fill="#0f766e">auditoria .blend</text>

      <!-- Preload -> Wizard / Etapa 01 -->
      <path d="M 337 138 L 337 160 L 442 160 L 442 486 L 429 486" fill="none" stroke="#0d9488" stroke-width="1.5" marker-end="url(#arr-teal)" />
      <rect x="358" y="151" width="84" height="14" rx="3" fill="#ffffff" stroke="#99f6e4" stroke-width="0.6" />
      <text x="400" y="161" text-anchor="middle" font-size="8.1" font-weight="700" fill="#0f766e">pré-rigado: READY</text>

      <path d="M 337 138 L 337 299" fill="none" stroke="#d97706" stroke-width="1.4" stroke-dasharray="4 2.5" marker-end="url(#arr-amber)" />
      <rect x="275" y="262" width="124" height="14" rx="3" fill="#ffffff" stroke="#fde68a" stroke-width="0.7" />
      <text x="337" y="272" text-anchor="middle" font-size="8.1" font-weight="600" fill="#92400e">sem esqueleto: NEEDS RIGGING</text>

      <path d="M 337 368 L 337 466" fill="none" stroke="#0d9488" stroke-width="1.5" marker-end="url(#arr-teal)" />
      <rect x="292" y="410" width="90" height="14" rx="3" fill="#ffffff" stroke="#99f6e4" stroke-width="0.7" />
      <text x="337" y="420" text-anchor="middle" font-size="8.1" font-weight="700" fill="#0f766e">bind concluído</text>

      <!-- Etapa 01 -> Stepper -->
      <path d="M 248 518 L 203 546" fill="none" stroke="#059669" stroke-width="1.3" stroke-dasharray="3 2" marker-end="url(#arr-teal)" />

      <!-- Etapa 01 -> Etapa 02 -->
      <path d="M 427 512 L 472 512" fill="none" stroke="#2563eb" stroke-width="1.8" marker-end="url(#arr-blue)" />
      <rect x="424" y="492" width="52" height="14" rx="3" fill="#ffffff" stroke="#bfdbfe" stroke-width="0.7" />
      <text x="450" y="502" text-anchor="middle" font-size="8.1" font-weight="700" fill="#1e40af">Etapa 01 ok</text>

      <!-- App.tsx -> MotionGenClient -->
      <path d="M 201 278 L 222 278 L 222 46 L 572 46 L 572 62" fill="none" stroke="#2563eb" stroke-width="1.4" marker-end="url(#arr-blue)" />
      <rect x="335" y="39" width="136" height="14" rx="3" fill="#ffffff" stroke="#bfdbfe" stroke-width="0.7" />
      <text x="403" y="49" text-anchor="middle" font-size="8.2" font-weight="600" fill="#1d4ed8">GET /health e POST /jobs</text>

      <!-- MotionGenClient -> Retarget (REQUIRED EXACT LABEL!) -->
      <path d="M 572 138 L 572 180" fill="none" stroke="#2563eb" stroke-width="1.8" marker-end="url(#arr-blue)" />
      <rect x="498" y="152" width="148" height="15" rx="3" fill="#dbeafe" stroke="#2563eb" stroke-width="0.8" />
      <text x="572" y="163" text-anchor="middle" font-size="8.4" font-weight="800" fill="#1e3a8a">clip BVH gerado/retargetado</text>

      <!-- Retarget <-> ReviewUI -->
      <path d="M 548 254 L 548 292" fill="none" stroke="#d97706" stroke-width="1.4" marker-end="url(#arr-amber)" />
      <rect x="479" y="264" width="84" height="14" rx="3" fill="#ffffff" stroke="#fed7aa" stroke-width="0.7" />
      <text x="521" y="274" text-anchor="middle" font-size="8.1" font-weight="600" fill="#c2410c">lowConfidence</text>

      <path d="M 604 294 L 604 256" fill="none" stroke="#2563eb" stroke-width="1.4" marker-end="url(#arr-blue)" />
      <rect x="578" y="264" width="80" height="14" rx="3" fill="#ffffff" stroke="#bfdbfe" stroke-width="0.7" />
      <text x="618" y="274" text-anchor="middle" font-size="8.1" font-weight="600" fill="#1d4ed8">manualOverrides</text>

      <!-- Retarget -> Etapa 02 (right side route) & BvhLib -> Etapa 02 -->
      <path d="M 671 218 L 690 218 L 690 492 L 673 492" fill="none" stroke="#2563eb" stroke-width="1.4" marker-end="url(#arr-blue)" />
      <path d="M 572 442 L 572 474" fill="none" stroke="#2563eb" stroke-width="1.5" marker-end="url(#arr-blue)" />
      <rect x="518" y="451" width="108" height="14" rx="3" fill="#ffffff" stroke="#bfdbfe" stroke-width="0.7" />
      <text x="572" y="461" text-anchor="middle" font-size="8.1" font-weight="700" fill="#1e40af">clipe / strip confirmada</text>

      <!-- Etapa 02 -> Etapa 03 ("com ajuste / QA") -->
      <path d="M 671 506 L 694 506 L 694 459 L 717 459" fill="none" stroke="#d97706" stroke-width="1.7" marker-end="url(#arr-amber)" />
      <rect x="663" y="466" width="66" height="14" rx="3" fill="#fef3c7" stroke="#d97706" stroke-width="0.7" />
      <text x="696" y="476" text-anchor="middle" font-size="8.2" font-weight="700" fill="#92400e">com ajuste</text>

      <!-- EXPLICIT SKIP ARROW: Etapa 02 -->|sem ajuste| Etapa 04 -->
      <path d="M 572 548 L 572 606 L 1045 606 L 1045 558" fill="none" stroke="#7c3aed" stroke-width="2.2" stroke-dasharray="6 3" marker-end="url(#arr-purple)" />
      <rect x="742" y="596" width="150" height="18" rx="5" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.1" />
      <text x="817" y="608" text-anchor="middle" font-size="9.2" font-weight="800" fill="#4c1d95">sem ajuste (Etapa 03 opcional)</text>

      <!-- Col 4 internal: AnimEngine -> Viewport -> DeformSuite -> Etapa 03 -->
      <path d="M 812 138 L 812 180" fill="none" stroke="#d97706" stroke-width="1.4" marker-end="url(#arr-amber)" />
      <rect x="782" y="152" width="60" height="14" rx="3" fill="#ffffff" />
      <text x="812" y="162" text-anchor="middle" font-size="8.1" font-weight="600" fill="#92400e">PoseData</text>

      <path d="M 812 254 L 812 292" fill="none" stroke="#d97706" stroke-width="1.4" marker-end="url(#arr-amber)" />
      <path d="M 812 422 L 812 370" fill="none" stroke="#d97706" stroke-width="1.4" marker-end="url(#arr-amber)" />
      <rect x="760" y="388" width="104" height="14" rx="3" fill="#ffffff" stroke="#fde68a" stroke-width="0.7" />
      <text x="812" y="398" text-anchor="middle" font-size="8.1" font-weight="700" fill="#92400e">executa 12 testes</text>

      <!-- Etapa 03 -> Policy -->
      <path d="M 906 445 L 928 445 L 928 107 L 952 107" fill="none" stroke="#7c3aed" stroke-width="1.6" marker-end="url(#arr-purple)" />
      <rect x="890" y="256" width="76" height="24" rx="4" fill="#ffffff" stroke="#ddd6fe" stroke-width="0.8" />
      <text x="928" y="266" text-anchor="middle" font-size="7.9" font-weight="700" fill="#5b21b6">passou / falhou</text>
      <text x="928" y="276" text-anchor="middle" font-size="7.9" font-weight="700" fill="#5b21b6">desatualizada</text>

      <!-- Etapa 01 Rest Pose -> Policy (via lower route or clean right-angle) -->
      <path d="M 337 538 L 337 628 L 1152 628 L 1152 107 L 1138 107" fill="none" stroke="#0d9488" stroke-width="1.3" stroke-dasharray="3 2.5" marker-end="url(#arr-teal)" />
      <rect x="618" y="620" width="194" height="15" rx="4" fill="#f0fdfa" stroke="#0d9488" stroke-width="0.7" />
      <text x="715" y="631" text-anchor="middle" font-size="8.2" font-weight="700" fill="#0f766e">canExportRestPose (após Etapa 01 concluída)</text>

      <!-- Col 5 internal: Policy -> Etapa 04 -> Checklist -> CleanExport -->
      <path d="M 1045 150 L 1045 208" fill="none" stroke="#7c3aed" stroke-width="1.5" marker-end="url(#arr-purple)" />
      <rect x="989" y="172" width="112" height="14" rx="3" fill="#ffffff" stroke="#ddd6fe" stroke-width="0.7" />
      <text x="1045" y="182" text-anchor="middle" font-size="8.1" font-weight="700" fill="#5b21b6">liberado ou confirmado</text>

      <path d="M 1045 286 L 1045 344" fill="none" stroke="#7c3aed" stroke-width="1.5" marker-end="url(#arr-purple)" />
      <rect x="989" y="308" width="112" height="14" rx="3" fill="#ffffff" stroke="#ddd6fe" stroke-width="0.7" />
      <text x="1045" y="318" text-anchor="middle" font-size="8.1" font-weight="700" fill="#5b21b6">escala + eixos</text>

      <path d="M 1045 484 L 1045 426" fill="none" stroke="#7c3aed" stroke-width="1.6" marker-end="url(#arr-purple)" />
      <rect x="989" y="448" width="112" height="14" rx="3" fill="#ffffff" stroke="#ddd6fe" stroke-width="0.7" />
      <text x="1045" y="458" text-anchor="middle" font-size="8.1" font-weight="700" fill="#5b21b6">dispara exportação</text>

      <!-- CleanExport -> Col 6 StudioExporter -->
      <path d="M 1136 385 L 1160 385 L 1160 134 L 1181 134" fill="none" stroke="#059669" stroke-width="1.7" marker-end="url(#arr-teal)" />
      <rect x="1126" y="246" width="68" height="24" rx="4" fill="#ffffff" stroke="#a7f3d0" stroke-width="0.8" />
      <text x="1160" y="256" text-anchor="middle" font-size="7.9" font-weight="700" fill="#065f46">hierarquia</text>
      <text x="1160" y="266" text-anchor="middle" font-size="7.9" font-weight="700" fill="#065f46">sem helpers</text>

      <!-- Col 6 internal -->
      <path d="M 1270 180 L 1270 254" fill="none" stroke="#059669" stroke-width="1.6" marker-end="url(#arr-teal)" />
      <rect x="1218" y="209" width="104" height="14" rx="3" fill="#ffffff" stroke="#a7f3d0" stroke-width="0.7" />
      <text x="1270" y="219" text-anchor="middle" font-size="8.1" font-weight="700" fill="#065f46">buffer GLB binário</text>

      <path d="M 1270 338 L 1270 422" fill="none" stroke="#059669" stroke-width="1.7" marker-end="url(#arr-teal)" />
      <rect x="1210" y="372" width="120" height="14" rx="3" fill="#ffffff" stroke="#a7f3d0" stroke-width="0.7" />
      <text x="1270" y="382" text-anchor="middle" font-size="8.1" font-weight="700" fill="#065f46">postExportCheck.passed</text>
    </svg>
  </div>

  <div class="legend-strip">
    <div class="legend-pill">
      <strong>Etapa 01 — Modelo</strong>
      Exige personagem <code>READY</code> e <code>hasSkeleton === true</code>. Libera exportação Rest Pose sem exigir ação.
    </div>
    <div class="legend-pill">
      <strong>Etapa 02 — Ação</strong>
      Só avalia após Etapa 01 concluída. Requer <code>actionConfirmedForModel</code> + clipe ativo ou strip não-mutada.
    </div>
    <div class="legend-pill">
      <strong>Etapa 03 — Ajuste (Opcional)</strong>
      Nunca bloqueia a Etapa 04 (skip direto via <code>sem ajuste</code>). Vira <code>desatualizada</code> se <code>revision !== committedRevision</code>.
    </div>
    <div class="legend-pill">
      <strong>Etapa 04 — Exportar</strong>
      Gera binários sem mutar a cena (restaura visibilidade/escala no <code>finally</code>) e re-verifica GLB via <code>GLTFLoader</code>.
    </div>
  </div>
</section>

<!-- PAGE 2: STEPPER STATES, REVISION SEMANTICS & BLENDER 5.3+ FORMAT 17 -->
<section class="page">
  <div class="header">
    <div class="header-title">
      <span class="badge">LabActions 3D</span>
      <div>
        <h1>Estados do Stepper, Revisão Monotônica e Ponte Blender 5.3+ (Formato 17)</h1>
        <div class="subtitle">Regras formais de bloqueio/skip (stepperState.ts), histórico de revisão (revisionHistory.ts) e auditoria/exportação binária</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>Página 2 de 2</strong></div>
      <div><code>docs/STEPPER_RULES.md</code> · <code>al3dExternalAdapter.ts</code></div>
    </div>
  </div>

  <div class="grid-2">
    <!-- Left Card: Stepper States Table -->
    <div class="card">
      <h3>2. Legenda Real dos Estados (<code>StepGeneralStatus</code> &amp; <code>Step3Status</code>)</h3>
      <table>
        <thead>
          <tr>
            <th style="width: 22%;">Estado</th>
            <th style="width: 24%;">Etapas Aplicáveis</th>
            <th>Condição Determinística (<code>deriveStepperState</code>)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><span class="chip chip-gray">bloqueada</span></td>
            <td>02, 03, 04</td>
            <td>Pré-requisito obrigatório não concluído (02 exige 01; 03/04 exigem 01 e 02). Suprime erros órfãos.</td>
          </tr>
          <tr>
            <td><span class="chip chip-gray">pendente</span></td>
            <td>01, 02, 04</td>
            <td>Aguardando modelo <code>READY</code>, confirmação de ação ou exportação animada na revisão atual.</td>
          </tr>
          <tr>
            <td><span class="chip chip-blue">em_andamento</span></td>
            <td>01, 02, 03, 04</td>
            <td>Importação, wizard de rig, geração MotionGen, suíte de 12 testes ou empacotamento em curso.</td>
          </tr>
          <tr>
            <td><span class="chip chip-red">erro</span></td>
            <td>01, 02, 04</td>
            <td><code>modelImportError</code>, <code>glbLoadError</code>, <code>animImportError</code>, <code>motionGenError</code> ou falha de exportação atual.</td>
          </tr>
          <tr>
            <td><span class="chip chip-green">concluida</span></td>
            <td>01, 02, 04</td>
            <td>Pré-condição atendida e validada para a <code>revision</code> corrente (04 exige <code>lastExportKind === 'animated'</code>).</td>
          </tr>
          <tr>
            <td><span class="chip chip-gray">opcional</span></td>
            <td>03 (exclusivo)</td>
            <td>Etapa 02 concluída e 12 testes ainda não executados (<code>idle</code>). Permite exportar com aviso.</td>
          </tr>
          <tr>
            <td><span class="chip chip-green">passou</span></td>
            <td>03 (exclusivo)</td>
            <td>12 testes aprovados na revisão atual (<code>revision === committedRevision === lastDeformationRevision</code>).</td>
          </tr>
          <tr>
            <td><span class="chip chip-red">falhou</span></td>
            <td>03 (exclusivo)</td>
            <td>Falha nos 12 testes; exportação animada vai para <code>blocked_failed_needs_confirm</code> até confirmar.</td>
          </tr>
          <tr>
            <td><span class="chip chip-amber">desatualizada</span></td>
            <td>03 (exclusivo)</td>
            <td>Edição confirmada ou <code>Undo</code>/<code>Redo</code> avançou <code>revision</code> além de <code>committedRevision</code>.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Right Card: Rules + Revision Semantics -->
    <div class="card">
      <h3>3. Regras de Skip, Política de Exportação e Revisão Monotônica</h3>
      <ol class="rules-list">
        <li><strong>Bloqueio sequencial estrito:</strong> A Etapa <code>N</code> só é avaliada se a pré-condição estiver <code>concluida</code>. Erros de BVH/IA nunca aparecem enquanto a Etapa 01 não concluir.</li>
        <li><strong>Skip explícito da Etapa 03 (<code>Etapa 02 -->|sem ajuste| Etapa 04</code>):</strong> A Etapa 03 nunca bloqueia a avaliação da Etapa 04. Se estiver em <code>opcional</code>, <code>desatualizada</code> ou <code>em_andamento</code>, a política resolve para <code>warn_optional_or_outdated</code> (banner com botão <em>Continuar</em>).</li>
        <li><strong>Política em falha de deformação:</strong> Se Etapa 03 == <code>falhou</code> e <code>confirmFailedExport === false</code>, <code>canExportAnimated = false</code> (<code>blocked_failed_needs_confirm</code>). Ao confirmar explicitamente, libera <code>allowed</code>.</li>
        <li><strong>Rest Pose independente:</strong> Assim que <code>Etapa 01 === 'concluida'</code>, <code>canExportRestPose = true</code>, mesmo com Etapa 02 pendente/bloqueada.</li>
        <li><strong>Monotonicidade de <code>revision</code>:</strong> Toda edição (keyframes, strips, layers, sliders Adjust, rig/IK, clipe) <strong>e também Undo/Redo</strong> executam <code>advanceRevision()</code> (<code>revision += 1</code>, nunca diminui).</li>
        <li><strong>Invalidação por <code>committedRevision</code>:</strong> Somente <code>commitRevisionForDeformationTests()</code> e <code>commitRevisionForExport()</code> igualam <code>committedRevision = revision</code>. Logo, Undo/Redo torna <code>revision &gt; committedRevision</code>, invalidando QA (<code>desatualizada</code>), ativando <code>hasPendingReexport</code> e resetando <code>confirmFailedExport = false</code>.</li>
      </ol>
    </div>
  </div>

  <div class="section-bar">
    <h2>4. Garantias Reais para Blender 5.3+ (Formato 17 + Zstd) e Exportação Sem Mutação</h2>
    <span>al3dExternalAdapter.ts (inspectBlendFile) · studioExporter.ts (blender_5_3_plus)</span>
  </div>

  <div class="svg-wrap">
    <svg viewBox="0 0 1360 205" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Segoe UI, system-ui, sans-serif">
      <defs>
        <marker id="arr2-teal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0d9488" />
        </marker>
        <marker id="arr2-purple" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7c3aed" />
        </marker>
      </defs>

      <!-- Left subgraph: Blend Binary Audit -->
      <rect x="8" y="8" width="660" height="189" rx="8" fill="#ffffff" stroke="#99f6e4" stroke-width="1.4" />
      <rect x="8" y="8" width="660" height="26" rx="8" fill="#ccfbf1" />
      <text x="20" y="25" font-size="10.5" font-weight="800" fill="#115e59">Auditoria Binária (.blend) — al3dExternalAdapter.ts :: inspectBlendFile()</text>

      <rect x="22" y="58" width="130" height="62" rx="7" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.3" />
      <text x="87" y="79" text-anchor="middle" font-size="10" font-weight="700" fill="#134e4a">Arquivo .blend</text>
      <text x="87" y="94" text-anchor="middle" font-size="8.3" fill="#115e59">Magic 0x28 0xb5 0x2f 0xfd</text>
      <text x="87" y="107" text-anchor="middle" font-size="8.3" fill="#115e59">ou binário puro</text>

      <rect x="184" y="48" width="136" height="44" rx="7" fill="#ecfdf5" stroke="#059669" stroke-width="1.2" />
      <text x="252" y="67" text-anchor="middle" font-size="9.5" font-weight="700" fill="#064e3b">fzstd decompress()</text>
      <text x="252" y="81" text-anchor="middle" font-size="8.2" fill="#047857">Descompressão Zstd</text>

      <rect x="348" y="54" width="148" height="72" rx="7" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.3" />
      <text x="422" y="74" text-anchor="middle" font-size="9.5" font-weight="700" fill="#134e4a">Cabeçalho BLENDER</text>
      <text x="422" y="89" text-anchor="middle" font-size="8.2" fill="#115e59">Formato '17' (17B · 5.3+)</text>
      <text x="422" y="102" text-anchor="middle" font-size="8.2" fill="#115e59">ou clássico (12B · 2.x–4.x)</text>
      <text x="422" y="115" text-anchor="middle" font-size="8.1" fill="#0f766e">Ponteiro 4/8B + Endian + Ver</text>

      <rect x="520" y="52" width="136" height="128" rx="7" fill="#f8fafc" stroke="#334155" stroke-width="1.3" />
      <text x="588" y="71" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">Inventário BHead</text>
      <text x="588" y="86" text-anchor="middle" font-size="8.1" fill="#334155">32B BigInt64 (F17)</text>
      <text x="588" y="99" text-anchor="middle" font-size="8.1" fill="#334155">ou 20B/24B (Legado)</text>
      <text x="588" y="116" text-anchor="middle" font-size="8.2" font-family="ui-monospace, monospace" fill="#0f766e">ME · OB · AR · KE</text>
      <text x="588" y="130" text-anchor="middle" font-size="8.2" font-family="ui-monospace, monospace" fill="#0f766e">AC · MA · IM · CA · LA</text>
      <text x="588" y="150" text-anchor="middle" font-size="8" font-weight="600" fill="#475569">(Auditoria estrutural;</text>
      <text x="588" y="162" text-anchor="middle" font-size="8" font-weight="600" fill="#475569">geometria usa ponte GLB)</text>

      <path d="M 152 72 L 182 70" fill="none" stroke="#0d9488" stroke-width="1.4" marker-end="url(#arr2-teal)" />
      <path d="M 152 104 L 346 104" fill="none" stroke="#0d9488" stroke-width="1.4" marker-end="url(#arr2-teal)" />
      <path d="M 320 70 L 346 76" fill="none" stroke="#0d9488" stroke-width="1.4" marker-end="url(#arr2-teal)" />
      <path d="M 496 90 L 518 90" fill="none" stroke="#0d9488" stroke-width="1.5" marker-end="url(#arr2-teal)" />

      <!-- Right subgraph: Blender Python Bridge + Clean Export -->
      <rect x="684" y="8" width="668" height="189" rx="8" fill="#ffffff" stroke="#ddd6fe" stroke-width="1.4" />
      <rect x="684" y="8" width="668" height="26" rx="8" fill="#ede9fe" />
      <text x="696" y="25" font-size="10.5" font-weight="800" fill="#4c1d95">Ponte Blender 5.3+ e Exportação Sem Mutação — studioExporter.ts</text>

      <rect x="698" y="54" width="150" height="72" rx="7" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.3" />
      <text x="773" y="74" text-anchor="middle" font-size="9.5" font-weight="700" fill="#4c1d95">blender_to_al3d.py</text>
      <text x="773" y="89" text-anchor="middle" font-size="8.2" fill="#5b21b6">Exige bpy.app &gt;= (5,3,0)</text>
      <text x="773" y="102" text-anchor="middle" font-size="8.2" fill="#5b21b6">export_scene.gltf (GLB)</text>
      <text x="773" y="115" text-anchor="middle" font-size="8.1" fill="#6d28d9">→ *_for_al3d.glb</text>

      <rect x="872" y="54" width="152" height="72" rx="7" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.3" />
      <text x="948" y="74" text-anchor="middle" font-size="9.3" font-weight="700" fill="#4c1d95">withCleanExportHierarchy</text>
      <text x="948" y="89" text-anchor="middle" font-size="8.2" fill="#5b21b6">Salva visible &amp; rig.scale</text>
      <text x="948" y="102" text-anchor="middle" font-size="8.2" fill="#5b21b6">Oculta hitboxes/lines</text>
      <text x="948" y="115" text-anchor="middle" font-size="8.1" fill="#6d28d9">Restaura 100% no finally</text>

      <rect x="1048" y="54" width="144" height="72" rx="7" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.3" />
      <text x="1120" y="74" text-anchor="middle" font-size="9.4" font-weight="700" fill="#4c1d95">GLTF_ZIP / STUDIO_ZIP</text>
      <text x="1120" y="89" text-anchor="middle" font-size="8.2" fill="#5b21b6">modelo.glb / .gltf + .bin</text>
      <text x="1120" y="102" text-anchor="middle" font-size="8.2" fill="#5b21b6">blender_5_3_plus/</text>
      <text x="1120" y="115" text-anchor="middle" font-size="8.1" fill="#6d28d9">al3d_to_blender.py</text>

      <rect x="1214" y="54" width="126" height="72" rx="7" fill="#ecfdf5" stroke="#059669" stroke-width="1.4" />
      <text x="1277" y="74" text-anchor="middle" font-size="9.2" font-weight="700" fill="#064e3b">verifyExportedGlb</text>
      <text x="1277" y="89" text-anchor="middle" font-size="8.1" fill="#065f46">Re-parse GLTFLoader</text>
      <text x="1277" y="102" text-anchor="middle" font-size="8.1" fill="#065f46">0 helpers vazados</text>
      <text x="1277" y="115" text-anchor="middle" font-size="8.1" fill="#047857">Coords 100% finitas</text>

      <path d="M 848 90 L 870 90" fill="none" stroke="#7c3aed" stroke-width="1.4" marker-end="url(#arr2-purple)" />
      <path d="M 1024 90 L 1046 90" fill="none" stroke="#7c3aed" stroke-width="1.4" marker-end="url(#arr2-purple)" />
      <path d="M 1192 90 L 1212 90" fill="none" stroke="#059669" stroke-width="1.5" marker-end="url(#arr2-teal)" />

      <!-- Bottom caption bar inside right box -->
      <rect x="698" y="138" width="642" height="48" rx="6" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1" />
      <text x="710" y="154" font-size="8.5" font-weight="700" fill="#0f172a">Garantia de ida/volta Blender 5.3+:</text>
      <text x="710" y="167" font-size="8.2" fill="#334155">1) O leitor .blend não trava em Zstd nem em Formato 17 (BHead 32B BigInt64);</text>
      <text x="710" y="179" font-size="8.2" fill="#334155">2) Scripts Python recusam Blender &lt; 5.3.0 e preservam actions, skins, morphs, câmeras e luzes via glTF 2.0.</text>
    </svg>
  </div>

  <div class="note-grid">
    <div class="note-box">
      <strong>Decoders Draco / Basis (Fonte Única):</strong><br/>
      <code>DRACOLoader</code> e <code>KTX2Loader</code> resolvem obrigatoriamente para <code>/draco/</code> e <code>/basis/</code> (<code>public/draco/</code> e <code>public/basis/</code>), sem duplicação no bundle de assets do Vite.
    </div>
    <div class="note-box">
      <strong>Esqueleto Canônico &amp; Contagens Dinâmicas:</strong><br/>
      Todos os rótulos da UI e validações derivam das constantes exportadas <code>PRIMARY_BONE_COUNT</code> (<code>ALL_BONES.length</code>) e <code>SKELETON_CHANNEL_COUNT</code> (<code>SKELETON_53_BONES.length</code>).
    </div>
  </div>
</section>

</body>
</html>
`;

async function generatePdf(): Promise<void> {
  fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });
  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROMIUM_EXEC) ? CHROMIUM_EXEC : undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1020 } });
    await page.setContent(HTML, { waitUntil: 'load' });
    await page.pdf({
      path: OUT_PDF,
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: {
        top: '10mm',
        right: '11mm',
        bottom: '10mm',
        left: '11mm',
      },
    });
    fs.mkdirSync(path.dirname(PUBLIC_PDF), { recursive: true });
    fs.copyFileSync(OUT_PDF, PUBLIC_PDF);
    const stat = fs.statSync(OUT_PDF);
    console.log(`Generated ${OUT_PDF} and ${PUBLIC_PDF} (${stat.size} bytes)`);
  } finally {
    await browser.close();
  }
}

generatePdf().catch((err) => {
  console.error('Failed to generate flowchart PDF:', err);
  process.exit(1);
});
