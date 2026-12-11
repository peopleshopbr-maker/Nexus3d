# PROMPT COMPLETO — "Mixar Web" no Google AI Studio

> **Como usar:** cole o **PROMPT PRINCIPAL** (seção 1) no modo **Build** do Google AI Studio. Depois envie os **PROMPTS DE CONTINUAÇÃO** (seção 2) um por vez, na ordem. Não tente gerar tudo em uma única resposta: o app é grande e o AI Studio rende muito mais em fases.
>
> **Contexto (do zip analisado):** o Mixar original é um *fork do Blender 5.3* (C++ + add-on Python, ~4.700 arquivos) com agente de IA no chat ("Mixie"), pintura de textura em camadas, geração 3D por IA, moodboards, editor de UV, "Director" de câmera, busca de assets por embeddings e BYOK. Um fork de C++ não roda no AI Studio, então este prompt recria **a mesma experiência e arquitetura como app web** (React + Three.js + Gemini). Ele é fiel aos módulos, nomes, fluxos e design do original, adaptados ao navegador.
>
> **Aviso de licença:** o código do Mixar é GPL-3.0 e a marca/logos têm licença separada (TRADEMARKS.md). Este prompt descreve funcionalidades, não copia código. Use **nome e logo próprios** se for publicar.

---

# 1. PROMPT PRINCIPAL (cole este primeiro)

