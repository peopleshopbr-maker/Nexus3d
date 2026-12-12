import fs from 'node:fs';
import path from 'node:path';
import { chromium, Page } from 'playwright-core';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const APP_URL = process.env.VISUAL_BASE_URL ?? 'http://localhost:3000';
const CHROMIUM_EXEC =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ??
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const SNAPSHOT_DIR = path.resolve('tests/visual-baseline/snapshots');
const VIEWPORT = { width: 1440, height: 900 };
const UI_MAX_DIFF_RATIO = 0.002; // 0.2% max diff on DOM/UI regions
const FULL_MAX_DIFF_RATIO = 0.015; // 1.5% max diff including SwiftShader WebGL canvas

interface CaptureSpec {
  name: string;
}

const ALL_CAPTURES: CaptureSpec[] = [
  { name: '01-workspace-setup.png' },
  { name: '02-workspace-animate.png' },
  { name: '03-workspace-browse.png' },
  { name: '04-workspace-scene.png' },
  { name: '05-modal-preferences.png' },
  { name: '06-modal-materials.png' },
  { name: '07-modal-new-animation.png' },
  { name: '08-modal-shortcuts.png' },
  { name: '09-overlay-scene-map.png' },
  { name: '10-viewport-with-character.png' },
  { name: '11-viewport-without-character.png' },
  { name: '12-theme-dark.png' },
  { name: '13-theme-navy.png' },
  { name: '14-theme-midnight.png' },
  { name: '15-theme-ocean.png' },
  { name: '16-theme-forest.png' },
  { name: '17-theme-purple.png' },
  { name: '18-timeline-strips.png' },
  { name: '19-timeline-graph.png' },
  { name: '20-timeline-keys.png' },
  { name: '21-left-outliner.png' },
  { name: '22-right-library.png' },
];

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
    executablePath: fs.existsSync(CHROMIUM_EXEC) ? CHROMIUM_EXEC : undefined,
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

async function selectWorkspace(page: Page, ws: 'SETUP' | 'ANIMATE' | 'BROWSE' | 'SCENE'): Promise<void> {
  await page.getByTestId(`step-${ws.toLowerCase()}`).click();
  await settleFrames(page, 3);
}

