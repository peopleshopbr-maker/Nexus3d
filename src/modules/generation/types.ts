export interface GeneratedMeshPayload {
  name: string;
  positions: number[];
  indices?: number[];
  normals?: number[];
  uvs?: number[];
  textureDataUrl?: string;
  note?: string;
}

export interface Generation3DProvider {
  id: string;
  name: string;
  capabilities: {
    textTo3D: boolean;
    imageTo3D: boolean;
    multiView: boolean;
    retopology: boolean;
    autoUV: boolean;
    segmentParts: boolean;
    animate: boolean;
  };
  textTo3D?: (prompt: string, opts?: { onProgress?: (p: number) => void; signal?: AbortSignal }) => Promise<GeneratedMeshPayload>;
  imageTo3D?: (
    images: string[],
    opts?: { prompt?: string; onProgress?: (p: number) => void; signal?: AbortSignal }
  ) => Promise<GeneratedMeshPayload>;
  retopology?: (positions: number[], indices: number[] | undefined, ratio: number) => Promise<{
    positions: number[];
    indices: number[];
    uvs: number[];
  }>;
  autoUV?: (positions: number[]) => Promise<number[]>;
  segmentParts?: (positions: number[], indices?: number[]) => Promise<{
    positions: number[];
    indices: number[];
  }[]>;
  animate?: (preset: 'turntable' | 'bounce' | 'idle') => Promise<{
    rotDeltaY: number;
    posDeltaY: number;
  }>;
}