```
Você é um engenheiro sênior front-end + 3D. Crie um app web completo chamado "Mixar Web": uma ferramenta de criação de conteúdo 3D com IA, no navegador, inspirada em um editor 3D profissional (estilo Blender) com um agente de chat que controla a cena. Escreva código real, funcional, tipado e organizado — nada de placeholders vazios, TODOs soltos ou telas fake. Se algo depender de backend que não existe, implemente uma camada de provedor plugável com um provedor funcional embutido (veja seção "Geração 3D").

## 1. STACK (obrigatória)
- React 18 + TypeScript + Vite
- Tailwind CSS (tema escuro customizado com tokens abaixo)
- three.js via @react-three/fiber + @react-three/drei (OrbitControls, TransformControls, Environment, GizmoHelper, Grid)
- Zustand (estado global, com middleware de histórico para undo/redo)
- @google/genai (SDK oficial do Gemini) — chave via process.env.GEMINI_API_KEY (injetada pelo AI Studio) com campo BYOK nas configurações
- Modelos configuráveis em Configurações (não hardcode só um): texto/agente = modelo Gemini Flash mais recente (padrão) com opção Pro; imagem = modelo Gemini de geração de imagem mais recente; embeddings = modelo de embedding do Gemini
- idb-keyval (IndexedDB) para persistência; GLTFExporter/GLTFLoader do three/examples; lucide-react para ícones; react-markdown + remark-gfm para o chat
- Sem backend próprio. Tudo roda no cliente.

## 2. DESIGN SYSTEM (fiel ao original)
Tema dark com efeito "liquid glass" (vidro fosco translúcido):
- Fundo base #121212; fundo rebaixado (sunken) #0C0C0D; superfícies de painel rgba(22,22,23,.88→.94) com backdrop-blur 16–24px
- Borda sutil #414141 (rgba .45); borda forte #5A5A5A
- Cor de acento (verde) #4B9860; toggle ligado = acento; rim-light de vidro verde rgba(75,152,96,.22) nos painéis em foco
- Texto: fg-1 #F2F2F2, fg-2 #BDBDBD, fg-3 #8A8A8A, fg-4 #5E5E5E
- Aviso #E0A93B, perigo #E5484D
- Raios: sm 6px, md 10px, pill 999px. Sombras suaves rgba(0,0,0,.4)
- Tipografia: Inter (UI) + JetBrains Mono (valores numéricos, código)
- Animações curtas (120–180ms), foco visível, tudo navegável por teclado
- Componentes base reutilizáveis em /components/ui: Button, IconButton, Toggle, Slider (com campo numérico arrastável estilo Blender), Select, Tabs (pill), Card, Tooltip, Popover, Menu, Modal, Toast, SectionHeader (colapsável), CinemaRow (linha rótulo+valor em segmentos, usada para focal length, resolução etc.), ProfileCard, ProgressBar, Badge de fila de jobs
- Banner de créditos/uso no topo (opcional, mostra tokens usados da sessão)

## 3. LAYOUT GERAL (workspace)
Topbar fina com abas em pílula, estilo "Zen chrome" (mínimo de cromo, painéis flutuantes de vidro sobre o viewport):
- Abas de espaços (Spaces): **Cena** (viewport 3D) · **Pintura** (texture painting em camadas) · **UV** · **Moodboard** · **Câmera** (Director) · **Assets** · **Texture Sets**
- Direita da topbar: seletor de modelo/provedor (BYOK picker), botão "Cenas" (toggle de múltiplas cenas), fila de jobs com badge, menu de tour guiado, perfil/configurações
- Docas: painel **Mixie (chat)** à direita (redimensionável, pode virar janela flutuante), painel **Propriedades** à esquerda/direita contextual, **Outliner** (hierarquia de objetos), **Timeline** inferior (usada na aba Câmera)
- Persistência do layout em IndexedDB
- Atalhos: G/R/S (mover/rotacionar/escalar), X/Del (apagar), Shift+D (duplicar), Ctrl+Z/Shift+Ctrl+Z, F (focar), Numpad/1-3 (vistas), Tab (modo edição simples), / (isolar), Ctrl+K (busca de comandos), Enter no chat envia, Shift+Enter quebra linha

## 4. MODELO DE DADOS (Zustand, serializável em JSON)
Project { id, name, version, scenes[], activeSceneId, assets[], moodboard, rules[], chatSessions[], settings }
Scene { id, name, objects: Record<id, SceneObject>, rootIds[], collections[], world{ hdri, color, strength }, render{ engine:'workbench'|'eevee'|'cycles-like', samples, resolution, fps }, sessionId }
SceneObject { id, name (único na cena), type: 'MESH'|'EMPTY'|'LIGHT'|'CAMERA'|'CURVE', parentId|null, collection, transform{pos,rot,scale}, visible, locked, geometry?{kind:'primitive'|'custom', params | bufferData(base64)}, materialId?, modifiers[], uvSets[], paint? }
Material { id, name, mode:'pbr'|'layered', pbr{baseColor,roughness,metalness,emissive,normalScale,...}, layerStack? }
Todo ID/nome de objeto precisa ser único por cena (como no original); renomear atualiza referências.

## 5. AGENTE "MIXIE" (chat com function calling) — NÚCLEO DO APP
O chat é o diferencial. Ele planeja e executa tarefas de várias etapas sobre a cena usando function calling do Gemini.

### Ferramentas de LEITURA (scene graph — espelham o original)
- get_graph() → nós {id,type,coll,root} + arestas parent_of em triplas compactas
- scene_graph_summary()
- roots(), children(name), descendants(name), ancestors(name)
- describe_object(name) → transform, material, bounding box, modificadores, filhos
- _workspace_status() → aba ativa, objeto selecionado, render em andamento?
- inspect_view({mode:'solid'|'material', focus?: nome, labels?: bool}) → captura PNG do viewport (base64) para o modelo "enxergar" o resultado

### Ferramentas de ESCRITA (mutação)
add_primitive(type: cube|sphere|cylinder|cone|torus|plane|monkey, name, transform), create_empty, add_light(point|sun|spot|area), add_camera, delete_object, rename_object, set_parent, set_transform, duplicate_object, group_into_collection, set_visibility, add_modifier(subdivision|mirror|array|bevel|solidify), apply_modifier, set_material(pbr params), create_layered_material(spec), paint_layer_add/update/remove, generate_image, generate_3d_from_image, generate_3d_from_text, unwrap_uv, set_world(hdri|color), render_preview, undo_last_agent_action

### Regras do loop do agente (importante — replicam o original)
1. Cada pedido do usuário = um **turno** (turn_id); cada chamada de ferramenta = um **passo** com estado PLANNING → RUNNING → DONE/ERROR, renderizado como bolha/slot expansível no chat (nome da ferramenta, parâmetros resumidos, resultado, duração)
2. **Execution gate de 50 ms** após exibir a bolha de planejamento, antes de executar (para a UI desenhar primeiro)
3. **Fila FIFO** de execução; uma ferramenta por vez; o loop continua até o modelo responder sem tool calls ou atingir o limite de 25 passos
4. **Render gate:** enquanto houver render/preview em andamento, ferramentas de mutação retornam erro `render_in_progress`; ferramentas de leitura continuam permitidas
5. **Roteamento por sessão/cena:** cada chamada carrega scene_session_id; se a sessão não resolver para nenhuma cena → rejeitar com `no scene for session <id>` (nunca executar na cena errada)
6. **Recibos de mutação:** toda mutação devolve {receipt_id (uuid), ok, changed_ids[]} para o modelo confirmar o que mudou; em falha, devolve {error, available?[]}
7. **Validação antes de executar:** nomes existem? tipos válidos? números finitos e dentro de limites? Bloqueie geometria com mais de 2 milhões de vértices
8. **Isolamento de undo:** cada turno do agente vira UM único passo de undo agrupado (Ctrl+Z desfaz o turno inteiro); o usuário pode desfazer passo a passo no painel "Histórico de operações"
9. **Interrupção:** botão Parar cancela o turno (AbortController); o usuário pode **interjetar** mensagens durante a execução (entram na fila e o modelo as vê no próximo passo)
10. **Perguntas ao usuário:** ferramenta ask_user({question, options[]}) renderiza botões no chat e pausa o turno até a resposta
11. **Reconexão/recuperação:** transcrição do chat e cursor do turno persistem por cena; ao recarregar, restaure a conversa e marque turnos interrompidos
12. System prompt do agente: explica o app, as ferramentas, convenções de unidades (metros, Y-up), manda inspecionar (inspect_view) depois de mudanças visuais, ser conciso, nunca inventar nomes de objetos (consultar o graph antes), pedir confirmação antes de apagar muitos objetos
13. Regras do usuário (Rules): editor de "instruções personalizadas" (global e por projeto) injetadas no system prompt

### Interface do chat
- Estado vazio com sugestões clicáveis ("Modele uma cadeira low-poly", "Pinte esse objeto como metal enferrujado", "Organize a cena em coleções")
- Markdown completo com tabelas e blocos de código com botão copiar; streaming de tokens
- Anexos por arrastar-e-soltar: imagens, assets da biblioteca, objetos do Outliner (viram "chips" de contexto)
- **Ink/scribble overlay:** o usuário rabisca sobre o viewport (caneta, cor, apagar) e a anotação vai como imagem para o agente ("faça isso aqui maior")
- Ditado por voz (Web Speech API) com botão de microfone
- Histórico de conversas (lista lateral, renomear, apagar, buscar) por cena
- Rodapé: seletor de modelo, anexar, microfone, enviar/parar, contador de tokens
- Painel pode destacar em janela flutuante (portal + drag/resize)
- Feedback 👍/👎 por resposta

## 6. ABA CENA (viewport 3D)
R3F com grade, gizmo de vista, seleção por clique/caixa, TransformControls (mover/rotacionar/escalar com snap), múltiplos modos de sombreamento (Solid, Material, Wireframe, Rendered-lite), Outliner com drag-and-drop de hierarquia, Propriedades (Objeto, Material, Modificadores, Mundo, Render), importar/exportar GLB/GLTF/OBJ, "Foco no objeto", e botão Render (captura PNG com resolução configurável).
Inclua um **Sandbox vs Scene-build mode**: no sandbox o agente age na cena ativa; no scene-build o agente trabalha em "lanes" (cenas filhas agentlane:<pai>:<n>) que o usuário pode mesclar de volta.

## 7. ABA PINTURA (texture painting em camadas — estilo Photoshop + nós)
Pintura direta no objeto 3D: raycast → coordenada UV → desenho em canvas 2D (OffscreenCanvas) que alimenta CanvasTexture do material.
- **Pilha de camadas** por material, cada camada com: nome, visibilidade, opacidade, modo de mesclagem (normal, multiply, screen, overlay, add, soft-light), canais afetados (cor, rugosidade, metal, normal, altura, emissão), máscaras (pintável, gradiente, noise, por ID de ilha UV), modificadores (HSV, curvas, invert, blur, levels, sharpen), pastas de grupo
- Tipos de camada: **Pintura** (raster), **Cor sólida**, **Imagem** (PBR com mapas), **Procedural** (ruído, tijolo, madeira, metal riscado, ferrugem, tecido, mármore — shaders em canvas/WebGL), **Decal** (projetado), **Geração por IA** (prompt → imagem Gemini → camada)
- Pincéis: tamanho/dureza/espaçamento/opacidade/fluxo, estabilizador, simetria X, borracha, conta-gotas, balde, clone; pressão de caneta (PointerEvent.pressure)
- Preview em tempo real no viewport; sombreamento PBR combinando todos os canais
- **Bake:** achatar a pilha em mapas (Albedo, Roughness, Metalness, Normal, AO simples, Height) em 1K/2K/4K; exportar PNG individual ou ZIP; exportar GLB com texturas embutidas
- Biblioteca de materiais procedurais (gerados pelo usuário e salvos no projeto) — não incluir assets pesados embutidos
- Painel "Texture Sets" (aba própria): lista de materiais/sets do projeto com miniaturas, resolução, canais
- Ferramentas do agente: paint_layer_add/update/remove, create_layered_material(spec JSON), bake_material

## 8. GERAÇÃO 3D (provedor plugável)
Interface TypeScript `Generation3DProvider { id, name, capabilities, textTo3D?(prompt), imageTo3D?(images[], opts), retopology?(mesh), autoUV?(mesh), segmentParts?(mesh), animate?(mesh, preset) }` e uma **fila de jobs** global (estado queued/running/done/failed/cancelled, progresso, cancelar, retry, badge na topbar, notificação toast).
Provedores:
1. **Gemini Relief (embutido, funciona sem backend):** texto→imagem com o modelo de imagem do Gemini (fundo liso), depois imagem→mesh por "relevo/extrusão": mapa de profundidade estimado (peça ao Gemini um depth map em escala de cinza ou derive de luminância + máscara por recorte), gera plano subdividido deslocado + versão espelhada/costurada para volume, com textura = imagem original. Deixe claro na UI que é uma aproximação.
2. **Endpoint HTTP customizado (BYO):** o usuário informa URL + header de autenticação de um serviço compatível (Hunyuan3D, Tripo, Meshy, etc.); contrato: POST {prompt|images} → {job_id}; GET status → {state, progress, glb_url}; baixar GLB e importar na cena
- Fluxos: **Model Gen** (aba/painel com imagem de entrada, prompt, seleção de provedor), **Multi-view/Turnaround** (imagem frontal + até 7 ângulos: left, right, back, top, … máx. 8 imagens), **Retopologia** (decimação via simplificador de malha em JS), **Auto-UV** (unwrap por projeção em caixa/ângulo + empacotamento), **Segmentação em partes** (por componentes conexos ou por cor), **Auto-rig/Animate básico** (esqueleto humanoide simples + presets de animação aplicados por keyframes) — os três últimos podem começar simples e ser marcados "beta"
- Importar o resultado como objeto da cena + nó no moodboard

## 9. ABA MOODBOARD (canvas infinito)
- Pan/zoom suaves (roda do mouse, pinça, espaço+arrastar), minimapa, grade opcional
- Nós: **Imagem, Vídeo (player com play/pause/scrub/áudio), Texto, Moldura (frame com título e filhos), Anotação (desenho livre), Asset 3D (miniatura/turntable), Gerador de Imagem, Imagem→3D, Lookdev 360°, Character Sheet (turnaround), Cena Gen**
- Interações: arrastar arquivos do computador, colar da área de transferência, seleção por caixa, mover/redimensionar com alças, recortar (crop), máscaras, renomear, duplicar, alinhar, agrupar em frames, desfazer/refazer
- **Modo grafo:** nós com sockets de entrada/saída e links arrastáveis (estilo node editor); executar o grafo roda a cadeia (ex.: Texto → Gerador de Imagem → Imagem→3D → Asset 3D) com progresso por nó
- Painel de configurações por nó (tooltips, parâmetros do gerador), templates arrastáveis, tutorial de primeiro uso
- "Gerar cena a partir do board": envia as imagens/textos selecionados ao agente, que monta a cena 3D
- Visualização de vídeo gerado/anexado com cartão (thumb + duração) e janela de preview destacável

## 10. ABA UV
Duas áreas: viewport 2D de UV + painel de propriedades à direita.
- Desenho de ilhas (SVG/canvas) com seleção de vértice/aresta/face/ilha, pan/zoom, grade, textura de fundo e **checker** de distorção
- Ferramentas: Transformar (mover/rotacionar/escalar ilhas, pivôs), Empacotar ilhas (algoritmo de pack com margem e rotação), UV Set (múltiplos sets), **Texel Density** (medir, igualar entre ilhas, definir densidade alvo px/m), Unwrap (box, planar, cilíndrico, esférico, por ângulo), Sculpt de UV (pincel de relaxar/pinçar), Funções (flip, align, straighten)
- Sincronização com seleção do viewport 3D

## 11. ABA CÂMERA (Director / Cinema Mode)
- Câmeras de plano ("Mixar Shot Camera", "Shot N"), múltiplos planos, ordem e duração
- Focais fotográficas em segmentos (14, 24, 35, 50, 85, 135 mm) — nunca mostrar FOV em graus
- **Beat strip esparso:** keys de câmera espaçados por beat (padrão 1 s, mín 0,1 s, máx 10 s); arrastar keys; capturar posição atual como key; gravar movimento livre (jitter) em dense samples
- **Speed slider −1…+1:** reescala todos os intervalos entre keys do plano ativo por 2^(-speed) (+1 = 2× mais rápido, −1 = 2× mais lento, 0 = como capturado)
- Movimentos prontos (dolly, orbit, crane, push-in, pan, handheld com ruído), interpolação (linear, ease, bezier), DOF (abertura, foco, distância), proporção (16:9, 9:16, 1:1, 2.39:1), panorâmico 360°
- Timeline com playhead, play/pause, loop; exportar frames/sequência PNG, GIF/WebM (MediaRecorder + canvas.captureStream), manifest JSON da câmera
- Ferramentas do agente: add_shot, set_focal_length, add_camera_move, set_dof, render_shot

## 12. ABA ASSETS + BUSCA
- Biblioteca local (IndexedDB): modelos GLB, imagens, materiais, HDRIs; miniaturas automáticas; tags; arrastar para o viewport/chat/moodboard
- **Busca neural:** gerar embedding (modelo de embedding do Gemini) do nome+tags+descrição (e legenda gerada pelo modelo de visão para imagens), guardar vetores, busca por similaridade de cosseno no cliente; filtro por tipo; "achar parecidos"

## 13. BYOK / PROVEDORES DE LLM
Seletor de modelo na topbar e no rodapé do chat. Provedores: **Gemini (padrão)**, OpenAI, Anthropic, OpenRouter e **Local (Ollama / LM Studio / llama.cpp — endpoint OpenAI-compatível em http://localhost:...)**. Cada um com campo de chave/URL, botão "testar conexão", lista de modelos buscada do provedor (cache), sugestões de modelo. Chaves ficam apenas em localStorage do navegador (criptografe com Web Crypto + senha opcional), nunca em logs nem em exportações do projeto. Camada de adaptação única `LLMClient.chat({messages, tools, stream, signal})` que normaliza function calling entre provedores.

## 14. PUBLICAR / EXPORTAR
- Exportar cena/objeto em GLB, GLTF, OBJ; capturar PNG; exportar o projeto como .mixar.json (+ ZIP com assets)
- **Web Publish:** gerar um HTML standalone com viewer (orbit, HDRI, hotspots opcionais) com o GLB embutido em base64 para baixar/hospedar

## 15. ONBOARDING, i18n, ACESSIBILIDADE, QUALIDADE
- Tour guiado (menu "Tour") com spotlight por etapas e legendas; checklist de primeiros passos; modal de boas-vindas pedindo a chave Gemini se não houver
- i18n pt-BR e en (catálogo de strings extraído; fácil de adicionar idiomas)
- Autosave a cada mudança (debounced) + **recuperação de sessão** ao recarregar; "Novo projeto/Abrir/Salvar como"
- Tratamento de erros em toda chamada de API (rate limit → backoff exponencial, mensagens claras), ErrorBoundary por painel, logs de diagnóstico exportáveis (sem conteúdo sensível)
- Responsivo para telas ≥ 1024 px; foco/ARIA nos controles; contraste AA
- Desempenho: instancing para objetos repetidos, dispose correto de geometrias/texturas, throttling de raycast na pintura, Web Workers para decimação/UV pack/bake

## 16. ESTRUTURA DE PASTAS
src/
  app/ (App.tsx, layout, rotas de espaços)
  store/ (project, scene, selection, history, jobs, settings, chat)
  components/ui/ (design system)
  modules/
    scene-graph/ (tools de leitura + grafo)
    agent/ (loop, tools registry, validação, executor, gates, receipts, prompts)
    chat/ (UI, ink overlay, voz, histórico, rules)
    viewport/ (R3F, gizmos, outliner, propriedades)
    paint/ (layers, brushes, bake, procedurais, texture-sets)
    generation/ (providers, job-queue, gemini-relief, http-provider)
    moodboard/ (canvas, nodes, graph, templates)
    uv-editor/ (island view, pack, unwrap, texel-density)
    director/ (shots, beats, speed, render/export)
    assets/ (library, embeddings search)
    llm/ (LLMClient + adapters Gemini/OpenAI/Anthropic/OpenRouter/Local, byok storage)
    publish/ (glb export, standalone viewer)
    onboarding/ (tour)
    i18n/
  lib/ (math, mesh-utils, image-utils, worker clients)

## 17. CRITÉRIOS DE ACEITE (o app só está pronto quando…)
1. Eu digito "crie uma mesa com 4 pernas e um vaso em cima" e o agente cria, nomeia, hierarquiza os objetos, inspeciona o viewport e me responde, tudo visível como passos no chat; Ctrl+Z desfaz o turno inteiro
2. Posso pintar direto no objeto com 3 camadas (cor, ruído procedural, máscara pintada) e exportar os mapas PNG
3. Gero uma imagem com IA, converto em objeto 3D (provedor Gemini Relief) e ele entra na cena e no moodboard
4. O moodboard permite arrastar imagens, ligar nós e executar uma cadeia Texto → Imagem → 3D
5. O editor de UV mostra as ilhas, empacota e mede texel density
6. A aba Câmera cria um plano com 3 keys, o slider de velocidade reescala a duração, e exporto WebM
7. A busca de assets retorna resultados semânticos
8. Troco o provedor para OpenAI/Ollama usando minha chave e o chat continua funcionando com tools
9. Recarregar a página restaura projeto, chat e layout
10. Não há erros no console em fluxo normal; nenhuma chave aparece em logs ou exports

## 18. ENTREGA DESTA PRIMEIRA RESPOSTA
Nesta primeira geração entregue **a base sólida**: design system, layout com todas as abas navegáveis, store + persistência + undo/redo, aba Cena completa (viewport, outliner, propriedades, importar/exportar GLB), o módulo `llm` com Gemini + BYOK, e o **agente Mixie completo** (loop, gates, recibos, tools de leitura e as tools de escrita de cena, UI do chat com streaming/markdown/histórico/regras). Deixe as demais abas com a UI estruturada e o estado de dados prontos, marcadas "em breve" — eu vou pedir cada uma nas próximas mensagens.
```

