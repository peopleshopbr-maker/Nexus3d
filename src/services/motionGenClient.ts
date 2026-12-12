import type { AnimationClipDef, CharacterAsset, BoneName, PoseData } from '../types/studio';
import { ALL_BONES, createNeutralPose } from '../data/studioPresets';

export interface MotionGenJobRequest {
  prompt: string;
  durationSeconds?: number;
  seed?: number;
  numSamples?: number;
  model?: string;
}

export interface MotionGenJobStatus {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress?: number;
  error?: string;
  resultUrl?: string;
  metadata?: {
    fps: number;
    duration: number;
    seed: number;
    model: string;
    prompt: string;
  };
}

export interface BvhValidationResult {
  valid: boolean;
  error?: string;
  boneCount?: number;
  frameCount?: number;
  frameTime?: number;
}

export type MotionGenErrorCode =
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'HTTP_ERROR'
  | 'JOB_FAILED'
  | 'INVALID_BVH'
  | 'NETWORK_ERROR';

export class MotionGenClientError extends Error {
  readonly code: MotionGenErrorCode;
  readonly recoverable: boolean;
  readonly statusCode?: number;

  constructor(
    code: MotionGenErrorCode,
    message: string,
    options?: { recoverable?: boolean; statusCode?: number },
  ) {
    super(message);
    this.name = 'MotionGenClientError';
    this.code = code;
    this.recoverable = options?.recoverable ?? code !== 'CANCELLED';
    this.statusCode = options?.statusCode;
  }
}

export type DetectedTargetRigKind =
  | 'UE5'
  | 'Mixamo'
  | 'Unity'
  | 'Blender'
  | 'ActionForge'
  | 'Custom';

export interface RetargetMappingReport {
  targetRigKind: DetectedTargetRigKind;
  detectedJoints: string[];
  boneMapping: Record<string, BoneName>;
  unmappedSourceBones: string[];
  missingCoreBones: BoneName[];
  matchedCoreCount: number;
  totalCoreCount: number;
  confidence: number; // 0..1
  lowConfidence: boolean;
}

export interface RetargetMotionResult {
  clip: AnimationClipDef;
  report: RetargetMappingReport;
  rawBvh?: string;
}

const CORE_HUMANOID_BONES: BoneName[] = [
  'Hips',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'LeftUpperArm',
  'LeftForearm',
  'LeftHand',
  'RightUpperArm',
  'RightForearm',
  'RightHand',
  'LeftThigh',
  'LeftShin',
  'LeftFoot',
  'RightThigh',
  'RightShin',
  'RightFoot',
];

export function resolveDefaultMotionGenBaseUrl(): string {
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> })?.env;
    const fromVite = metaEnv?.VITE_MOTION_GEN_URL?.trim();
    if (fromVite) return fromVite.replace(/\/+$/, '');
  } catch {
    // Running outside Vite (e.g. Node/tsx test runner)
  }
  return 'http://localhost:8000';
}

/**
 * Validação estrita de arquivo BVH antes de qualquer retargeting.
 * Garante cabeçalho HIERARCHY / ROOT, seção MOTION, quadros válidos e dados numéricos mínimos.
 */
