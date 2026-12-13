import * as THREE from 'three';
// JSZip carregado sob demanda
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { Scene, SceneObject } from '../store/types';
import { buildBufferGeometryFromSpec, buildStandardMaterialFromSpec } from './threeMeshBuilder';
import { getActiveMotionStudioState } from '../theatre/motionStudioBridge';

function buildThreeObject(obj: SceneObject, scene: Scene): THREE.Object3D | null {
  if (!obj.visible) return null;

  let node: THREE.Object3D;
  if (obj.type === 'MESH') {
    const geo = buildBufferGeometryFromSpec(obj);
    const matSpec = obj.materialId ? scene.materials[obj.materialId] : undefined;
    const hasVertexColors = Boolean(obj.geometry?.colors && obj.geometry.colors.length > 0);
    const mat = buildStandardMaterialFromSpec(matSpec, { hasVertexColors });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = obj.name;
    node = mesh;
  } else if (obj.type === 'LIGHT') {
    const color = new THREE.Color(obj.light?.color || '#ffffff');
    const intensity = obj.light?.intensity ?? 1.5;
    if (obj.light?.kind === 'sun') {
      node = new THREE.DirectionalLight(color, intensity);
    } else if (obj.light?.kind === 'spot') {
      node = new THREE.SpotLight(color, intensity, obj.light.distance || 35, obj.light.angle || Math.PI / 5);
    } else {
      node = new THREE.PointLight(color, intensity, obj.light?.distance || 35);
    }
    node.name = obj.name;
  } else {
    node = new THREE.Group();
    node.name = obj.name;
  }

  node.position.set(...obj.transform.pos);
  node.rotation.set(...obj.transform.rot);
  node.scale.set(...obj.transform.scale);
  return node;
}

export function buildExportGroupFromScene(scene: Scene): THREE.Group {
  const root = new THREE.Group();
  root.name = scene.name.replace(/\s+/g, '_') || 'Nexus3D_Scene';

  const nodeMap = new Map<string, THREE.Object3D>();
  Object.values(scene.objects).forEach(obj => {
    const built = buildThreeObject(obj, scene);
    if (built) nodeMap.set(obj.id, built);
  });

  Object.values(scene.objects).forEach(obj => {
    const node = nodeMap.get(obj.id);
    if (!node) return;
    const parentNode = obj.parentId ? nodeMap.get(obj.parentId) : undefined;
    if (parentNode) {
      parentNode.add(node);
    } else {
      root.add(node);
    }
  });

  return root;
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse(child => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach(m => {
        if (m) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.normalMap?.dispose();
          m.dispose();
        }
      });
    }
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSceneToGLTF(scene: Scene, binary = true): Promise<string> {
  return new Promise((resolve, reject) => {
    const group = buildExportGroupFromScene(scene);
    const exporter = new GLTFExporter();
    const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
    const ext = binary ? 'glb' : 'gltf';
    exporter.parse(
      group,
      result => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        const filename = `${safeName}.${ext}`;
        triggerDownload(blob, filename);
        disposeGroup(group);
        resolve(filename);
      },
      err => {
        disposeGroup(group);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
      { binary }
    );
  });
}

export function exportSceneToOBJ(scene: Scene): string {
  const group = buildExportGroupFromScene(scene);
  const objStr = new OBJExporter().parse(group);
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}.obj`;
  triggerDownload(new Blob([objStr], { type: 'text/plain' }), filename);
  disposeGroup(group);
  return filename;
}

export function exportSceneToSTL(scene: Scene): string {
  const group = buildExportGroupFromScene(scene);
  const stlStr = new STLExporter().parse(group, { binary: false }) as string;
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}.stl`;
  triggerDownload(new Blob([stlStr], { type: 'model/stl' }), filename);
  disposeGroup(group);
  return filename;
}

function hexToRgba01(hex: string | undefined, alpha = 1): [number, number, number, number] {
  const c = new THREE.Color(hex || '#4169E1');
  return [Number(c.r.toFixed(4)), Number(c.g.toFixed(4)), Number(c.b.toFixed(4)), alpha];
}

