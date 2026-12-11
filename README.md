# Mixar Web — Estúdio 3D com IA no Navegador & Nexus3D Blender 5.3 Overlay

**Mixar Web** é um estúdio completo de criação de conteúdo 3D com IA no navegador, inspirado no workflow do Blender 5.3 e equipado com a agente **Mixie**, além de manter o pacote nativo **Nexus3D** para compilação e overlay em Blender 5.3.

## Módulos Implementados

1. **Cena & Viewport 3D Desobstruída (`/src/modules/viewport`)**
   - Seleção, gizmos (`G`/`R`/`S`), Modo Objeto / Edição de Vértices (`Tab`), primitivas, luzes, câmeras, modificadores não-destrutivos (`Subdivision`, `Bevel`, `Mirror`, `Array`, `Solidify`), snapping e cursor 3D (`Shift+C`).
   - Outliner hierárquico com arrastar/soltar para parentesco, visibilidade, cadeado e busca.
   - Exportação `.glb` binária e `.mixar.json` com persistência automática em IndexedDB (`idb-keyval`).

2. **Agente IA Mixie & Provedores Plugáveis (`/src/modules/agent`, `/src/modules/llm`)**
   - **Gemini no Servidor (`/api/llm/*`)** via `process.env.GEMINI_API_KEY` (modelos configuráveis: `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite-image`, `gemini-embedding-2`).
   - Suporte BYOK no navegador para **OpenAI**, **Anthropic**, **OpenRouter** e **Ollama / LM Studio** (chaves externas protegidas via Web Crypto AES-GCM).
   - Ciclo agêntico com fila FIFO, pílulas `PLANNING` → `RUNNING` → `DONE`, `inspect_view`, `ask_user`, undo único por turno, modo Sandbox e Scene-build Lane.

3. **Pintura PBR em Camadas & Texture Sets (`/src/modules/paint`)**
   - Pintura direta raycast-to-UV sobre a malha 3D (pincel, borracha, balde, conta-gotas, estabilizador, simetria U, máscara por camada).
   - Camadas sólidas, procedurais (ruído, metal riscado, ferrugem, madeira, tijolo, tecido, mármore) e geradas por IA.
   - **Bake PBR** 1K / 2K / 4K (Albedo, Roughness, Metalness, Normal Sobel, AO, Height), exportação em `.zip` e `.glb` com texturas.

4. **Geração 3D & Fila Global de Jobs (`/src/modules/generation`)**
   - Provedor embutido **Gemini Relief (2.5D)** e conector **Endpoint HTTP Customizado (BYO)** para servidores externos (Hunyuan3D / Tripo / Meshy).
   - Ferramentas de **Retopologia (decimação JS)**, **Auto-UV**, **Segmentação (beta)** e **Presets de Animação (beta)** com fila de jobs cancelável.

5. **Moodboard Infinito & Grafo de Nós (`/src/modules/moodboard`)**
   - Canvas infinito com pan/zoom, minimapa, drag-and-drop de imagens/vídeos, templates e conexão por arestas SVG (`Texto → Imagem → 3D` + `Executar Grafo` + `Gerar cena a partir do board`).

6. **Editor de UV & Texel Density (`/src/modules/uv-editor`)**
   - Projeções `Box`, `Smart Angle`, `Planar`, `Cilíndrica` e `Esférica`, empacotamento automático de ilhas, checker de distorção, equalização de Texel Density e pincel UV Sculpt (`Relax` / `Pinch`).

7. **Câmera / Director Mode (`/src/modules/director`)**
   - Planos múltiplos com lentes em milímetros (`14 / 24 / 35 / 50 / 85 / 135 mm`), guias de proporção (`16:9`, `9:16`, `1:1`, `2.39:1`), Beat Strip esparso, controle de velocidade `2^(-speed)`, DOF, captura de movimento livre e exportação em **WebM**, **PNG** e **JSON**.

8. **Biblioteca de Assets (Busca Neural) & Web Publish (`/src/modules/assets`, `/src/modules/publish`)**
   - Armazenamento em IndexedDB, importação `.glb` e imagens, busca vetorial por similaridade de cosseno (`gemini-embedding-2`) e exportação **Publicar Web** em `.html` standalone com `.glb` embutido em base64.

## Limitações Honestas no Navegador
- Sem servidor de GPU 3D dedicado conectado, o provedor embutido `Gemini Relief` gera uma **aproximação 2.5D** por relevo/profundidade a partir da imagem gerada. Para malhas 3D completas de alta densidade, conecte um endpoint compatível nas configurações de Geração 3D.

## Atalhos Principais
- `G` / `R` / `S`: Mover / Rotacionar / Escalar
- `Tab`: Alternar Modo Objeto / Modo Edição
- `Q`: Menu Pizza (Pie Menu Blender 5.3)
- `Ctrl+K`: Paleta de Comandos
- `Ctrl+,`: Preferências de Interface Blender 5.3
- `Ctrl+Z` / `Ctrl+Shift+Z`: Desfazer / Refazer
- `F`: Focar objeto | `/`: Isolar seleção | `1` / `3` / `7`: Vistas ortogonais