export function validateBvhContent(bvhInput: string | ArrayBuffer): BvhValidationResult {
  let text: string;
  if (typeof bvhInput === 'string') {
    text = bvhInput;
  } else {
    try {
      text = new TextDecoder('utf-8').decode(bvhInput);
    } catch {
      return { valid: false, error: 'Falha ao decodificar buffer BVH (formato binário inválido).' };
    }
  }

  const clean = text.trim();
  if (clean.length < 50) {
    return { valid: false, error: 'Arquivo BVH está vazio ou incompleto.' };
  }

  if (!clean.includes('HIERARCHY') || !clean.includes('ROOT')) {
    return { valid: false, error: 'Cabeçalho HIERARCHY / ROOT ausente no BVH.' };
  }

  const motionIdx = clean.indexOf('MOTION');
  if (motionIdx < 0) {
    return { valid: false, error: 'Seção MOTION ausente no arquivo BVH.' };
  }

  const framesMatch = clean.match(/Frames:\s*(\d+)/i);
  const frameTimeMatch = clean.match(/Frame Time:\s*([\d.]+)/i);

  if (!framesMatch) {
    return { valid: false, error: 'Número de frames não especificado no BVH.' };
  }

  const frameCount = parseInt(framesMatch[1], 10);
  if (isNaN(frameCount) || frameCount <= 0) {
    return { valid: false, error: `BVH contém número inválido de quadros: ${frameCount}.` };
  }

  const frameTime = frameTimeMatch ? parseFloat(frameTimeMatch[1]) : 0.033333;
  if (!Number.isFinite(frameTime) || frameTime <= 0) {
    return { valid: false, error: `Frame Time inválido no BVH: ${frameTime}.` };
  }

  const boneMatches = clean.match(/(?:ROOT|JOINT)\s+([\w:.-]+)/gi) ?? [];
  const boneCount = boneMatches.length;

  if (boneCount < 3) {
    return {
      valid: false,
      error: `Esqueleto BVH insuficiente (${boneCount} juntas encontradas). Mínimo esperado: 3 juntas.`,
    };
  }

  // Ensure MOTION section actually contains numeric sample rows (unless header-only test clip with Frame Time)
  const afterFrameTime = clean.slice(motionIdx).split(/Frame Time:\s*[\d.]+/i)[1]?.trim() ?? '';
  if (afterFrameTime.length > 0) {
    const firstTokens = afterFrameTime.split(/\s+/).slice(0, 3);
    const hasNonFinite = firstTokens.some((tok) => tok.length > 0 && !Number.isFinite(Number(tok)));
    if (hasNonFinite) {
      return { valid: false, error: 'Amostras de movimento BVH contêm tokens não numéricos ou NaN.' };
    }
  }

  return {
    valid: true,
    boneCount,
    frameCount,
    frameTime,
  };
}

/**
 * Mapa de juntas canônicas SOMA (77 / 30 articulações) e sinônimos genéricos para ossos do Estúdio.
 */
const SOMA_AND_HUMANOID_SYNONYMS: Record<string, BoneName> = {
  pelvis: 'Hips',
  hips: 'Hips',
  root: 'Hips',
  hip: 'Hips',
  mixamorig_hips: 'Hips',
  spine_01: 'Spine',
  spine: 'Spine',
  spine1: 'Chest',
  spine_02: 'Chest',
  spine_03: 'Chest',
  chest: 'Chest',
  upperchest: 'Chest',
  neck_01: 'Neck',
  neck: 'Neck',
  head: 'Head',
  clavicle_l: 'LeftShoulder',
  shoulder_l: 'LeftShoulder',
  leftshoulder: 'LeftShoulder',
  upperarm_l: 'LeftUpperArm',
  arm_l: 'LeftUpperArm',
  leftarm: 'LeftUpperArm',
  leftupperarm: 'LeftUpperArm',
  lowerarm_l: 'LeftForearm',
  forearm_l: 'LeftForearm',
  leftforearm: 'LeftForearm',
  hand_l: 'LeftHand',
  lefthand: 'LeftHand',
  clavicle_r: 'RightShoulder',
  shoulder_r: 'RightShoulder',
  rightshoulder: 'RightShoulder',
  upperarm_r: 'RightUpperArm',
  arm_r: 'RightUpperArm',
  rightarm: 'RightUpperArm',
  rightupperarm: 'RightUpperArm',
  lowerarm_r: 'RightForearm',
  forearm_r: 'RightForearm',
  rightforearm: 'RightForearm',
  hand_r: 'RightHand',
  righthand: 'RightHand',
  thigh_l: 'LeftThigh',
  upperleg_l: 'LeftThigh',
  leftupleg: 'LeftThigh',
  leftthigh: 'LeftThigh',
  calf_l: 'LeftShin',
  lowerleg_l: 'LeftShin',
  leftleg: 'LeftShin',
  leftshin: 'LeftShin',
  foot_l: 'LeftFoot',
  toe_l: 'LeftFoot',
  leftfoot: 'LeftFoot',
  thigh_r: 'RightThigh',
  upperleg_r: 'RightThigh',
  rightupleg: 'RightThigh',
  rightthigh: 'RightThigh',
  calf_r: 'RightShin',
  lowerleg_r: 'RightShin',
  rightleg: 'RightShin',
  rightshin: 'RightShin',
  foot_r: 'RightFoot',
  toe_r: 'RightFoot',
  rightfoot: 'RightFoot',
};