---

# 2. PROMPTS DE CONTINUAÇÃO (um por vez)

### Fase 2 — Pintura em camadas
```
Implemente agora a aba PINTURA completa conforme a seção 7 do spec original: pintura direta no objeto via raycast→UV→canvas, pilha de camadas (pintura, cor sólida, imagem PBR, procedural, decal, geração por IA), máscaras, modificadores, modos de mesclagem, pincéis com pressão, simetria, bake em 1K/2K/4K, exportar PNG/ZIP/GLB, e a aba Texture Sets. Adicione as tools do agente paint_layer_add/update/remove, create_layered_material e bake_material, com validação e recibos. Não quebre o que já existe.
```

### Fase 3 — Geração 3D + fila de jobs
```
Implemente a seção 8: interface Generation3DProvider, fila global de jobs (progresso, cancelar, retry, badge, toast), provedor embutido "Gemini Relief" (texto→imagem→relevo 3D com depth map) e provedor HTTP customizado (URL + auth), painel Model Gen, multi-view/turnaround (até 8 imagens), retopologia por decimação em Web Worker, auto-UV e segmentação em partes. Registre as tools generate_image, generate_3d_from_image e generate_3d_from_text no agente. Resultado entra na cena e no moodboard.
```

### Fase 4 — Moodboard
```
Implemente a aba MOODBOARD (seção 9): canvas infinito com pan/zoom/minimapa, nós (imagem, vídeo, texto, moldura, anotação, asset 3D, gerador de imagem, imagem→3D, lookdev 360°, character sheet, cena gen), seleção por caixa, crop, máscaras, drag-drop de arquivos e colar, modo grafo com sockets e links, execução da cadeia com progresso por nó, templates arrastáveis, tutorial de primeiro uso e "gerar cena a partir do board" via agente.
```