export function buildBlender53PythonScript(scene: Scene): string {
  const activeShot = scene.shots?.find(s => s.id === scene.activeShotId) || scene.shots?.[0];
  const payload = {
    name: scene.name,
    collections: scene.collections,
    fps: scene.animation?.fps ?? scene.render.fps ?? 24,
    world: {
      hdri: scene.world.hdri || 'studio',
      color: hexToRgba01(scene.world.color || '#121212', 1),
      strength: scene.world.strength ?? 1.0,
    },
    cameraDof: activeShot?.dof || { enabled: false, aperture: 2.8, focusDistance: 6.5 },
    materials: Object.values(scene.materials || {}).map(m => ({
      id: m.id,
      name: m.name,
      baseColor: hexToRgba01(m.pbr?.baseColor || '#cccccc', m.pbr?.opacity ?? 1),
      metallic: m.pbr?.metalness ?? 0,
      roughness: m.pbr?.roughness ?? 0.5,
      emissive: hexToRgba01(m.pbr?.emissive || '#000000', 1),
      emissiveIntensity: m.pbr?.emissiveIntensity ?? 0,
    })),
    objects: Object.values(scene.objects).map(obj => ({
      id: obj.id,
      name: obj.name,
      type: obj.type,
      collection: obj.collection,
      pos: obj.transform.pos,
      rot: obj.transform.rot,
      scale: obj.transform.scale,
      light: obj.light || null,
      camera: obj.camera || null,
      materialId: obj.materialId || null,
      materialSlots: obj.materialSlots || (obj.materialId ? [obj.materialId] : []),
      materialGroups: obj.geometry?.materialGroups || [],
      rig: obj.rig
        ? {
            preset: obj.rig.preset,
            bones: obj.rig.bones || [],
            boneCollections: obj.rig.boneCollections || [],
          }
        : null,
    })),
    keyframes: scene.animation?.keyframes || [],
    motionStudio: getActiveMotionStudioState(),
  };

  const jsonEmbedded = JSON.stringify(payload);

  return `"""
Nexus3D -> Blender 5.3+ Scene Package (Hybrid: GLB + Python overlay)
Compatible with Blender 5.3+ Action Slots, Bone Collections, Principled BSDF, World HDRI & Camera DOF.
Run inside Blender Scripting Workspace (Alt+P) or: blender --python this_file.py
Assumes 'modelo.glb' is in the same directory as this script.
"""
import json
import bpy
import os

SCENE_DATA = json.loads(${JSON.stringify(jsonEmbedded)})

def hex_col(col_arr):
    return (col_arr[0], col_arr[1], col_arr[2], col_arr[3] if len(col_arr) > 3 else 1.0)

def to_blender_vec(v):
    return (float(v[0]), -float(v[2]), float(v[1]))

def get_or_create_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col

def setup_world():
    w = SCENE_DATA.get("world")
    if not w:
        return
    world = bpy.context.scene.world or bpy.data.worlds.new("Nexus3D_World")
    bpy.context.scene.world = world
    # Blender 5.3+: use_nodes é default, não setar use_nodes = True (deprecated in 6.0)
    if hasattr(world, 'use_nodes') and bpy.app.version < (5, 3, 0):
        world.use_nodes = True
    if world.node_tree:
        bg = next((n for n in world.node_tree.nodes if n.type == 'BACKGROUND'), None)
        if bg:
            bg.inputs["Color"].default_value = hex_col(w["color"])
            bg.inputs["Strength"].default_value = float(w.get("strength", 1.0))
        # HDRI: se houver arquivo, criar Environment Texture -> Mapping -> Background
        hdri_name = w.get("hdri")
        if hdri_name and hdri_name != "studio":
            # Espera arquivo .hdr/.exr ao lado do script (pacote exportado)
            hdri_path = os.path.join(os.path.dirname(__file__), hdri_name)
            if os.path.exists(hdri_path):
                # Limpa nós existentes
                world.node_tree.nodes.clear()
                env_tex = world.node_tree.nodes.new('ShaderNodeTexEnvironment')
                env_tex.image = bpy.data.images.load(hdri_path)
                mapping = world.node_tree.nodes.new('ShaderNodeMapping')
                bg = world.node_tree.nodes.new('ShaderNodeBackground')
                out = world.node_tree.nodes.new('ShaderNodeOutputWorld')
                # Layout
                env_tex.location = (-400, 0)
                mapping.location = (-200, 0)
                bg.location = (0, 0)
                out.location = (200, 0)
                # Links
                links = world.node_tree.links
                links.new(env_tex.outputs[0], mapping.inputs[0])
                links.new(mapping.outputs[0], env_tex.inputs[0])
                links.new(env_tex.outputs[0], bg.inputs['Color'])
                links.new(bg.outputs[0], out.inputs['Surface'])
                # Strength
                bg.inputs['Strength'].default_value = float(w.get("strength", 1.0))

def setup_cameras_and_dof():
    dof_cfg = SCENE_DATA.get("cameraDof") or {}
    for o in SCENE_DATA.get("objects", []):
        if o["type"] != "CAMERA":
            continue
        obj = bpy.data.objects.get(o["name"])
        if not obj or obj.type != 'CAMERA':
            continue
        cam_data = obj.data
        if o.get("camera"):
            cam_data.lens = float(o["camera"].get("focalLengthMm", 50.0))
            cam_data.sensor_width = float(o["camera"].get("sensorWidth", 36.0))
            cam_data.clip_start = float(o["camera"].get("clipStart", 0.1))
            cam_data.clip_end = float(o["camera"].get("clipEnd", 1000.0))
        if dof_cfg.get("enabled"):
            cam_data.dof.use_dof = True
            cam_data.dof.aperture_fstop = float(dof_cfg.get("aperture", 2.8))
            cam_data.dof.focus_distance = float(dof_cfg.get("focusDistance", 6.5))

def setup_collections():
    for cname in SCENE_DATA.get("collections", []):
        get_or_create_collection(cname)
    # Move imported objects to correct collections
    for o in SCENE_DATA.get("objects", []):
        bobj = bpy.data.objects.get(o["name"])
        if bobj and o.get("collection"):
            col = get_or_create_collection(o["collection"])
            # Unlink from current collections
            for old_col in bobj.users_collection:
                old_col.objects.unlink(bobj)
            col.objects.link(bobj)

def setup_render():
    bpy.context.scene.render.fps = int(SCENE_DATA.get("fps", 24))
    bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'

def setup_materials_and_slots():
    mat_map = {}
    for m in SCENE_DATA.get("materials", []):
        bmat = bpy.data.materials.get(m["name"]) or bpy.data.materials.new(m["name"])
        if hasattr(bmat, "use_nodes") and bpy.app.version < (5, 3, 0):
            bmat.use_nodes = True
        if bmat.node_tree:
            bsdf = next((n for n in bmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = hex_col(m["baseColor"])
                bsdf.inputs["Metallic"].default_value = float(m.get("metallic", 0.0))
                bsdf.inputs["Roughness"].default_value = float(m.get("roughness", 0.5))
        mat_map[m["id"]] = bmat

    for o in SCENE_DATA.get("objects", []):
        if o.get("type") != "MESH":
            continue
        obj = bpy.data.objects.get(o["name"])
        if not obj or obj.type != "MESH":
            continue
        slots = o.get("materialSlots") or []
        if slots:
            obj.data.materials.clear()
            for slot_id in slots:
                bmat = mat_map.get(slot_id)
                if bmat:
                    obj.data.materials.append(bmat)
        groups = o.get("materialGroups") or []
        if groups and hasattr(obj.data, "polygons"):
            for grp in groups:
                mat_idx = int(grp.get("materialIndex", 0))
                tri_start = int(grp.get("start", 0)) // 3
                tri_count = max(1, int(grp.get("count", 0)) // 3)
                for poly_idx in range(tri_start, min(tri_start + tri_count, len(obj.data.polygons))):
                    obj.data.polygons[poly_idx].material_index = mat_idx

def setup_rigs_and_bone_collections():
    for o in SCENE_DATA.get("objects", []):
        rig = o.get("rig")
        if not rig:
            continue
        arm_name = f"{o['name']}_Armature"
        arm_obj = bpy.data.objects.get(arm_name)
        if not arm_obj:
            arm_data = bpy.data.armatures.new(arm_name)
            arm_obj = bpy.data.objects.new(arm_name, arm_data)
            bpy.context.scene.collection.objects.link(arm_obj)
        else:
            arm_data = arm_obj.data
        if hasattr(arm_data, "collections"):
            for bc in rig.get("boneCollections", []):
                cname = bc.get("name", "Bones")
                if cname not in arm_data.collections:
                    bcol = arm_data.collections.new(cname)
                    bcol.is_visible = bool(bc.get("visible", True))

def apply_override_transforms():
    for o in SCENE_DATA.get("objects", []):
        obj = bpy.data.objects.get(o["name"])
        if not obj:
            continue
        p = o["pos"]
        obj.location = (p[0], -p[2], p[1])
        obj.rotation_euler = (o["rot"][0], o["rot"][2], o["rot"][1])
        obj.scale = tuple(o["scale"])

def run_import():
    # 1. Importa GLB (malhas, UVs, vertex groups, armatures, actions, PBR)
    glb_path = os.path.join(os.path.dirname(__file__), "modelo.glb")
    if not os.path.exists(glb_path):
        print("ERROR: modelo.glb não encontrado ao lado do script")
        return
    bpy.ops.import_scene.gltf(filepath=glb_path)
    
def setup_motion_studio_keyframes():
    ms = SCENE_DATA.get("motionStudio")
    if not ms or not isinstance(ms, dict):
        return
    sheets = ms.get("sheets", {})
    for sheet_name, sheet_data in sheets.items():
        seq = sheet_data.get("sequence", {})
        fps = float(seq.get("fps", SCENE_DATA.get("fps", 30)))
        objs = sheet_data.get("objects", {})
        for obj_name, obj_data in objs.items():
            clean_name = obj_name.replace(" [Rig]", "").replace(" [MoGraph]", "")
            bobj = bpy.data.objects.get(clean_name) or bpy.data.objects.get(obj_name)
            if not bobj:
                bmesh = bpy.data.meshes.new(f"{clean_name}_Mesh")
                bobj = bpy.data.objects.new(clean_name, bmesh)
                bpy.context.scene.collection.objects.link(bobj)
            if not bobj.animation_data:
                bobj.animation_data_create()
            action = bpy.data.actions.new(name=f"{clean_name}_{sheet_name}_Action")
            bobj.animation_data.action = action
            if hasattr(action, "slots") and len(action.slots) > 0:
                bobj.animation_data.action_slot = action.slots[0]

            tracks = obj_data.get("tracks", {})
            axis_map = {
                "position.x": ("location", 0, 1.0),
                "position.y": ("location", 2, 1.0),
                "position.z": ("location", 1, -1.0),
                "rotation.x": ("rotation_euler", 0, 1.0),
                "rotation.y": ("rotation_euler", 2, 1.0),
                "rotation.z": ("rotation_euler", 1, 1.0),
                "scale.x": ("scale", 0, 1.0),
                "scale.y": ("scale", 2, 1.0),
                "scale.z": ("scale", 1, 1.0),
            }
            for prop_path, kfs in tracks.items():
                if prop_path not in axis_map or not isinstance(kfs, list):
                    continue
                data_path, arr_idx, sign = axis_map[prop_path]
                for kf in kfs:
                    val = kf.get("value")
                    if not isinstance(val, (int, float)):
                        continue
                    frame = round(float(kf.get("time", 0.0)) * fps) + 1
                    arr = getattr(bobj, data_path)
                    arr[arr_idx] = float(val) * sign
                    bobj.keyframe_insert(data_path=data_path, index=arr_idx, frame=frame)
                    # Aplica interpolação e handles Bezier
                    fcurves = getattr(action, "fcurves", None)
                    if fcurves:
                        fc = fcurves.find(data_path, index=arr_idx)
                        if fc and len(fc.keyframe_points) > 0:
                            kp = fc.keyframe_points[-1]
                            easing = kf.get("easing") or {}
                            if easing.get("kind") == "preset" and easing.get("name") == "step":
                                kp.interpolation = 'CONSTANT'
                            elif easing.get("kind") == "preset" and easing.get("name") == "linear":
                                kp.interpolation = 'LINEAR'
                            else:
                                kp.interpolation = 'BEZIER'
                                kp.handle_left_type = 'FREE'
                                kp.handle_right_type = 'FREE'
                                x1 = float(easing.get("x1", 0.42))
                                y1 = float(easing.get("y1", 0.0))
                                x2 = float(easing.get("x2", 0.58))
                                y2 = float(easing.get("y2", 1.0))
                                kp.handle_left = (frame - (1.0 - x2) * 5.0, kp.co[1] - (1.0 - y2))
                                kp.handle_right = (frame + x1 * 5.0, kp.co[1] + y1)

    # 2. Aplica overlay Python (Materials/Slots, Rigs/Bone Collections, Motion Studio Keyframes/Bezier, World/HDRI, Cameras/DOF, Collections, Render)
    setup_materials_and_slots()
    setup_rigs_and_bone_collections()
    setup_motion_studio_keyframes()
    setup_world()
    setup_cameras_and_dof()
    setup_collections()
    setup_render()
    apply_override_transforms()
    
    print("Nexus3D -> Blender 5.3+ hybrid import finished!")

run_import()
print("Nexus3D -> Blender 5.3+ import finished!")
`;
}

