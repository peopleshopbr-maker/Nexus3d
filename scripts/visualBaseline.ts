import fs from 'node:fs';
import path from 'node:path';
import { chromium, Page } from 'playwright-core';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const APP_URL = process.env.VISUAL_BASE_URL ?? 'http://localhost:3000';

/**
 * Chromium do `playwright-core` instalado. O caminho Linux original
 * (`/ms-playwright/.../chrome-headless-shell`) não existe no Windows, e o
 * fallback `undefined` deixa o Playwright baixar/validar um browser diferente,
 * o que muda fontes/rasterização e torna a captura não determinística.
 */
function resolveChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  const cacheRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : undefined,
    process.env.HOME ? path.join(process.env.HOME, '.cache', 'ms-playwright') : undefined,
  ].filter((dir): dir is string => Boolean(dir));

  const relativeCandidates = [
    ['chromium_headless_shell-*', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'],
    ['chromium_headless_shell-*', 'chrome-headless-shell-linux64', 'chrome-headless-shell'],
    ['chromium_headless_shell-*', 'chrome-headless-shell-mac*', 'chrome-headless-shell'],
    ['chromium-*', 'chrome-win64', 'chrome.exe'],
    ['chromium-*', 'chrome-linux64', 'chrome'],
  ];

  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    const revisions = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
      .reverse();
    for (const revision of revisions) {
      if (!revision.startsWith('chromium')) continue;
      for (const parts of relativeCandidates) {
        // Só combina o diretório de revisão com a família esperada.
        if (!revision.startsWith(parts[0].replace('*', ''))) continue;
        const candidate = path.join(root, revision, ...parts.slice(1));
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  return undefined;
}

const CHROMIUM_EXEC = resolveChromiumExecutable();

const SNAPSHOT_DIR = path.resolve('tests/visual-baseline/snapshots');

/** Pasta de dados ignorada pelo git para artefatos das capturas (runs, checks, diffs). */
function projectDir(name: string): string {
  return path.join(process.cwd(), name);
}
const VIEWPORT = { width: 1440, height: 900 };
const UI_MAX_DIFF_RATIO = 0.002; // 0.2% max diff on DOM/UI regions
const FULL_MAX_DIFF_RATIO = 0.015; // 1.5% max diff including SwiftShader WebGL canvas

interface CaptureSpec {
  name: string;
}

const ALL_CAPTURES: CaptureSpec[] = [
  // --- 9 workspaces (abas reais pós-unificação) ---------------------------
  { name: '01-workspace-assets.png' },
  { name: '02-workspace-cena.png' },
  { name: '03-workspace-uv.png' },
  { name: '04-workspace-texturas.png' },
  { name: '05-workspace-pintura.png' },
  { name: '06-workspace-rigging.png' },
  { name: '07-workspace-camera.png' },
  { name: '08-workspace-animacao.png' },
  { name: '09-workspace-labactions.png' },
  // --- Painéis e overlays ativos ------------------------------------------
  { name: '10-panel-outliner.png' },
  { name: '11-panel-properties.png' },
  { name: '12-panel-mixie-chat.png' },
  { name: '13-modal-preferences.png' },
  { name: '14-menu-project.png' },
  // --- Viewport 3D (modos/ângulos da viewport montada) --------------------
  { name: '15-viewport-perspective.png' },
  { name: '16-viewport-front.png' },
  { name: '17-viewport-top.png' },
  { name: '18-viewport-selected.png' },
  // --- Temas (6, via UI real) ---------------------------------------------
  { name: '19-theme-dark.png' },
  { name: '20-theme-navy.png' },
  { name: '21-theme-midnight.png' },
  { name: '22-theme-ocean.png' },
  { name: '23-theme-forest.png' },
  { name: '24-theme-purple.png' },
  // --- Timeline: 3 modos na aba Animação ----------------------------------
  { name: '25-timeline-strips.png' },
  { name: '26-timeline-graph.png' },
  { name: '27-timeline-keys.png' },
];

/** Workspaces na ordem das abas (`WorkspacesBar`). */
const WORKSPACES = [
  'Assets',
  'Cena',
  'UV',
  'Texturas',
  'Pintura',
  'Rigging',
  'Câmera',
  'Animação',
  'LabActions',
] as const;

/** Seletores da UI atual (pós-F3: workspaces são abas, sem stepper). */
const SEL = {
  theme: (id: string) => `[data-testid="theme-${id}"]`,
  timelineMode: (mode: 'strips' | 'graph' | 'keys') => `[data-testid="timeline-view-${mode}"]`,
} as const;

async function settleFrames(page: Page, count = 4): Promise<void> {
  await page.evaluate(`
    new Promise((resolve) => {
      let i = 0;
      const step = () => {
        i += 1;
        if (i >= ${count}) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })
  `);
  await page.waitForTimeout(120);
}

async function waitForGlbReady(page: Page): Promise<void> {
  await page
    .locator('text=/Loading 3D mesh:/i')
    .waitFor({ state: 'detached', timeout: 25000 })
    .catch(() => undefined);
  await settleFrames(page, 28);
  await page.waitForTimeout(600);
  await page.screenshot({ animations: 'disabled' });
  await settleFrames(page, 4);
}

async function openFreshPage(): Promise<{
  browser: Awaited<ReturnType<typeof chromium.launch>>;
  page: Page;
}> {
  const browser = await chromium.launch({
    executablePath: CHROMIUM_EXEC,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  });

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });

  // Freeze clock timestamps for deterministic renders while keeping rAF/setTimeout running
  await context.addInitScript(`
    (() => {
      const fixedNow = new Date('2026-01-01T12:00:00.000Z').getTime();
      const OriginalDate = Date;
      class FixedDate extends OriginalDate {
        constructor(...args) {
          if (args.length === 0) super(fixedNow);
          else super(...args);
        }
        static now() {
          return fixedNow;
        }
      }
      window.Date = FixedDate;
    })();
  `);

  const page = await context.newPage();
  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        transition-duration: 0s !important;
        transition-delay: 0s !important;
        animation-duration: 0s !important;
        animation-delay: 0s !important;
      }
    `,
  });
  await page.evaluate('document.fonts.ready');
  await waitForGlbReady(page);
  return { browser, page };
}

async function snap(page: Page, outDir: string, fileName: string): Promise<void> {
  await settleFrames(page, 4);
  await page.screenshot({
    path: path.join(outDir, fileName),
    animations: 'disabled',
  });
}

async function goToWorkspace(page: Page, label: (typeof WORKSPACES)[number]): Promise<void> {
  await page.getByRole('tab', { name: label, exact: true }).first().click();
  await page.locator('[data-viewport-mounted="true"]').first().waitFor({ state: 'attached' });
  await settleFrames(page, 3);
}

/** Fecha qualquer popover/modal aberto sem desmontar a viewport. */
async function closePreferences(page: Page): Promise<void> {
  const close = page.getByRole('button', { name: /^(Close|Fechar)$/ }).first();
  if ((await close.count()) > 0) {
    await close.click();
    await settleFrames(page, 2);
  }
}

async function captureAll(outDir: string): Promise<void> {
  fs.mkdirSync(outDir, { recursive: true });
  const { browser, page } = await openFreshPage();
  try {
    // --- 9 workspaces reais ---------------------------------------------------
    await goToWorkspace(page, 'Assets');
    await snap(page, outDir, '01-workspace-assets.png');

    await goToWorkspace(page, 'Cena');
    await snap(page, outDir, '02-workspace-cena.png');

    await goToWorkspace(page, 'UV');
    await snap(page, outDir, '03-workspace-uv.png');

    await goToWorkspace(page, 'Texturas');
    await snap(page, outDir, '04-workspace-texturas.png');

    await goToWorkspace(page, 'Pintura');
    await snap(page, outDir, '05-workspace-pintura.png');

    await goToWorkspace(page, 'Rigging');
    await snap(page, outDir, '06-workspace-rigging.png');

    await goToWorkspace(page, 'Câmera');
    await snap(page, outDir, '07-workspace-camera.png');

    await goToWorkspace(page, 'Animação');
    await snap(page, outDir, '08-workspace-animacao.png');

    await goToWorkspace(page, 'LabActions');
    await snap(page, outDir, '09-workspace-labactions.png');

    // --- Painéis e overlays (Cena) --------------------------------------------
    await goToWorkspace(page, 'Cena');
    await snap(page, outDir, '10-panel-outliner.png');

    // Inspetor de propriedades: aba "Objeto" por padrão.
    const propsSubtab = page.getByRole('button', { name: 'Objeto', exact: true });
    if ((await propsSubtab.count()) > 0) {
      await propsSubtab.first().click();
      await settleFrames(page, 2);
    }
    await snap(page, outDir, '11-panel-properties.png');

    // Agente Nexus acoplado na coluna esquerda (MixieChatPanel).
    await snap(page, outDir, '12-panel-mixie-chat.png');

    // Menu de projeto (dropdown do TopBar) antes de qualquer modal.
    await page.getByTestId('project-menu').click();
    await page.getByText('Novo Projeto').first().waitFor({ state: 'visible' });
    await settleFrames(page, 2);
    await snap(page, outDir, '14-menu-project.png');
    await page.keyboard.press('Escape');
    await settleFrames(page, 2);

    // Modal de Preferências (aria-label "Preferências (Ctrl+,)").
    await page.getByRole('button', { name: 'Preferências (Ctrl+,)' }).first().click();
    await page.locator('.fixed.inset-0.z-50').first().waitFor({ state: 'visible' });
    await settleFrames(page, 2);
    await snap(page, outDir, '13-modal-preferences.png');
    await closePreferences(page);

    // --- Viewport 3D: modos/ângulos da viewport montada -----------------------
    await goToWorkspace(page, 'Cena');
    await snap(page, outDir, '15-viewport-perspective.png');

    // Presets explícitos da viewport: Front / Top (não dependem do foco teclado).
    await page.getByTestId('viewport-camera-front').click();
    await settleFrames(page, 4);
    await snap(page, outDir, '16-viewport-front.png');

    await page.getByTestId('viewport-camera-top').click();
    await settleFrames(page, 4);
    await snap(page, outDir, '17-viewport-top.png');

    // Seleção via Outliner: primeiro objeto listado.
    const outlinerItem = page.getByTestId('outliner-object').first();
    if ((await outlinerItem.count()) > 0) {
      await outlinerItem.click();
      await settleFrames(page, 3);
    }
    await snap(page, outDir, '18-viewport-selected.png');
  } finally {
    await browser.close();
  }

  // --- 6 temas, via UI real (ThemePicker no TopBar) --------------------------
  const themeSession = await openFreshPage();
  try {
    const themes = ['dark', 'navy', 'midnight', 'ocean', 'forest', 'purple'] as const;
    for (let i = 0; i < themes.length; i += 1) {
      const theme = themes[i];
      await themeSession.page.locator(SEL.theme(theme)).click();
      await themeSession.page
        .locator('html[data-theme="' + theme + '"]')
        .first()
        .waitFor({ state: 'attached' });
      await settleFrames(themeSession.page, 3);
      await snap(themeSession.page, outDir, `${19 + i}-theme-${theme}.png`);
    }
  } finally {
    await themeSession.browser.close();
  }

  // --- Timeline: 3 modos na aba Animação ------------------------------------
  const timelineSession = await openFreshPage();
  try {
    await goToWorkspace(timelineSession.page, 'Animação');
    const order: Array<['strips' | 'graph' | 'keys', string]> = [
      ['strips', '25-timeline-strips.png'],
      ['graph', '26-timeline-graph.png'],
      ['keys', '27-timeline-keys.png'],
    ];
    for (const [mode, file] of order) {
      await timelineSession.page.locator(SEL.timelineMode(mode)).first().click();
      await timelineSession.page
        .locator(`[data-testid="timeline-mode-${mode}"]`)
        .waitFor({ state: 'visible', timeout: 5000 });
      await settleFrames(timelineSession.page, 3);
      await snap(timelineSession.page, outDir, file);
    }
  } finally {
    await timelineSession.browser.close();
  }
}

function compareDirs(dirA: string, dirB: string, diffOutDir?: string): boolean {
  if (diffOutDir) fs.mkdirSync(diffOutDir, { recursive: true });
  let allOk = true;

  // Approximate central viewport region (inside top header 100px, left 320px, right 360px, bottom 210px)
  // used to separate pure DOM/UI diff vs WebGL canvas tolerance.
  const canvasBox = { x1: 330, y1: 145, x2: 1070, y2: 675 };

  for (const spec of ALL_CAPTURES) {
    const fileA = path.join(dirA, spec.name);
    const fileB = path.join(dirB, spec.name);
    if (!fs.existsSync(fileA) || !fs.existsSync(fileB)) {
      console.error(`MISSING: ${spec.name}`);
      allOk = false;
      continue;
    }
    const pngA = PNG.sync.read(fs.readFileSync(fileA));
    const pngB = PNG.sync.read(fs.readFileSync(fileB));
    if (pngA.width !== pngB.width || pngA.height !== pngB.height) {
      console.error(`SIZE MISMATCH: ${spec.name}`);
      allOk = false;
      continue;
    }

    const diffPng = new PNG({ width: pngA.width, height: pngA.height });
    const fullDiffPixels = pixelmatch(
      pngA.data,
      pngB.data,
      diffPng.data,
      pngA.width,
      pngA.height,
      { threshold: 0.1 },
    );

    // Clone images and mask central WebGL region to isolate pure UI/DOM pixel diff
    const uiA = Buffer.from(pngA.data);
    const uiB = Buffer.from(pngB.data);
    for (let y = canvasBox.y1; y < canvasBox.y2; y += 1) {
      for (let x = canvasBox.x1; x < canvasBox.x2; x += 1) {
        const idx = (y * pngA.width + x) * 4;
        uiA[idx] = 0;
        uiA[idx + 1] = 0;
        uiA[idx + 2] = 0;
        uiA[idx + 3] = 255;
        uiB[idx] = 0;
        uiB[idx + 1] = 0;
        uiB[idx + 2] = 0;
        uiB[idx + 3] = 255;
      }
    }
    const uiDiffPixels = pixelmatch(uiA, uiB, undefined, pngA.width, pngA.height, { threshold: 0.1 });

    const totalPixels = pngA.width * pngA.height;
    const maskedPixels = (canvasBox.x2 - canvasBox.x1) * (canvasBox.y2 - canvasBox.y1);
    const uiPixels = totalPixels - maskedPixels;

    const fullRatio = fullDiffPixels / totalPixels;
    const uiRatio = uiDiffPixels / uiPixels;
    const pass = fullRatio <= FULL_MAX_DIFF_RATIO && uiRatio <= UI_MAX_DIFF_RATIO;

    if (!pass) {
      allOk = false;
      if (diffOutDir) {
        fs.writeFileSync(path.join(diffOutDir, `diff-${spec.name}`), PNG.sync.write(diffPng));
      }
    }

    console.log(
      `${pass ? 'PASS' : 'FAIL'} ${spec.name} | UI diff: ${(uiRatio * 100).toFixed(4)}% (max ${(UI_MAX_DIFF_RATIO * 100).toFixed(2)}%) | Full diff: ${(fullRatio * 100).toFixed(4)}% (max ${(FULL_MAX_DIFF_RATIO * 100).toFixed(2)}%)`,
    );
  }
  return allOk;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const mode = args[0] ?? 'capture';
  // Diretório de trabalho das capturas: no Linux era `/tmp`, que no Windows
  // resolveria para uma pasta inexistente do drive atual. Usa os *scratch* externos.
  const workDir = path.resolve(process.env.VISUAL_WORK_DIR ?? projectDir('visual-baseline-work'));

  if (mode === 'capture') {
    const outDir = path.resolve(args[1] ?? SNAPSHOT_DIR);
    await captureAll(outDir);
    console.log(`Captured ${ALL_CAPTURES.length} screenshots to ${outDir}`);
    return;
  }

  if (mode === 'compare') {
    const dirA = path.resolve(args[1] ?? SNAPSHOT_DIR);
    const dirB = path.resolve(args[2] ?? path.join(workDir, 'check'));
    const diffDir = path.resolve(args[3] ?? path.join(workDir, 'diff'));
    const ok = compareDirs(dirA, dirB, diffDir);
    if (!ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (mode === 'verify-repeatability') {
    const run1 = path.join(workDir, 'run1');
    const run2 = path.join(workDir, 'run2');
    const diffDir = path.join(workDir, 'diff');
    fs.rmSync(workDir, { recursive: true, force: true });
    fs.mkdirSync(workDir, { recursive: true });
    console.log('--- Run 1 ---');
    await captureAll(run1);
    console.log('--- Run 2 ---');
    await captureAll(run2);
    console.log('--- Repeatability Comparison (Run 1 vs Run 2) ---');
    const ok = compareDirs(run1, run2, diffDir);
    if (!ok) {
      console.error('Repeatability check FAILED.');
      process.exitCode = 1;
      return;
    }
    fs.rmSync(SNAPSHOT_DIR, { recursive: true, force: true });
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    for (const spec of ALL_CAPTURES) {
      fs.copyFileSync(path.join(run1, spec.name), path.join(SNAPSHOT_DIR, spec.name));
    }
    const manifest = {
      generatedAt: new Date().toISOString(),
      viewport: VIEWPORT,
      appUrl: APP_URL,
      executable: CHROMIUM_EXEC
        ? path.relative(process.cwd(), CHROMIUM_EXEC).split(path.sep).join('/')
        : 'bundled-playwright-chromium',
      platform: `${process.platform}-${process.arch}`,
      renderer: 'chromium-swiftshader',
      tolerances: {
        uiMaxDiffRatio: UI_MAX_DIFF_RATIO,
        fullMaxDiffRatio: FULL_MAX_DIFF_RATIO,
      },
      captures: ALL_CAPTURES.map((c) => c.name),
    };
    fs.writeFileSync(
      path.join(SNAPSHOT_DIR, '../baseline-manifest.json'),
      JSON.stringify(manifest, null, 2),
    );
    console.log(`Repeatability PASSED. Saved ${ALL_CAPTURES.length} baseline snapshots to ${SNAPSHOT_DIR}`);
    return;
  }

  throw new Error(`Unknown mode "${mode}". Use capture | compare | verify-repeatability.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
