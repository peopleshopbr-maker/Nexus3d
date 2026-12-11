import React, { useState, useRef } from 'react';
import {
  Wand2,
  Upload,
  Trash2,
  RotateCcw,
  X,
  Scissors,
  Grid,
  Play,
  Layers,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useProjectStore, getActiveScene, makeUuid } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { GeminiReliefProvider, createCustomHttp3DProvider } from './providers';
import { buildBufferGeometryFromSpec } from '../../lib/threeMeshBuilder';
import { decimateMeshBuffers, autoBoxUv, segmentMeshIntoParts } from './meshProcessing';
import { Modal, Button, ProgressBar, Select, Slider } from '../../components/ui';

const abortMap = new Map<string, AbortController>();

export const GenerationModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const project = useProjectStore(s => s.project);
  const scene = getActiveScene(project);
  const selectedId = useProjectStore(s => s.selectedId);
  const jobs = useProjectStore(s => s.jobs);

  const addJob = useProjectStore(s => s.addJob);
  const updateJob = useProjectStore(s => s.updateJob);
  const clearFinishedJobs = useProjectStore(s => s.clearFinishedJobs);
  const addCustomMeshObject = useProjectStore(s => s.addCustomMeshObject);
  const addMoodboardNode = useProjectStore(s => s.addMoodboardNode);
  const addAsset = useProjectStore(s => s.addAsset);
  const mutateActiveScene = useProjectStore(s => s.mutateActiveScene);
  const pushToast = useProjectStore(s => s.pushToast);

  const llm = useSettingsStore(s => s.llm);
  const setLlmModels = useSettingsStore(s => s.setLlmModels);

  const [tab, setTab] = useState<'gen' | 'tools' | 'jobs'>('gen');
  const [providerId, setProviderId] = useState<'gemini-relief' | 'custom-http'>('gemini-relief');
  const [prompt, setPrompt] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [retopoRatio, setRetopoRatio] = useState(0.5);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeObj = selectedId ? scene.objects[selectedId] : undefined;

  const handleUploadImages = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .slice(0, Math.max(0, 8 - images.length))
      .forEach(f => {
        const reader = new FileReader();
        reader.onload = () => {
          const url = String(reader.result || '');
          if (url) setImages(prev => [...prev.slice(0, 7), url]);
        };
        reader.readAsDataURL(f);
      });
  };

  const runGeneration = async (retryPrompt?: string, retryImages?: string[]) => {
    const p = (retryPrompt ?? prompt).trim();
    const imgs = retryImages ?? images;
    if (!p && imgs.length === 0) {
      pushToast('warn', 'Informe um prompt ou imagem', 'Descreva o modelo 3D ou envie até 8 ângulos.');
      return;
    }

    const jobId = `job_${makeUuid().slice(0, 8)}`;
    const controller = new AbortController();
    abortMap.set(jobId, controller);

    addJob({
      id: jobId,
      title: p ? `3D: ${p.slice(0, 28)}` : `Image→3D (${imgs.length} vistas)`,
      kind: imgs.length > 0 ? 'image-to-3d' : 'text-to-3d',
      providerId,
      status: 'running',
      progress: 5,
      createdAt: new Date().toLocaleTimeString(),
    });
    setTab('jobs');

    try {
      const provider =
        providerId === 'custom-http'
          ? createCustomHttp3DProvider(llm.custom3DEndpointUrl || '', llm.custom3DAuthHeader || '')
          : GeminiReliefProvider;

      const payload =
        imgs.length > 0
          ? await provider.imageTo3D!(imgs, {
              prompt: p,
              signal: controller.signal,
              onProgress: progress => updateJob(jobId, { progress }),
            })
          : await provider.textTo3D!(p, {
              signal: controller.signal,
              onProgress: progress => updateJob(jobId, { progress }),
            });

      const created = addCustomMeshObject(payload);
      addMoodboardNode({
        id: `mb_${makeUuid().slice(0, 6)}`,
        kind: 'asset3d',
        x: 120 + Math.random() * 200,
        y: 280 + Math.random() * 140,
        w: 220,
        h: 180,
        title: created.name,
        imageUrl: payload.textureDataUrl,
        objectId: created.id,
      });
      addAsset({
        id: `asset_${makeUuid().slice(0, 6)}`,
        name: created.name,
        kind: 'glb',
        tags: ['gerado-3d', providerId],
        description: payload.note || p || 'Gerado via imagem',
        thumbnailUrl: payload.textureDataUrl,
        geometryPayload: created.geometry,
        createdAt: new Date().toISOString(),
      });

      updateJob(jobId, { status: 'done', progress: 100, resultObjectId: created.id });
      pushToast('success', 'Modelo 3D criado', `${created.name} adicionado à Cena e ao Moodboard.`);
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const message = err instanceof Error ? err.message : String(err);
      updateJob(jobId, {
        status: isAbort ? 'cancelled' : 'failed',
        error: isAbort ? 'Cancelado pelo usuário' : message,
      });
      if (!isAbort) pushToast('error', 'Falha na Geração 3D', message);
    } finally {
      abortMap.delete(jobId);
    }
  };

  const applyRetopology = () => {
    if (!activeObj || activeObj.type !== 'MESH') return;
    const geo = buildBufferGeometryFromSpec(activeObj);
    const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
    const idxAttr = geo.getIndex();
    const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();

    const decimated = decimateMeshBuffers(pos, idx, retopoRatio);
    mutateActiveScene(
      sc => {
        const o = sc.objects[activeObj.id];
        if (!o) return false;
        o.geometry = {
          kind: 'custom',
          customPositions: decimated.positions,
          indices: decimated.indices,
          uvs: decimated.uvs,
        };
      },
      { label: `Retopologia (${Math.round(retopoRatio * 100)}%)` }
    );
    pushToast(
      'success',
      'Retopologia aplicada',
      `${Math.round(pos.length / 3)} → ${Math.round(decimated.positions.length / 3)} vértices.`
    );
  };

  const applyAutoUv = () => {
    if (!activeObj || activeObj.type !== 'MESH') return;
    const geo = buildBufferGeometryFromSpec(activeObj);
    const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
    const idxAttr = geo.getIndex();
    const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();

    const uvs = autoBoxUv(pos);
    mutateActiveScene(
      sc => {
        const o = sc.objects[activeObj.id];
        if (!o) return false;
        o.geometry = {
          kind: 'custom',
          customPositions: pos,
          indices: idx,
          uvs,
        };
      },
      { label: 'Auto-UV (Projeção em Caixa)' }
    );
    pushToast('success', 'Auto-UV gerado', `UVs recalculados para ${activeObj.name}.`);
  };

  const applySegmentationBeta = () => {
    if (!activeObj || activeObj.type !== 'MESH') return;
    const geo = buildBufferGeometryFromSpec(activeObj);
    const pos = Array.from((geo.getAttribute('position')?.array as Float32Array) || []);
    const idxAttr = geo.getIndex();
    const idx = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
    geo.dispose();

    const parts = segmentMeshIntoParts(pos, idx);
    parts.forEach((part, idxPart) => {
      addCustomMeshObject({
        name: `${activeObj.name}_Part${idxPart + 1}`,
        positions: part.positions,
        indices: part.indices,
      });
    });
    pushToast('success', 'Segmentação (Beta)', `${parts.length} parte(s) gerada(s) na cena.`);
  };

  const applyRigAnimateBeta = (preset: 'turntable' | 'bounce') => {
    if (!activeObj) return;
    mutateActiveScene(
      sc => {
        const o = sc.objects[activeObj.id];
        if (!o) return false;
        if (preset === 'turntable') {
          o.transform.rot = [o.transform.rot[0], o.transform.rot[1] + Math.PI / 4, o.transform.rot[2]];
        } else {
          o.transform.pos = [o.transform.pos[0], o.transform.pos[1] + 0.35, o.transform.pos[2]];
        }
      },
      { label: `Auto-Rig/Anim (${preset} beta)` }
    );
    pushToast('info', 'Preset de Animação (Beta)', `Pose '${preset}' aplicada a ${activeObj.name}.`);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Geração 3D & Processamento de Malha"
      subtitle="Provedor plugável Gemini Relief (2.5D) + Endpoint HTTP customizado + Fila Global de Jobs"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Sub-tabs */}
        <div className="flex items-center gap-1 bg-[#0C0C0D] p-1 rounded-[8px] border border-[#414141]/45">
          {(
            [
              ['gen', 'Model Gen / Multi-view'],
              ['tools', 'Retopo / Auto-UV / Beta'],
              ['jobs', `Fila de Jobs (${jobs.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 py-1.5 rounded-[6px] font-medium cursor-pointer ${
                tab === id ? 'bg-[#4169E1] text-white' : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'gen' && (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">Provedor 3D</label>
              <Select
                className="w-full"
                value={providerId}
                onChange={v => setProviderId(v as 'gemini-relief' | 'custom-http')}
                options={[
                  { value: 'gemini-relief', label: 'Gemini Relief (Embutido — Relevo 2.5D aproximado)' },
                  { value: 'custom-http', label: 'Endpoint HTTP Customizado (Hunyuan3D / Tripo / Meshy BYO)' },
                ]}
              />
              {providerId === 'gemini-relief' && (
                <p className="text-[10px] text-[#E0A93B] mt-1">
                  Aviso transparente: sem backend dedicado, o Gemini Relief gera uma aproximação 2.5D por mapa de relevo/silhueta.
                </p>
              )}
            </div>

            {providerId === 'custom-http' && (
              <div className="p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-2">
                <input
                  type="text"
                  placeholder="URL POST (ex: https://meu-servidor-3d.com/v1/jobs)"
                  value={llm.custom3DEndpointUrl || ''}
                  onChange={e =>
                    useSettingsStore.setState(s => ({
                      llm: { ...s.llm, custom3DEndpointUrl: e.target.value },
                    }))
                  }
                  className="w-full h-7 px-2 rounded bg-[#161617] border border-[#414141]/60 font-mono text-[11px]"
                />
                <input
                  type="password"
                  placeholder="Authorization Header (ex: Bearer ...)"
                  value={llm.custom3DAuthHeader || ''}
                  onChange={e =>
                    useSettingsStore.setState(s => ({
                      llm: { ...s.llm, custom3DAuthHeader: e.target.value },
                    }))
                  }
                  className="w-full h-7 px-2 rounded bg-[#161617] border border-[#414141]/60 font-mono text-[11px]"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">Prompt 3D</label>
              <textarea
                rows={2}
                placeholder="Ex: Escudo medieval estilizado em bronze e esmeralda..."
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                className="w-full p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/60 text-xs focus:outline-none focus:border-[#4169E1]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#8A8A8A]">
                  Imagens de Entrada / Turnaround Multi-view ({images.length}/8)
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={e => handleUploadImages(e.target.files)}
                  className="hidden"
                />
                <Button size="xs" variant="secondary" onClick={() => fileRef.current?.click()} disabled={images.length >= 8}>
                  <Upload className="w-3 h-3" /> Enviar Ângulos
                </Button>
              </div>
              {images.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {images.map((src, i) => (
                    <div key={i} className="relative h-16 rounded-[6px] overflow-hidden border border-[#414141]/50">
                      <img src={src} alt={`Vista ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white hover:text-[#E5484D] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button variant="primary" className="w-full" onClick={() => runGeneration()}>
              <Wand2 className="w-3.5 h-3.5" /> Iniciar Job de Geração 3D
            </Button>
          </div>
        )}

        {tab === 'tools' && (
          <div className="space-y-3">
            {!activeObj || activeObj.type !== 'MESH' ? (
              <div className="text-center py-6 text-[#8A8A8A]">
                Selecione uma malha na Cena para usar ferramentas de Retopologia, Auto-UV e Segmentação.
              </div>
            ) : (
              <>
                <div className="p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 flex items-center justify-between">
                  <span>Malha alvo:</span>
                  <span className="font-mono text-[#4169E1]">{activeObj.name}</span>
                </div>

                <div className="p-3 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-2">
                  <Slider
                    label="Fator de Retopologia (Decimação JS)"
                    value={retopoRatio}
                    min={0.15}
                    max={0.95}
                    step={0.05}
                    onChange={setRetopoRatio}
                  />
                  <Button size="xs" variant="secondary" className="w-full" onClick={applyRetopology}>
                    <Layers className="w-3 h-3" /> Aplicar Retopologia
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant="secondary" onClick={applyAutoUv}>
                    <Grid className="w-3.5 h-3.5 text-[#4169E1]" /> Auto-UV (Box Unwrap)
                  </Button>
                  <Button size="sm" variant="secondary" onClick={applySegmentationBeta}>
                    <Scissors className="w-3.5 h-3.5 text-[#E0A93B]" /> Segmentar Partes (beta)
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => applyRigAnimateBeta('turntable')}>
                    <Play className="w-3.5 h-3.5 text-[#4169E1]" /> Animar Turntable (beta)
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => applyRigAnimateBeta('bounce')}>
                    <Play className="w-3.5 h-3.5 text-[#4169E1]" /> Animar Bounce (beta)
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'jobs' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[#8A8A8A]">Histórico de Execuções</span>
              <Button size="xs" variant="ghost" onClick={clearFinishedJobs}>
                <Trash2 className="w-3 h-3" /> Limpar Concluídos
              </Button>
            </div>
            {jobs.length === 0 ? (
              <div className="text-center py-6 text-[#5E5E5E]">Nenhum job enfileirado nesta sessão.</div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {jobs.map(job => (
                  <div
                    key={job.id}
                    className="p-2.5 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/45 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F2F2F2] truncate">{job.title}</span>
                      <div className="flex items-center gap-1.5">
                        {job.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-[#4169E1]" />}
                        {job.status === 'failed' && <AlertCircle className="w-3.5 h-3.5 text-[#E5484D]" />}
                        <span className="font-mono text-[10px] uppercase text-[#8A8A8A]">{job.status}</span>
                        {(job.status === 'running' || job.status === 'queued') && (
                          <button
                            type="button"
                            onClick={() => abortMap.get(job.id)?.abort()}
                            className="text-[#E5484D] hover:underline text-[10px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        )}
                        {job.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => runGeneration(job.title.replace(/^3D:\s*/, ''))}
                            className="text-[#4169E1] hover:underline text-[10px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <RotateCcw className="w-2.5 h-2.5" /> Tentar
                          </button>
                        )}
                      </div>
                    </div>
                    <ProgressBar value={job.progress} />
                    {job.error && <div className="text-[10px] text-[#E5484D]">{job.error}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