export function exportSceneToBlender53Python(scene: Scene): string {
  const script = buildBlender53PythonScript(scene);
  const safeName = scene.name.replace(/\s+/g, '_') || 'cena_nexus3d';
  const filename = `${safeName}_blender53.py`;
  triggerDownload(new Blob([script], { type: 'text/x-python' }), filename);
  return filename;
}

export async function exportSceneToLabActionsZip(scene: Scene): Promise<string> {
  const group = buildExportGroupFromScene(scene);
  const exporter = new GLTFExporter();
  const safeName = scene.name.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'cena_nexus3d';

  try {
    const [glbBuffer, gltfJson] = await Promise.all([
      new Promise<ArrayBuffer>((resolve, reject) => {
        exporter.parse(
          group,
          res => {
            if (res instanceof ArrayBuffer) resolve(res);
            else reject(new Error('GLB export expected binary ArrayBuffer'));
          },
          err => reject(err instanceof Error ? err : new Error(String(err))),
          { binary: true }
        );
      }),
      new Promise<Record<string, unknown>>((resolve, reject) => {
        exporter.parse(
          group,
          res => {
            if (res instanceof ArrayBuffer) {
              reject(new Error('GLTF export expected JSON object'));
            } else {
              resolve(res as Record<string, unknown>);
            }
          },
          err => reject(err instanceof Error ? err : new Error(String(err))),
          { binary: false }
        );
      }),
    ]);

    const JSZip = (await import('jszip')).default; const zip = new JSZip();
    zip.file('modelo.glb', glbBuffer);
    zip.file('scene.gltf', JSON.stringify(gltfJson, null, 2));
    zip.file('blender_5_3_plus/import_nexus_blender53.py', buildBlender53PythonScript(scene));
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          generator: 'Nexus3D Studio + LabActions / AL3D Engine',
          blenderCompatibility: '5.3+',
          exportedAt: new Date().toISOString(),
          sceneName: scene.name,
          fps: scene.animation?.fps ?? scene.render.fps ?? 24,
          collections: scene.collections,
          objectsCount: Object.keys(scene.objects).length,
          materialsCount: Object.keys(scene.materials).length,
          keyframesCount: scene.animation?.keyframes?.length ?? 0,
        },
        null,
        2
      )
    );

    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const filename = `${safeName}_labactions_studio.zip`;
    triggerDownload(zipBlob, filename);
    return filename;
  } finally {
    disposeGroup(group);
  }
}