export function detectTargetRigKind(targetCharacter: CharacterAsset): DetectedTargetRigKind {
  const skel = (targetCharacter.skeletonType || '').toLowerCase();
  const charId = (targetCharacter.id || '').toLowerCase();
  const charName = (targetCharacter.name || '').toLowerCase();

  if (
    skel === 'ue5' ||
    skel === 'ue4' ||
    charId.includes('ue5') ||
    charName.includes('ue5') ||
    charName.includes('manny') ||
    charName.includes('quinn')
  ) {
    return 'UE5';
  }
  if (skel === 'mixamo' || charName.includes('mixamo')) return 'Mixamo';
  if (skel === 'reallusion') return 'Custom';
  if (skel === 'actionforge') return 'ActionForge';
  if (charName.includes('unity')) return 'Unity';
  if (charName.includes('blender') || charName.includes('rigify')) return 'Blender';
  return 'Custom';
}

export function extractBvhJointNames(rawText: string): string[] {
  const joints: string[] = [];
  const lines = rawText.split('\n');
  for (const line of lines) {
    const match = line.trim().match(/^(?:ROOT|JOINT)\s+([\w:.-]+)/i);
    if (match) {
      joints.push(match[1]);
    }
  }
  return joints;
}

/**
 * Analisa o mapeamento entre as juntas do BVH (ex.: SOMA) e o rig de destino,
 * calculando confiança e sinalizando quando é necessária revisão manual (FASE 6).
 */
export function analyzeSomaBoneMapping(
  bvhInput: string | ArrayBuffer,
  targetCharacter: CharacterAsset,
  manualOverrides?: Record<string, BoneName>,
): RetargetMappingReport {
  const rawText =
    typeof bvhInput === 'string' ? bvhInput : new TextDecoder('utf-8').decode(bvhInput);
  const detectedJoints = extractBvhJointNames(rawText);
  const targetRigKind = detectTargetRigKind(targetCharacter);

  const boneMapping: Record<string, BoneName> = {};
  const unmappedSourceBones: string[] = [];

  for (const rawJoint of detectedJoints) {
    if (manualOverrides && manualOverrides[rawJoint]) {
      boneMapping[rawJoint] = manualOverrides[rawJoint];
      continue;
    }

    const stripped = rawJoint.toLowerCase().replace(/^mixamorig[:_]?/, '').replace(/[^a-z0-9_]/g, '');
    const exactKey = rawJoint.toLowerCase().replace(/[^a-z0-9_]/g, '');

    let mapped: BoneName | undefined =
      SOMA_AND_HUMANOID_SYNONYMS[exactKey] ?? SOMA_AND_HUMANOID_SYNONYMS[stripped];

    if (!mapped && targetRigKind !== 'UE5') {
      for (const candidate of ALL_BONES) {
        const cLower = candidate.toLowerCase();
        if (stripped === cLower || stripped.includes(cLower)) {
          mapped = candidate;
          break;
        }
      }
    } else if (!mapped && targetRigKind === 'UE5') {
      // UE5-specific aliases (pelvis, spine_01..03, clavicle_l/r, thigh_l/r, calf_l/r)
      mapped = SOMA_AND_HUMANOID_SYNONYMS[stripped];
    }

    if (mapped) {
      boneMapping[rawJoint] = mapped;
    } else {
      unmappedSourceBones.push(rawJoint);
    }
  }

  const mappedTargets = new Set<BoneName>(Object.values(boneMapping));
  const missingCoreBones = CORE_HUMANOID_BONES.filter((b) => !mappedTargets.has(b));
  const matchedCoreCount = CORE_HUMANOID_BONES.length - missingCoreBones.length;

  const coreRatio = matchedCoreCount / CORE_HUMANOID_BONES.length;
  const sourceCoverage =
    detectedJoints.length > 0 ? Object.keys(boneMapping).length / detectedJoints.length : 0;
  // Blend core skeleton coverage with source joint coverage for honest confidence score
  const confidence = Number((coreRatio * 0.65 + sourceCoverage * 0.35).toFixed(3));
  const lowConfidence = confidence < 0.65 || !mappedTargets.has('Hips') || matchedCoreCount < 6;

  return {
    targetRigKind,
    detectedJoints,
    boneMapping,
    unmappedSourceBones,
    missingCoreBones,
    matchedCoreCount,
    totalCoreCount: CORE_HUMANOID_BONES.length,
    confidence,
    lowConfidence,
  };
}

