import type { Generation3DProvider, GeneratedMeshPayload } from './types';
import { imageToReliefGeometry, decimateMeshBuffers, autoBoxUv, segmentMeshIntoParts } from './meshProcessing';
import { useSettingsStore } from '../../store/settingsStore';
import { parseGlbBuffer } from '../../lib/gltfImporter';
import { workerAuthHeaders } from '../../lib/workerAuth';

export const GeminiReliefProvider: Generation3DProvider = {
  id: 'gemini-relief',
  name: 'Gemini Relief (Embutido — Relevo 2.5D)',
  capabilities: {
    textTo3D: true,
    imageTo3D: true,
    multiView: true,
    retopology: true,
    autoUV: true,
    segmentParts: true,
    animate: true,
  },

  async textTo3D(prompt, opts) {
    opts?.onProgress?.(15);
    const resp = await fetch('/api/llm/image', {
      method: 'POST',
      signal: opts?.signal,
      headers: workerAuthHeaders(),
      body: JSON.stringify({
        prompt: `Single isolated 3D object studio render centered on a clean flat light gray background, clear silhouette, front three-quarter view: ${prompt}`,
        model: useSettingsStore.getState().llm.imageModel,
        aspectRatio: '1:1',
      }),
    });
    const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
    if (!resp.ok || !data.imageDataUrl) {
      throw new Error(data.error || 'Falha ao gerar imagem base no Gemini');
    }

    opts?.onProgress?.(65);
    const mesh = await imageToReliefGeometry(data.imageDataUrl, 44, 0.42);
    opts?.onProgress?.(100);
    return {
      name: prompt.trim().split(/\s+/).slice(0, 3).join('_') || 'Gemini_Relief',
      positions: mesh.positions,
      indices: mesh.indices,
      uvs: mesh.uvs,
      textureDataUrl: data.imageDataUrl,
      note: 'Aproximação 2.5D gerada a partir de imagem Gemini + mapa de profundidade por luminância/silhueta.',
    };
  },

  async imageTo3D(images, opts) {
    if (!images.length) throw new Error('Envie pelo menos 1 imagem.');
    opts?.onProgress?.(25);
    const primary = images[0];
    const depthBoost = Math.min(0.65, 0.38 + (images.length - 1) * 0.04);
    const mesh = await imageToReliefGeometry(primary, 48, depthBoost);
    opts?.onProgress?.(100);
    return {
      name: opts?.prompt?.trim().split(/\s+/).slice(0, 3).join('_') || 'Relief_From_Image',
      positions: mesh.positions,
      indices: mesh.indices,
      uvs: mesh.uvs,
      textureDataUrl: primary,
      note: `Aproximação 2.5D (${images.length} referência(s) analisada(s)).`,
    };
  },

  async retopology(positions, indices, ratio) {
    return decimateMeshBuffers(positions, indices, ratio);
  },

  async autoUV(positions) {
    return autoBoxUv(positions);
  },

  async segmentParts(positions, indices) {
    return segmentMeshIntoParts(positions, indices);
  },

  async animate(preset) {
    if (preset === 'bounce') return { rotDeltaY: 0, posDeltaY: 0.45 };
    if (preset === 'turntable') return { rotDeltaY: Math.PI / 2, posDeltaY: 0 };
    return { rotDeltaY: 0.25, posDeltaY: 0.1 };
  },
};

export function createCustomHttp3DProvider(endpointUrl: string, authHeader: string): Generation3DProvider {
  const cleanUrl = endpointUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authHeader.trim()) {
    headers.Authorization = authHeader.trim();
  }

  const runRemoteJob = async (
    body: Record<string, unknown>,
    opts?: { onProgress?: (p: number) => void; signal?: AbortSignal }
  ): Promise<GeneratedMeshPayload> => {
    if (!cleanUrl) throw new Error('Informe a URL do endpoint HTTP 3D.');
    opts?.onProgress?.(10);
    const startResp = await fetch(cleanUrl, {
      method: 'POST',
      headers,
      signal: opts?.signal,
      body: JSON.stringify(body),
    });
    if (!startResp.ok) {
      throw new Error(`Endpoint 3D retornou HTTP ${startResp.status}`);
    }
    const { job_id } = (await startResp.json()) as { job_id: string };
    if (!job_id) throw new Error('Resposta sem job_id.');

    // Poll status
    let glbUrl = '';
    for (let i = 0; i < 60; i++) {
      if (opts?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await new Promise(r => setTimeout(r, 1500));
      const stResp = await fetch(`${cleanUrl}/${job_id}`, { headers, signal: opts?.signal });
      if (!stResp.ok) throw new Error(`Status HTTP ${stResp.status}`);
      const st = (await stResp.json()) as {
        state: 'queued' | 'running' | 'done' | 'failed';
        progress?: number;
        glb_url?: string;
        error?: string;
      };
      opts?.onProgress?.(st.progress ?? Math.min(90, 20 + i * 2));
      if (st.state === 'failed') throw new Error(st.error || 'Falha no job remoto');
      if (st.state === 'done' && st.glb_url) {
        glbUrl = st.glb_url;
        break;
      }
    }

    if (!glbUrl) throw new Error('Tempo limite excedido aguardando GLB remoto.');
    const glbBuf = await (await fetch(glbUrl, { signal: opts?.signal })).arrayBuffer();
    const parts = await parseGlbBuffer(glbBuf, 'Remote_3D_Asset');
    if (parts.length === 0) throw new Error('GLB remoto não contém malha.');
    const first = parts[0];
    opts?.onProgress?.(100);

    return {
      name: first.name || 'Remote_3D_Asset',
      positions: first.positions,
      indices: first.indices,
      uvs: first.uvs,
      textureDataUrl: first.bakedAlbedoDataUrl,
    };
  };

  return {
    id: 'custom-http',
    name: 'Endpoint HTTP Customizado (BYO)',
    capabilities: {
      textTo3D: true,
      imageTo3D: true,
      multiView: true,
      retopology: false,
      autoUV: false,
      segmentParts: false,
      animate: false,
    },
    textTo3D: (prompt, opts) => runRemoteJob({ prompt }, opts),
    imageTo3D: (images, opts) => runRemoteJob({ images, prompt: opts?.prompt }, opts),
  };
}
