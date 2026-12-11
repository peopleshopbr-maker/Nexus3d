import type { LLMToolDeclaration } from '../llm/client';

export const MIXIE_TOOLS: LLMToolDeclaration[] = [
  // READ TOOLS
  {
    name: 'get_graph',
    description: 'Retorna os nós da cena {id, name, type, coll, root} e as arestas parent_of em triplas compactas.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string', description: 'ID de sessão da cena ativa.' },
      },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'scene_graph_summary',
    description: 'Retorna resumo estatístico da cena: contagem por tipo, coleções, materiais e configurações de mundo.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
      },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'roots',
    description: 'Lista os nomes de todos os objetos raiz da cena.',
    parameters: {
      type: 'object',
      properties: { scene_session_id: { type: 'string' } },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'children',
    description: 'Lista os filhos diretos de um objeto pelo nome.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string', description: 'Nome exato do objeto pai.' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'descendants',
    description: 'Lista todos os descendentes recursivos de um objeto.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'ancestors',
    description: 'Lista todos os ancestrais de um objeto até a raiz.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'describe_object',
    description: 'Inspeciona transform, material PBR, bounding box mundial, modificadores e filhos de um objeto.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string', description: 'Nome exato do objeto.' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: '_workspace_status',
    description: 'Retorna aba ativa, objeto selecionado, modo de interação e se há render em andamento.',
    parameters: {
      type: 'object',
      properties: { scene_session_id: { type: 'string' } },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'inspect_view',
    description: 'Captura imagem PNG do viewport 3D atual para verificar visualmente o resultado das edições.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        mode: { type: 'string', enum: ['solid', 'material'], description: 'Modo de captura visual.' },
        focus: { type: 'string', description: 'Nome opcional do objeto para focar antes de capturar.' },
      },
      required: ['scene_session_id', 'mode'],
    },
  },

  // WRITE TOOLS (SCENE MUTATIONS)
  {
    name: 'add_primitive',
    description: 'Adiciona uma malha primitiva 3D na cena (cube, sphere, cylinder, cone, torus, plane, monkey).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        type: { type: 'string', enum: ['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'monkey'] },
        name: { type: 'string', description: 'Nome único desejado (ex: Tampo_Mesa).' },
        pos: { type: 'array', items: { type: 'number' }, description: 'Posição [x, y, z] em metros (Y é cima).' },
        rot: { type: 'array', items: { type: 'number' }, description: 'Rotação [x, y, z] em radianos.' },
        scale: { type: 'array', items: { type: 'number' }, description: 'Escala [x, y, z].' },
        parent: { type: 'string', description: 'Nome opcional do objeto pai.' },
        collection: { type: 'string', description: 'Nome opcional da coleção.' },
        color: { type: 'string', description: 'Cor hex opcional (ex: #8B5A2B).' },
      },
      required: ['scene_session_id', 'type', 'name'],
    },
  },
  {
    name: 'create_empty',
    description: 'Cria um nó Empty (grupo transformável) para organizar hierarquias (ex: Mesa, Personagem).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        pos: { type: 'array', items: { type: 'number' } },
        collection: { type: 'string' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'add_light',
    description: 'Adiciona uma fonte de luz (point, sun, spot, area).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        kind: { type: 'string', enum: ['point', 'sun', 'spot', 'area'] },
        name: { type: 'string' },
        pos: { type: 'array', items: { type: 'number' } },
        color: { type: 'string' },
        intensity: { type: 'number' },
      },
      required: ['scene_session_id', 'kind', 'name'],
    },
  },
  {
    name: 'add_camera',
    description: 'Adiciona um objeto câmera na cena.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        pos: { type: 'array', items: { type: 'number' } },
        rot: { type: 'array', items: { type: 'number' } },
        focalLengthMm: { type: 'number' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'delete_object',
    description: 'Apaga um objeto da cena pelo nome (e seus filhos se recursive=true).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'rename_object',
    description: 'Renomeia um objeto existente mantendo unicidade na cena.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string', description: 'Nome atual.' },
        new_name: { type: 'string', description: 'Novo nome.' },
      },
      required: ['scene_session_id', 'name', 'new_name'],
    },
  },
  {
    name: 'set_parent',
    description: 'Define ou remove o objeto pai de um objeto para construir hierarquias.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        child: { type: 'string' },
        parent: { type: 'string', description: 'Nome do pai, ou vazio/null para mover à raiz.' },
      },
      required: ['scene_session_id', 'child'],
    },
  },
  {
    name: 'set_transform',
    description: 'Define posição, rotação (radianos) e/ou escala de um objeto.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        pos: { type: 'array', items: { type: 'number' } },
        rot: { type: 'array', items: { type: 'number' } },
        scale: { type: 'array', items: { type: 'number' } },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'duplicate_object',
    description: 'Duplica um objeto existente com novo nome e offset opcional.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        new_name: { type: 'string' },
        pos: { type: 'array', items: { type: 'number' } },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'group_into_collection',
    description: 'Move uma lista de objetos para uma coleção nomeada.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        collection: { type: 'string' },
        objects: { type: 'array', items: { type: 'string' } },
      },
      required: ['scene_session_id', 'collection', 'objects'],
    },
  },
  {
    name: 'set_visibility',
    description: 'Exibe ou oculta um objeto na viewport.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        visible: { type: 'boolean' },
      },
      required: ['scene_session_id', 'name', 'visible'],
    },
  },
  {
    name: 'add_modifier',
    description: 'Adiciona um modificador não-destrutivo ao objeto (subdivision, mirror, array, bevel, solidify).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        type: { type: 'string', enum: ['subdivision', 'mirror', 'array', 'bevel', 'solidify'] },
        levels: { type: 'number' },
        count: { type: 'number' },
        offsetX: { type: 'number' },
        width: { type: 'number' },
      },
      required: ['scene_session_id', 'name', 'type'],
    },
  },
  {
    name: 'apply_modifier',
    description: 'Marca/aplica um modificador na malha.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        modifier_type: { type: 'string' },
      },
      required: ['scene_session_id', 'name', 'modifier_type'],
    },
  },
  {
    name: 'set_material',
    description: 'Configura parâmetros PBR do material de um objeto (cor base hex, roughness 0..1, metalness 0..1, emissive, emissiveIntensity).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string', description: 'Nome do objeto.' },
        baseColor: { type: 'string', description: 'Cor hexadecimal (ex: #4169E1).' },
        roughness: { type: 'number' },
        metalness: { type: 'number' },
        emissive: { type: 'string' },
        emissiveIntensity: { type: 'number' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'set_world',
    description: 'Configura iluminação/HDRI e cor de fundo do Mundo da cena.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        hdri: { type: 'string', enum: ['studio', 'night', 'sunset', 'none'] },
        color: { type: 'string' },
        strength: { type: 'number' },
      },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'render_preview',
    description: 'Gera um preview PNG da viewport para conferência.',
    parameters: {
      type: 'object',
      properties: { scene_session_id: { type: 'string' } },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'undo_last_agent_action',
    description: 'Desfaz a última ação registrada na pilha de histórico.',
    parameters: {
      type: 'object',
      properties: { scene_session_id: { type: 'string' } },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'ask_user',
    description: 'Pausa a execução e faz uma pergunta ao usuário com botões de opção no chat.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        question: { type: 'string' },
        options: { type: 'array', items: { type: 'string' } },
      },
      required: ['scene_session_id', 'question', 'options'],
    },
  },
  // PHASE 2-6 TOOLS: PAINT, BAKE, GENERATION, UV & DIRECTOR CAMERA
  {
    name: 'create_layered_material',
    description: 'Cria ou converte o material de um objeto para modo em camadas PBR com resolução 1K/2K/4K.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        resolution: { type: 'number', enum: [1024, 2048, 4096] },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'paint_layer_add',
    description: 'Adiciona uma camada de pintura (solid, procedural ou raster) ao material de um objeto.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        layer_name: { type: 'string' },
        kind: { type: 'string', enum: ['solid', 'procedural', 'raster'] },
        color: { type: 'string' },
        procedural_type: { type: 'string', enum: ['noise', 'brick', 'wood', 'scratched-metal', 'rust', 'fabric', 'marble'] },
        blend_mode: { type: 'string', enum: ['normal', 'multiply', 'screen', 'overlay', 'add', 'soft-light'] },
        opacity: { type: 'number' },
      },
      required: ['scene_session_id', 'object_name', 'layer_name'],
    },
  },
  {
    name: 'paint_layer_update',
    description: 'Atualiza cor, opacidade, visibilidade ou blendMode de uma camada de pintura existente.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        layer_name: { type: 'string' },
        color: { type: 'string' },
        opacity: { type: 'number' },
        visible: { type: 'boolean' },
        blend_mode: { type: 'string' },
      },
      required: ['scene_session_id', 'object_name', 'layer_name'],
    },
  },
  {
    name: 'paint_layer_remove',
    description: 'Remove uma camada de pintura de um objeto.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        layer_name: { type: 'string' },
      },
      required: ['scene_session_id', 'object_name', 'layer_name'],
    },
  },
  {
    name: 'bake_material',
    description: 'Executa Bake PBR da pilha de camadas de um objeto (Albedo, Roughness, Metalness, Normal).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        resolution: { type: 'number', enum: [1024, 2048, 4096] },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'generate_image',
    description: 'Gera uma imagem 2D ou textura via Gemini Image e opcionalmente aplica como camada de textura.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        prompt: { type: 'string' },
        apply_to_object: { type: 'string', description: 'Nome opcional de objeto para aplicar a imagem como textura.' },
      },
      required: ['scene_session_id', 'prompt'],
    },
  },
  {
    name: 'generate_3d_from_text',
    description: 'Gera um objeto 3D (malha customizada 2.5D via Gemini Relief) a partir de descrição textual e insere na cena.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        prompt: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['scene_session_id', 'prompt'],
    },
  },
  {
    name: 'generate_3d_from_image',
    description: 'Gera uma malha 3D a partir de uma imagem data-URL do moodboard/biblioteca.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        image_data_url: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['scene_session_id', 'image_data_url'],
    },
  },
  {
    name: 'unwrap_uv',
    description: 'Executa UV Unwrap automático em uma malha (box, angle, planar, cylindrical, spherical).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string' },
        method: { type: 'string', enum: ['box', 'angle', 'planar', 'cylindrical', 'spherical'] },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'add_shot',
    description: 'Cria um novo Shot cinematográfico no modo Câmera / Director.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string' },
        focal_length_mm: { type: 'number', enum: [14, 24, 35, 50, 85, 135] },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'set_focal_length',
    description: 'Define a distância focal em milímetros (14, 24, 35, 50, 85 ou 135 mm) do shot ativo.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        focal_length_mm: { type: 'number', enum: [14, 24, 35, 50, 85, 135] },
      },
      required: ['scene_session_id', 'focal_length_mm'],
    },
  },
  {
    name: 'add_camera_move',
    description: 'Adiciona um keyframe de câmera ao shot ativo em determinado tempo (segundos).',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        time_sec: { type: 'number' },
        pos: { type: 'array', items: { type: 'number' } },
        target: { type: 'array', items: { type: 'number' } },
      },
      required: ['scene_session_id', 'time_sec', 'pos', 'target'],
    },
  },
  {
    name: 'set_dof',
    description: 'Configura Depth of Field (abertura f-stop e distância de foco) no shot ativo.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        enabled: { type: 'boolean' },
        aperture: { type: 'number' },
        focus_distance: { type: 'number' },
      },
      required: ['scene_session_id', 'enabled'],
    },
  },
  {
    name: 'render_shot',
    description: 'Renderiza um frame PNG do shot ativo ou captura a vista de câmera.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
      },
      required: ['scene_session_id'],
    },
  },
  {
    name: 'apply_transform',
    description: 'Aplica rotação e escala diretamente nos vértices da malha (Ctrl+A), zerando rotação e definindo escala 1,1,1.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        name: { type: 'string', description: 'Nome do objeto MESH.' },
      },
      required: ['scene_session_id', 'name'],
    },
  },
  {
    name: 'create_animation',
    description: 'Cria uma animação base com keyframes (rotate, float ou orbit) em um objeto da cena.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome do objeto alvo.' },
        preset: { type: 'string', enum: ['rotate', 'float', 'orbit'] },
        duration_frames: { type: 'number' },
      },
      required: ['scene_session_id', 'object_name', 'preset'],
    },
  },
  {
    name: 'setup_rig_guides',
    description: 'Posiciona pontos-guia de Auto-Rig (Joint Markers com Mirror X) proporcionais ao bounding box de uma malha 3D.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha MESH alvo.' },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'generate_rig_from_guides',
    description: 'Gera a armature completa (ossos DEF + Bone Collections Blender 5.3+) a partir das guias de articulação da malha.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha MESH alvo.' },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'set_ik_target',
    description: 'Resolve cinemática inversa (2-Bone Analytical IK) para um membro (armL, armR, legL, legR) com alvo delta [x,y,z] e pole_angle_deg opcional.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha rigged.' },
        limb: { type: 'string', enum: ['armL', 'armR', 'legL', 'legR'] },
        target_delta: { type: 'array', items: { type: 'number' }, description: 'Deslocamento [x, y, z] em metros do efetuador.' },
        pole_angle_deg: { type: 'number', description: 'Ângulo opcional de Pole Target (cotovelo/joelho) em graus.' },
      },
      required: ['scene_session_id', 'object_name', 'limb', 'target_delta'],
    },
  },
  {
    name: 'pack_uv_islands',
    description: 'Empacota as ilhas UV de uma malha com margem segura para evitar sangramento na pintura PBR.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha MESH.' },
        margin: { type: 'number', description: 'Margem entre ilhas UV (padrão 0.02).' },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'apply_rigify_preset',
    description: 'Aplica um ciclo de animação procedural compatível com Action Slots do Blender 5.3+ (idle, walk, run, jump) em um personagem rigged.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha rigged.' },
        preset: { type: 'string', enum: ['idle', 'walk', 'run', 'jump'], description: 'Ciclo de animação desejado.' },
      },
      required: ['scene_session_id', 'object_name', 'preset'],
    },
  },
  {
    name: 'apply_foot_lock',
    description: 'Trava o contato dos pés da malha no plano do solo (Y=0) para eliminar deslizamento durante animações.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
        object_name: { type: 'string', description: 'Nome da malha.' },
        floor_y: { type: 'number', description: 'Altura do solo em metros (padrão 0).' },
      },
      required: ['scene_session_id', 'object_name'],
    },
  },
  {
    name: 'export_blender_53',
    description: 'Gera e baixa o script Python (bpy) de reconstrução completa da cena, Bone Collections, Action Slots e materiais Principled BSDF para Blender 5.3+.',
    parameters: {
      type: 'object',
      properties: {
        scene_session_id: { type: 'string' },
      },
      required: ['scene_session_id'],
    },
  },
];