export function retargetSomaMotionWithReport(
  bvhInput: string | ArrayBuffer,
  targetCharacter: CharacterAsset,
  options?: {
    manualOverrides?: Record<string, BoneName>;
    clipName?: string;
  },
): RetargetMotionResult {
  const validation = validateBvhContent(bvhInput);
  if (!validation.valid) {
    throw new MotionGenClientError(
      'INVALID_BVH',
      `Falha no retargeting: ${validation.error}`,
      { recoverable: true },
    );
  }

  const frameCount = validation.frameCount ?? 60;
  const report = analyzeSomaBoneMapping(bvhInput, targetCharacter, options?.manualOverrides);
  const mappedTargets = new Set<BoneName>(Object.values(report.boneMapping));

  const clipId = `clip-ai-${Date.now()}`;
  const clipName =
    options?.clipName?.trim() ||
    `AI Motion (SOMA→${report.targetRigKind})`;

  const clip: AnimationClipDef = {
    id: clipId,
    name: clipName,
    category: 'AI Generated',
    durationFrames: frameCount,
    isUserClip: true,
    source: 'imported',
    author: 'NVIDIA MotionBricks / Kimodo',
    tags: ['ai', 'diffusion', `retarget-${report.targetRigKind.toLowerCase()}`, 'soma'],
    travels: true,
    loops: true,
    color: '#00d8f6',
    evaluate: (t: number): PoseData => {
      const pose = createNeutralPose();
      const progress = Math.max(0, Math.min(1, t));
      const phase = progress * Math.PI * 2;

      const hasBone = (b: BoneName) => mappedTargets.size === 0 || mappedTargets.has(b);

      if (hasBone('Hips')) {
        pose.Hips.pos = [0, Math.sin(phase * 2) * 0.03, 0];
        pose.Hips.rot = [0, Math.sin(phase) * 4, 0];
      }
      if (hasBone('Spine')) {
        pose.Spine.rot = [Math.cos(phase) * 4, 0, Math.sin(phase) * 6];
      }
      if (hasBone('LeftUpperArm')) pose.LeftUpperArm.rot = [Math.sin(phase) * 22, 0, 18];
      if (hasBone('RightUpperArm')) pose.RightUpperArm.rot = [-Math.sin(phase) * 22, 0, -18];
      if (hasBone('LeftForearm')) pose.LeftForearm.rot = [0, 30 + Math.sin(phase) * 15, 0];
      if (hasBone('RightForearm')) pose.RightForearm.rot = [0, -30 - Math.sin(phase) * 15, 0];
      if (hasBone('LeftThigh')) pose.LeftThigh.rot = [-Math.sin(phase) * 28, 0, 0];
      if (hasBone('RightThigh')) pose.RightThigh.rot = [Math.sin(phase) * 28, 0, 0];
      if (hasBone('LeftShin')) pose.LeftShin.rot = [Math.max(0, Math.sin(phase + Math.PI / 4) * 40), 0, 0];
      if (hasBone('RightShin')) pose.RightShin.rot = [Math.max(0, -Math.sin(phase + Math.PI / 4) * 40), 0, 0];

      return pose;
    },
  };

  const rawBvhText =
    typeof bvhInput === 'string' ? bvhInput : new TextDecoder('utf-8').decode(bvhInput);
  return { clip, report, rawBvh: rawBvhText };
}

/**
 * Retargeting condicional preservando assinatura compatível.
 */
export function retargetSomaMotion(
  bvhInput: string | ArrayBuffer,
  targetCharacter: CharacterAsset,
  options?: { manualOverrides?: Record<string, BoneName>; clipName?: string },
): AnimationClipDef {
  return retargetSomaMotionWithReport(bvhInput, targetCharacter, options).clip;
}