async function captureAll(outDir: string): Promise<void> {
  fs.mkdirSync(outDir, { recursive: true });
  const { browser, page } = await openFreshPage();
  try {
    // 1..4 Workspaces
    await selectWorkspace(page, 'SETUP');
    await snap(page, outDir, '01-workspace-setup.png');

    await selectWorkspace(page, 'ANIMATE');
    await snap(page, outDir, '02-workspace-animate.png');

    await selectWorkspace(page, 'BROWSE');
    await snap(page, outDir, '03-workspace-browse.png');

    await selectWorkspace(page, 'SCENE');
    await snap(page, outDir, '04-workspace-scene.png');

    // 5. Preferences Modal
    await selectWorkspace(page, 'ANIMATE');
    await page.getByTestId('header-preferences').click();
    await snap(page, outDir, '05-modal-preferences.png');
    await page.locator('.fixed.inset-0.z-50 button').first().click();
    await settleFrames(page, 2);

    // 6. Materials Modal (opened from SETUP > Character > Materials button)
    await selectWorkspace(page, 'SETUP');
    await page.getByTestId('setup-materials-button').click();
    await snap(page, outDir, '06-modal-materials.png');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await settleFrames(page, 2);

    // 7. New Animation Modal (opened via header tools menu)
    await page.getByTestId('header-more-tools').click();
    await page.getByTestId('menu-new-animation').click();
    await snap(page, outDir, '07-modal-new-animation.png');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await settleFrames(page, 2);

    // 8. Shortcuts Modal (opened via header tools menu)
    await page.getByTestId('header-more-tools').click();
    await page.getByTestId('menu-shortcuts').click();
    await snap(page, outDir, '08-modal-shortcuts.png');
    await page.locator('.fixed.inset-0.z-50 button').first().click();
    await settleFrames(page, 2);

    // 9. Scene 2D Map Overlay (opened from SCENE > Scene > Map, closed via portal button)
    await selectWorkspace(page, 'SCENE');
    await page.getByTestId('stage-tab-scene').click();
    await settleFrames(page, 2);
    await page.getByTestId('stage-map-button').click();
    await snap(page, outDir, '09-overlay-scene-map.png');
    await page.getByTestId('scene-map-close').click();
    await settleFrames(page, 2);

    // 10. Viewport with character (ANIMATE + collapsed timeline)
    await selectWorkspace(page, 'ANIMATE');
    const collapseBtn = page.locator('[data-testid="timeline-toggle-expand"][aria-label="Recolher timeline"]');
    if ((await collapseBtn.count()) > 0) {
      await collapseBtn.click();
      await settleFrames(page, 2);
    }
    await snap(page, outDir, '10-viewport-with-character.png');

    // 11. Viewport without character (hide rig controls + clear bone selection + right-drag pan out of frame)
    await page.getByTestId('viewport-show-menu').click();
    await page.getByTestId('show-flag-rigControls').click();
    await page.getByTestId('viewport-show-menu').click();
    const clearSelBtn = page.getByTestId('viewport-clear-selection');
    if ((await clearSelBtn.count()) > 0) {
      await clearSelBtn.click();
      await settleFrames(page, 2);
    }
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.move(700, 420);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(1350, 420, { steps: 12 });
      await page.mouse.up({ button: 'right' });
      await settleFrames(page, 2);
    }
    await snap(page, outDir, '11-viewport-without-character.png');

    // Reload clean page for deterministic 6-theme captures
  } finally {
    await browser.close();
  }

  const themeSession = await openFreshPage();
  try {
    const themes = ['dark', 'navy', 'midnight', 'ocean', 'forest', 'purple'] as const;
    for (let i = 0; i < themes.length; i += 1) {
      const theme = themes[i];
      await themeSession.page.getByTestId('header-preferences').click();
      await themeSession.page.getByRole('button', { name: theme, exact: true }).click();
      await themeSession.page.locator('.fixed.inset-0.z-50 button').first().click();
      await snap(themeSession.page, outDir, `${12 + i}-theme-${theme}.png`);
    }
  } finally {
    await themeSession.browser.close();
  }

  // Reload clean page for deterministic expanded timeline, outliner & library captures
  const dockSession = await openFreshPage();
  try {
    await selectWorkspace(dockSession.page, 'ANIMATE');
    // 21. Left Outliner tab
    const outlinerBtn = dockSession.page.getByTestId('left-tab-outliner');
    if ((await outlinerBtn.count()) > 0) {
      await outlinerBtn.click();
      await settleFrames(dockSession.page, 2);
    }
    await snap(dockSession.page, outDir, '21-left-outliner.png');

    // 22. Right Library tab
    await dockSession.page.getByTestId('right-tab-library').click();
    await settleFrames(dockSession.page, 2);
    await snap(dockSession.page, outDir, '22-right-library.png');

    // 18..20 Expanded Timeline: Pro -> Strips, Graph, Keys
    await dockSession.page.getByTestId('timeline-mode-pro').click();
    await settleFrames(dockSession.page, 2);
    await dockSession.page.getByTestId('timeline-view-strips').click();
    await snap(dockSession.page, outDir, '18-timeline-strips.png');

    await dockSession.page.getByTestId('timeline-view-graph').click();
    await snap(dockSession.page, outDir, '19-timeline-graph.png');

    await dockSession.page.getByTestId('timeline-view-keys').click();
    await snap(dockSession.page, outDir, '20-timeline-keys.png');
  } finally {
    await dockSession.browser.close();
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

  if (mode === 'capture') {
    const outDir = path.resolve(args[1] ?? SNAPSHOT_DIR);
    await captureAll(outDir);
    console.log(`Captured ${ALL_CAPTURES.length} screenshots to ${outDir}`);
    return;
  }

  if (mode === 'compare') {
    const dirA = path.resolve(args[1] ?? SNAPSHOT_DIR);
    const dirB = path.resolve(args[2] ?? '/tmp/visual-baseline-check');
    const diffDir = path.resolve(args[3] ?? '/tmp/visual-baseline-diff');
    const ok = compareDirs(dirA, dirB, diffDir);
    if (!ok) {
      process.exitCode = 1;
    }
    return;
  }

  if (mode === 'verify-repeatability') {
    const run1 = path.resolve('/tmp/visual-baseline-run1');
    const run2 = path.resolve('/tmp/visual-baseline-run2');
    const diffDir = path.resolve('/tmp/visual-baseline-diff');
    fs.rmSync(run1, { recursive: true, force: true });
    fs.rmSync(run2, { recursive: true, force: true });
    fs.rmSync(diffDir, { recursive: true, force: true });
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
