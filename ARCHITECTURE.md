# Arquitetura e Pipeline — Nexus3D (Blender 5.3+ Overlay)

```mermaid
flowchart TD
    AI[Agente IA Mixie - Ctrl+K / 50 Ferramentas] <--> STORE[(ProjectStore - Single Source of Truth / Undo-Redo)]
    CF[Cloudflare Pages Functions - /api/llm/*] <--> AI

    subgraph PIPELINE [Pipeline Técnico Blender 5.3+]
        direction TB
        M1[1. Moodboard & Assets] --> M2[2. Cena & Modelagem]
        M2 --> M3[3. Mapeamento UV - Unwrap & Pack]
        M3 --> M4[4. Conjuntos de Textura - Principled BSDF]
        M4 --> M5[5. Pintura PBR em Camadas & Bake]
        M5 --> M6[6. Rigging IK/FK & Bone Collections]
        M6 --> M7[7. Câmera & Animação - Action Slots & Foot Lock]
        M7 --> M8[8. Exportação .GLB + Script Python .PY Blender 5.3+]
    end

    STORE <--> PIPELINE
```

## Módulos Integrados
1. **Moodboard & Assets:** Referências visuais, grafo de nós e biblioteca em IndexedDB.
2. **Cena & Modelagem:** Viewport 3D, Outliner hierárquico, modificadores não-destrutivos e normalização de escala.
3. **Mapeamento UV:** Projeções automáticas, *Texel Density* e empacotamento de ilhas (`pack_uv_islands`).
4. **Conjuntos de Textura:** Slots PBR compatíveis com *Principled BSDF*.
5. **Pintura PBR:** Pintura 3D/2D em camadas com *Bake* até 4K.
6. **Rigging IK/FK:** Guias simétricas, *2-Bone IK*, *Pole Targets*, *Weight Heatmap* e *Bone Collections*.
7. **Câmera & Animação:** Timeline multitrack, *Foot Lock Clamp* e ciclos procedurais compatíveis com *Action Slots*.
8. **Exportação & Bridge:** Exportação `.glb` binária e script Python (`bpy`) para reconstrução nativa no Blender 5.3+.