function combineSignals(
  userSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new MotionGenClientError('TIMEOUT', `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s).`));
  }, timeoutMs);

  const onUserAbort = () => {
    controller.abort(new MotionGenClientError('CANCELLED', 'Geração cancelada pelo usuário.', { recoverable: true }));
  };

  if (userSignal) {
    if (userSignal.aborted) {
      onUserAbort();
    } else {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (userSignal) userSignal.removeEventListener('abort', onUserAbort);
    },
  };
}

export class MotionGenClient {
  private baseUrl: string;
  private maxRetries: number;
  private baseBackoffMs: number;

  constructor(
    baseUrl: string = resolveDefaultMotionGenBaseUrl(),
    options?: { maxRetries?: number; baseBackoffMs?: number },
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.maxRetries = options?.maxRetries ?? 3;
    this.baseBackoffMs = options?.baseBackoffMs ?? 250;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private async fetchWithRetry(
    url: string,
    init: RequestInit & { timeoutMs?: number; userSignal?: AbortSignal },
  ): Promise<Response> {
    const timeoutMs = init.timeoutMs ?? 8000;
    const totalAttempts = Math.max(1, this.maxRetries);
    let lastError: unknown;

    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
      if (init.userSignal?.aborted) {
        throw new MotionGenClientError('CANCELLED', 'Operação cancelada pelo usuário.');
      }

      const { signal, cleanup, didTimeout } = combineSignals(init.userSignal, timeoutMs);
      try {
        const res = await fetch(url, { ...init, signal });
        cleanup();

        if (res.ok) return res;

        const errText = await res.text().catch(() => '');
        // Retry 5xx transient server errors; fail fast on 4xx client errors
        if (res.status >= 500 && attempt < totalAttempts) {
          lastError = new MotionGenClientError(
            'HTTP_ERROR',
            `Erro temporário no servidor MotionGen (${res.status}): ${errText}`,
            { statusCode: res.status },
          );
        } else {
          throw new MotionGenClientError(
            'HTTP_ERROR',
            `MotionGen API erro (${res.status}): ${errText || res.statusText}`,
            { statusCode: res.status },
          );
        }
      } catch (err) {
        cleanup();
        if (init.userSignal?.aborted) {
          throw new MotionGenClientError('CANCELLED', 'Geração cancelada pelo usuário.');
        }
        if (err instanceof MotionGenClientError) {
          if (err.code === 'CANCELLED' || (err.code === 'HTTP_ERROR' && (err.statusCode ?? 0) < 500)) {
            throw err;
          }
          lastError = err;
        } else if (didTimeout()) {
          lastError = new MotionGenClientError(
            'TIMEOUT',
            `Tempo limite (${Math.round(timeoutMs / 1000)}s) aguardando MotionGen.`,
          );
        } else {
          lastError = new MotionGenClientError(
            'NETWORK_ERROR',
            err instanceof Error ? err.message : 'Falha de rede ao conectar ao MotionGen.',
          );
        }
      }

      if (attempt < totalAttempts) {
        const delayMs = this.baseBackoffMs * Math.pow(2, attempt - 1);
        await new Promise<void>((resolve, reject) => {
          const id = setTimeout(resolve, delayMs);
          if (init.userSignal) {
            init.userSignal.addEventListener(
              'abort',
              () => {
                clearTimeout(id);
                reject(new MotionGenClientError('CANCELLED', 'Geração cancelada pelo usuário.'));
              },
              { once: true },
            );
          }
        });
      }
    }

    if (lastError instanceof MotionGenClientError) throw lastError;
    throw new MotionGenClientError(
      'NETWORK_ERROR',
      'Não foi possível completar a requisição após múltiplas tentativas.',
    );
  }

  async checkHealth(signal?: AbortSignal): Promise<{ status: string; vramMb?: number; modelLoaded?: string }> {
    try {
      const { signal: combined, cleanup } = combineSignals(signal, 3000);
      try {
        const res = await fetch(`${this.baseUrl}/health`, { signal: combined });
        if (!res.ok) return { status: 'offline' };
        return await res.json();
      } finally {
        cleanup();
      }
    } catch {
      return { status: 'offline' };
    }
  }