### Fase 5 — UV Editor
```
Implemente a aba UV (seção 10): viewport 2D de ilhas, seleção vértice/aresta/face/ilha, checker, transformar, empacotar ilhas, múltiplos UV sets, texel density (medir/igualar/alvo), unwrap (box/planar/cilíndrico/esférico/ângulo), UV sculpt relaxar/pinçar, funções flip/align/straighten, sincronizado com a seleção 3D. Registre a tool unwrap_uv no agente. Rode pack e unwrap em Web Worker.
```

### Fase 6 — Câmera / Director
```
Implemente a aba CÂMERA (seção 11): planos (shots), focais em segmentos, beat strip esparso com keys arrastáveis, captura e gravação de movimento, speed slider −1…+1 reescalando por 2^(-speed), movimentos prontos, interpolações, DOF, proporções, panorâmico 360°, timeline com playhead, exportar PNG sequence/WebM e manifest JSON. Tools do agente: add_shot, set_focal_length, add_camera_move, set_dof, render_shot.
```

### Fase 7 — Assets, busca neural, BYOK completo, publicação, tour
```
Implemente as seções 12, 13, 14 e 15 restantes: biblioteca de assets com miniaturas e tags, busca neural por embeddings do Gemini (cosseno no cliente, "achar parecidos"), adaptadores completos OpenAI/Anthropic/OpenRouter/Local(Ollama, LM Studio) com function calling normalizado, teste de conexão e lista de modelos, chaves criptografadas em localStorage, Web Publish (HTML standalone com GLB embutido), tour guiado com spotlight, i18n pt-BR/en, recuperação de sessão e ErrorBoundaries.
```

### Fase 8 — Polimento e QA
```
Faça uma revisão completa: rode mentalmente os 10 critérios de aceite, corrija bugs, remova código morto, trate vazamentos de memória (dispose de geometrias/texturas), otimize desempenho (instancing, throttling, workers), padronize erros e toasts, revise acessibilidade e atalhos, e escreva um README.md com instruções de uso, limitações conhecidas e como adicionar provedores/idiomas.
```

---

# 3. LIMITAÇÕES HONESTAS (o que o AI Studio NÃO replica do original)

- **Núcleo Blender** (escultura, simulações, Cycles, geometry nodes, rigging completo, `bpy`): não existe no navegador. O app web cobre modelagem por primitivas/modificadores, materiais PBR e render rápido via three.js.
- **Backend hospedado do Mixar** (LLM com créditos, Hunyuan, retopo, auto-UV de alta qualidade): é fechado. Aqui é substituído por Gemini + provedor plugável.
- **Escala:** o original tem ~4.700 arquivos e centenas de milhares de linhas de C++/Python. O prompt reproduz o *produto e a arquitetura*, não o volume de código; por isso as fases.
- **Dica:** se uma fase vier incompleta, responda "continue de onde parou: liste o que falta e implemente" antes de passar para a próxima.
