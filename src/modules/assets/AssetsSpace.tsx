import React, { useState, useRef, useMemo } from 'react';
import { parse3DModelFileBundle } from '../../lib/gltfImporter';
import {
  Compass,
  Search,
  Upload,
  Box,
  Image as ImageIcon,
  Layers,
  Sun,
  Trash2,
  Sparkles,
  Plus,
} from 'lucide-react';
import { useProjectStore, makeUuid } from '../../store/projectStore';
import { useSettingsStore } from '../../store/settingsStore';
import { workerAuthHeaders } from '../../lib/workerAuth';
import type { AssetLibraryItem } from '../../store/types';
import { Button, Card } from '../../components/ui';

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

export const AssetsSpace: React.FC = () => {
  const assets = useProjectStore(s => s.project.assets);
  const addAsset = useProjectStore(s => s.addAsset);
  const removeAsset = useProjectStore(s => s.removeAsset);
  const updateAssetEmbedding = useProjectStore(s => s.updateAssetEmbedding);
  const addPrimitiveObject = useProjectStore(s => s.addPrimitiveObject);
  const addCustomMeshObject = useProjectStore(s => s.addCustomMeshObject);
  const importModelBundleIntoScene = useProjectStore(s => s.importModelBundleIntoScene);
  const addMoodboardNode = useProjectStore(s => s.addMoodboardNode);
  const pushToast = useProjectStore(s => s.pushToast);

  const embeddingModel = useSettingsStore(s => s.llm.embeddingModel);
  const updateLayout = useSettingsStore(s => s.updateLayout);

  const [filterKind, setFilterKind] = useState<'all' | AssetLibraryItem['kind']>('all');
  const [query, setQuery] = useState('');
  const [queryEmbedding, setQueryEmbedding] = useState<number[] | null>(null);
  const [isIndexing, setIsIndexing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const fetchEmbedding = async (text: string, imageBase64?: string): Promise<number[]> => {
    const resp = await fetch('/api/llm/embed', {
      method: 'POST',
      headers: workerAuthHeaders(),
      body: JSON.stringify({ text, imageBase64, model: embeddingModel }),
    });
    const data = (await resp.json()) as { values?: number[]; error?: string };
    if (!resp.ok || !data.values) {
      throw new Error(data.error || 'Falha ao gerar embedding');
    }
    return data.values;
  };

  const indexAllAssets = async () => {
    setIsIndexing(true);
    try {
      let count = 0;
      for (const a of assets) {
        if (a.embedding && a.embedding.length > 0) continue;
        const text = `${a.name} — ${a.kind} — ${a.tags.join(', ')} — ${a.description || ''}`;
        const imgB64 = a.thumbnailUrl?.includes(',') ? a.thumbnailUrl.split(',')[1] : undefined;
        const emb = await fetchEmbedding(text, imgB64);
        updateAssetEmbedding(a.id, emb);
        count++;
      }
      pushToast('success', 'Indexação Neural concluída', `${count} asset(s) indexado(s) com ${embeddingModel}.`);
    } catch (err) {
      pushToast('error', 'Erro na indexação', err instanceof Error ? err.message : String(err));
    } finally {
      setIsIndexing(false);
    }
  };

  const runNeuralSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) {
      setQueryEmbedding(null);
      return;
    }
    setIsSearching(true);
    try {
      // Ensure assets are indexed first if none have embeddings
      if (assets.some(a => !a.embedding || a.embedding.length === 0)) {
        await indexAllAssets();
      }
      const emb = await fetchEmbedding(query.trim());
      setQueryEmbedding(emb);
    } catch (err) {
      pushToast('warn', 'Busca lexical usada', err instanceof Error ? err.message : 'Sem embeddings disponíveis.');
      setQueryEmbedding(null);
    } finally {
      setIsSearching(false);
    }
  };

  const handleUploadAsset = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (
        file.name.toLowerCase().endsWith('.glb') ||
        file.name.toLowerCase().endsWith('.gltf') ||
        file.name.toLowerCase().endsWith('.fbx') ||
        file.name.toLowerCase().endsWith('.obj')
      ) {
        try {
          const bundle = await parse3DModelFileBundle(file);
          if (bundle.parts.length === 0) throw new Error('Nenhuma malha encontrada no arquivo.');
          const first = bundle.parts[0];
          const vertCount = bundle.parts.reduce((acc, p) => acc + Math.round(p.positions.length / 3), 0);
          addAsset({
            id: `asset_${makeUuid().slice(0, 6)}`,
            name: file.name.replace(/\.(glb|gltf|fbx|obj)$/i, ''),
            kind: 'glb',
            tags: ['importado', '3d'],
            description: `Modelo importado (${vertCount} vértices, ${bundle.parts.length} parte(s))`,
            thumbnailUrl: first.bakedAlbedoDataUrl,
            importedBundle: bundle,
            geometryPayload: {
              kind: 'custom',
              customPositions: first.positions,
              indices: first.indices,
              normals: first.normals,
              uvs: first.uvs,
              colors: first.colors,
            },
            createdAt: new Date().toISOString(),
          });
          pushToast('success', 'Asset 3D salvo', `${file.name} adicionado à biblioteca local.`);
        } catch (err) {
          pushToast('error', 'Erro ao ler modelo 3D', err instanceof Error ? err.message : String(err));
        }
      } else if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = () => {
          const url = String(reader.result || '');
          if (!url) return;
          addAsset({
            id: `asset_${makeUuid().slice(0, 6)}`,
            name: file.name.replace(/\.[^.]+$/, ''),
            kind: 'image',
            tags: ['imagem', 'textura'],
            description: `Imagem de referência/textura (${file.name})`,
            thumbnailUrl: url,
            createdAt: new Date().toISOString(),
          });
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const insertIntoScene = (asset: AssetLibraryItem) => {
    if (asset.importedBundle && asset.importedBundle.parts.length > 0) {
      importModelBundleIntoScene(asset.importedBundle, asset.name);
    } else if (asset.geometryPayload?.kind === 'custom' && asset.geometryPayload.customPositions?.length) {
      addCustomMeshObject({
        name: asset.name,
        positions: asset.geometryPayload.customPositions,
        indices: asset.geometryPayload.indices,
        normals: asset.geometryPayload.normals,
        uvs: asset.geometryPayload.uvs,
        colors: asset.geometryPayload.colors,
        textureDataUrl: asset.thumbnailUrl,
      });
    } else if (asset.geometryPayload?.primitive) {
      addPrimitiveObject(asset.geometryPayload.primitive);
    } else if (asset.kind === 'image' && asset.thumbnailUrl) {
      addMoodboardNode({
        id: `mb_${makeUuid().slice(0, 6)}`,
        kind: 'image',
        x: 120,
        y: 120,
        w: 240,
        h: 200,
        title: asset.name,
        imageUrl: asset.thumbnailUrl,
      });
      updateLayout({ activeSpace: 'moodboard' });
      pushToast('success', 'Enviado ao Moodboard', asset.name);
      return;
    } else {
      addPrimitiveObject('cube');
    }
    updateLayout({ activeSpace: 'theatre' });
    pushToast('success', 'Enviado ao Motion Studio', asset.name);
  };

  const displayedAssets = useMemo(() => {
    const filtered = assets.filter(a => filterKind === 'all' || a.kind === filterKind);
    const q = query.trim().toLowerCase();

    return filtered
      .map(a => {
        let score = 0;
        if (queryEmbedding && a.embedding && a.embedding.length > 0) {
          score = cosineSimilarity(queryEmbedding, a.embedding);
        } else if (q) {
          const hay = `${a.name} ${a.tags.join(' ')} ${a.description || ''}`.toLowerCase();
          score = hay.includes(q) ? 1 : 0;
        }
        return { asset: a, score };
      })
      .filter(item => (!q ? true : queryEmbedding ? item.score > 0.15 : item.score > 0))
      .sort((a, b) => b.score - a.score);
  }, [assets, filterKind, query, queryEmbedding]);

  return (
    <div className="flex-1 bg-[#121212] p-5 overflow-y-auto text-xs">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-sm font-semibold flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#4169E1]" /> Biblioteca Local de Assets & Busca Neural
            </h1>
            <p className="text-[11px] text-[#8A8A8A]">
              Armazenamento persistente em IndexedDB + busca semântica com {embeddingModel}.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".glb,.gltf,.fbx,.obj,image/*"
              multiple
              onChange={e => handleUploadAsset(e.target.files)}
              className="hidden"
            />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> Importar 3D / Imagem
            </Button>
            <Button size="sm" variant="primary" disabled={isIndexing} onClick={indexAllAssets}>
              <Sparkles className="w-3.5 h-3.5" /> {isIndexing ? 'Indexando...' : 'Indexar Embeddings'}
            </Button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={runNeuralSearch} className="flex-1 min-w-[260px] flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="w-3.5 h-3.5 text-[#8A8A8A] absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) setQueryEmbedding(null);
                }}
                placeholder="Busca neural (ex: metal arranhado verde, iluminação estúdio...)"
                className="w-full h-8 pl-8 pr-3 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/60 text-xs focus:outline-none focus:border-[#4169E1]"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary" disabled={isSearching}>
              {isSearching ? 'Buscando...' : 'Buscar'}
            </Button>
          </form>

          <div className="flex items-center gap-1 bg-[#161617] p-1 rounded-[8px] border border-[#414141]/45">
            {(['all', 'glb', 'image', 'material', 'hdri'] as const).map(k => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKind(k)}
                className={`px-2.5 py-1 rounded-[6px] text-[11px] uppercase font-mono cursor-pointer ${
                  filterKind === k ? 'bg-[#4169E1] text-white' : 'text-[#8A8A8A] hover:text-white'
                }`}
              >
                {k === 'all' ? 'Todos' : k}
              </button>
            ))}
          </div>
        </div>

        {/* Assets Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayedAssets.map(({ asset, score }) => (
            <Card key={asset.id} className="p-3 flex flex-col gap-2.5">
              <div className="h-32 rounded-[8px] bg-[#0C0C0D] border border-[#414141]/35 flex items-center justify-center overflow-hidden relative">
                {asset.thumbnailUrl ? (
                  <img src={asset.thumbnailUrl} alt={asset.name} className="w-full h-full object-cover" />
                ) : asset.kind === 'hdri' ? (
                  <Sun className="w-8 h-8 text-[#E0A93B]/60" />
                ) : asset.kind === 'material' ? (
                  <Layers className="w-8 h-8 text-[#4169E1]/60" />
                ) : asset.kind === 'image' ? (
                  <ImageIcon className="w-8 h-8 text-purple-400/60" />
                ) : (
                  <Box className="w-8 h-8 text-[#4169E1]/60" />
                )}
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono uppercase text-[#BDBDBD]">
                  {asset.kind}
                </span>
                {queryEmbedding && score > 0 && (
                  <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#4169E1]/85 text-[9px] font-mono text-white">
                    {Math.round(score * 100)}%
                  </span>
                )}
              </div>

              <div>
                <div className="font-medium text-[#F2F2F2] truncate">{asset.name}</div>
                <div className="text-[11px] text-[#8A8A8A] line-clamp-2 min-h-[28px]">
                  {asset.description || asset.tags.join(', ')}
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1 mt-auto">
                <Button size="xs" variant="primary" className="flex-1" onClick={() => insertIntoScene(asset)}>
                  <Plus className="w-3 h-3" /> Inserir
                </Button>
                {asset.embedding && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setQuery(asset.name);
                      setQueryEmbedding(asset.embedding!);
                    }}
                    title="Achar assets parecidos por similaridade vetorial"
                  >
                    Parecidos
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => removeAsset(asset.id)}
                  className="p-1.5 text-[#8A8A8A] hover:text-[#E5484D] cursor-pointer"
                  title="Remover da biblioteca"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