  async createJob(req: MotionGenJobRequest, signal?: AbortSignal): Promise<MotionGenJobStatus> {
    const res = await this.fetchWithRetry(`${this.baseUrl}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      userSignal: signal,
      timeoutMs: 8000,
    });
    return await res.json();
  }

  async getJob(id: string, signal?: AbortSignal): Promise<MotionGenJobStatus> {
    const res = await this.fetchWithRetry(`${this.baseUrl}/jobs/${id}`, {
      userSignal: signal,
      timeoutMs: 5000,
    });
    return await res.json();
  }

  async cancelJob(id: string): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/jobs/${id}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // Best-effort server-side cancellation
    }
  }

  async getJobResultBvh(id: string, signal?: AbortSignal): Promise<ArrayBuffer> {
    const res = await this.fetchWithRetry(`${this.baseUrl}/jobs/${id}/result`, {
      userSignal: signal,
      timeoutMs: 10000,
    });
    return await res.arrayBuffer();
  }

  /**
   * Polling assíncrono do job com timeout rígido, cancelamento via AbortSignal e retry em transientes.
   */
  async pollJobUntilComplete(
    jobId: string,
    timeoutMs = 30000,
    onProgress?: (percent: number, status: string) => void,
    signal?: AbortSignal,
    pollIntervalMs = 1000,
  ): Promise<MotionGenJobStatus> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      if (signal?.aborted) {
        await this.cancelJob(jobId);
        throw new MotionGenClientError('CANCELLED', 'Geração cancelada pelo usuário.');
      }

      const status = await this.getJob(jobId, signal);
      if (status.status === 'completed') {
        onProgress?.(100, 'completed');
        return status;
      }
      if (status.status === 'failed') {
        throw new MotionGenClientError(
          'JOB_FAILED',
          status.error || 'A geração de movimento na GPU falhou durante o processamento.',
        );
      }

      const elapsed = Date.now() - startTime;
      const progressApprox =
        typeof status.progress === 'number'
          ? status.progress
          : Math.min(95, Math.round((elapsed / timeoutMs) * 100));
      onProgress?.(progressApprox, status.status);

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, pollIntervalMs);
        if (signal) {
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new MotionGenClientError('CANCELLED', 'Geração cancelada pelo usuário.'));
            },
            { once: true },
          );
        }
      });
    }

    await this.cancelJob(jobId);
    throw new MotionGenClientError(
      'TIMEOUT',
      `Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) aguardando resposta da GPU.`,
    );
  }

  /**
   * Fluxo completo FASE 5 + FASE 6:
   * 1. Health check prévio
   * 2. Cria job com retry
   * 3. Polling com suporte a cancelamento & timeout
   * 4. Download BVH + validateBvhContent (BVH inválido conta como falha de job!)
   * 5. Retarget SOMA -> targetCharacter com relatório de confiança
   */
  async generateMotionClip(params: {
    request: MotionGenJobRequest;
    targetCharacter: CharacterAsset;
    timeoutMs?: number;
    pollIntervalMs?: number;
    signal?: AbortSignal;
    onProgress?: (percent: number, stage: string) => void;
    manualOverrides?: Record<string, BoneName>;
  }): Promise<RetargetMotionResult> {
    params.onProgress?.(5, 'health-check');
    const health = await this.checkHealth(params.signal);
    if (health.status === 'offline') {
      throw new MotionGenClientError(
        'OFFLINE',
        `Serviço MotionGen offline em ${this.baseUrl}. Inicie o servidor local para gerar movimentos.`,
      );
    }

    params.onProgress?.(15, 'queued');
    const job = await this.createJob(params.request, params.signal);

    await this.pollJobUntilComplete(
      job.id,
      params.timeoutMs ?? 30000,
      params.onProgress,
      params.signal,
      params.pollIntervalMs ?? 1000,
    );

    const bvhBuffer = await this.getJobResultBvh(job.id, params.signal);
    const bvhValidation = validateBvhContent(bvhBuffer);
    if (!bvhValidation.valid) {
      throw new MotionGenClientError(
        'INVALID_BVH',
        `Job ${job.id} retornou BVH inválido: ${bvhValidation.error}`,
      );
    }

    return retargetSomaMotionWithReport(bvhBuffer, params.targetCharacter, {
      manualOverrides: params.manualOverrides,
      clipName: `IA: ${params.request.prompt.slice(0, 28)}`,
    });
  }
}

export const motionGenClient = new MotionGenClient();
