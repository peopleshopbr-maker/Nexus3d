"""Exportador otimizado para WebGL/Three.js (.GLB).

Estratégia segura (nunca corromper a cena de trabalho):
  1. Cria coleções/objetos TEMPORÁRIOS numa coleção `MGS_ExportTemp`.
  2. Converte instâncias de Geometry Nodes (Cloners) em malhas REAIS via
     `bpy.data.meshes.new_from_object(..., depsgraph=...)` — o único caminho
     estável (não depende de operadores de contexto frágeis).
  3. Exporta com glTF 2.0 (PBR, câmeras, luzes) — Draco correto para glTF.
  4. Remove TODOS os objetos/malhas/coleções temporárias no `finally`.

Nenhum dado do usuário é tocado: os cloners continuam vivos e parametrizados
dentro do .blend após a exportação.
"""

from __future__ import annotations

from typing import Optional

import bpy
from bpy.props import BoolProperty, StringProperty

TEMP_COLLECTION = "MGS_ExportTemp"


def _scene_depsgraph(context: bpy.types.Context):
    return context.evaluated_depsgraph_get()


def _new_temp_collection(scene: bpy.types.Scene) -> bpy.types.Collection:
    coll = bpy.data.collections.new(TEMP_COLLECTION)
    scene.collection.children.link(coll)
    return coll


def bake_geometry_objects(context: bpy.types.Context, objects, temp_coll: bpy.types.Collection):
    """Converte objetos com modificadores/instâncias em malhas reais temporárias.

    Retorna a lista de malhas temporárias criadas (para remoção no finally).
    """
    depsgraph = _scene_depsgraph(context)
    created_meshes: list[bpy.types.Mesh] = []

    for obj in objects:
        if obj.type not in {"MESH", "FONT", "CURVE", "SURFACE", "META", "EMPTY"}:
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = None
        if obj.type != "EMPTY":
            try:
                mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True,
                                                       depsgraph=depsgraph)
            except (RuntimeError, TypeError):
                mesh = None
        if mesh is None or len(mesh.vertices) == 0:
            if mesh is not None:
                bpy.data.meshes.remove(mesh)
            import bmesh
            bm = bmesh.new()
            inv_parent = obj.matrix_world.inverted()
            for inst in depsgraph.object_instances:
                if inst.is_instance and inst.parent and inst.parent.original == obj:
                    inst_mesh = inst.object.to_mesh()
                    if inst_mesh is not None and len(inst_mesh.vertices) > 0:
                        tmp = inst_mesh.copy()
                        tmp.transform(inv_parent @ inst.matrix_world)
                        bm.from_mesh(tmp)
                        bpy.data.meshes.remove(tmp)
                    inst.object.to_mesh_clear()
            if len(bm.verts) == 0:
                bm.free()
                continue
            mesh = bpy.data.meshes.new(f"MGS_Bake_{obj.name}_Data")
            bm.to_mesh(mesh)
            bm.free()
        created_meshes.append(mesh)

        proxy = bpy.data.objects.new(f"MGS_Bake_{obj.name}", mesh)
        proxy.matrix_world = obj.matrix_world.copy()
        # Preserva material slots (cada face mantém material_index).
        for i, slot in enumerate(obj.material_slots):
            if slot.material is not None:
                if i < len(proxy.material_slots):
                    proxy.material_slots[i].material = slot.material
                else:
                    proxy.data.materials.append(slot.material)
        temp_coll.objects.link(proxy)

    return created_meshes


def _cleanup(context: bpy.types.Context, temp_coll: Optional[bpy.types.Collection],
             meshes: list[bpy.types.Mesh]) -> None:
    """Remove tudo o que a exportação alocou, mesmo em caso de exceção."""
    for mesh in meshes:
        try:
            if mesh is not None and mesh.users == 0:
                bpy.data.meshes.remove(mesh)
        except (RuntimeError, ReferenceError):
            pass
    if temp_coll is not None:
        for obj in list(temp_coll.objects):
            data = obj.data if obj.type == "MESH" else None
            try:
                bpy.data.objects.remove(obj, do_unlink=True)
            except (RuntimeError, ReferenceError):
                pass
            if isinstance(data, bpy.types.Mesh) and data.users == 0:
                try:
                    bpy.data.meshes.remove(data)
                except (RuntimeError, ReferenceError):
                    pass
        try:
            bpy.data.collections.remove(temp_coll)
        except (RuntimeError, ReferenceError):
            pass


class MGS_OT_export_web_glb(bpy.types.Operator):
    """Exporta a seleção (ou a cena) para .GLB pronto para WebGL/Three.js"""

    bl_idname = "mgs.export_web_glb"
    bl_label = "Exportar GLB para Web"
    bl_description = "Bake temporário de cloners e modificadores, exporta glTF 2.0 e limpa a memória"
    bl_options = {"REGISTER", "UNDO"}

    filepath: StringProperty(name="Arquivo", subtype="FILE_PATH", default="//mograph_export.glb")
    only_selected: BoolProperty(name="Apenas Selecionados", default=True)
    bake_animations: BoolProperty(name="Bake Animações", default=True)
    draco: BoolProperty(name="Compressão Draco", default=True)

    def invoke(self, context, event):
        if not self.filepath or self.filepath == "//mograph_export.glb":
            blend = bpy.data.filepath
            if blend:
                base = blend.rsplit("\\", 1)[-1].rsplit("/", 1)[-1].rsplit(".", 1)[0]
                self.filepath = f"//{base}_mograph.glb"
            else:
                self.filepath = "//mograph_export.glb"
        context.window_manager.fileselect_add(self)
        return {"RUNNING_MODAL"}

    def execute(self, context):
        target_path = bpy.path.abspath(self.filepath)
        if not target_path.lower().endswith(".glb"):
            target_path += ".glb"

        selected = list(context.selected_objects)
        want_selected = self.only_selected and bool(selected)
        if want_selected:
            export_objects = selected
        else:
            export_objects = [o for o in context.scene.objects if o.type in {"MESH", "FONT", "CURVE", "EMPTY"}]

        temp_coll: Optional[bpy.types.Collection] = None
        created_meshes: list[bpy.types.Mesh] = []
        hidden_before: list[bpy.types.Object] = []

        try:
            temp_coll = _new_temp_collection(context.scene)
            created_meshes = bake_geometry_objects(context, export_objects, temp_coll)

            baked_names = {o.name for o in temp_coll.objects}
            if want_selected:
                # Só os bakes (e Empties de controle) da seleção vão para o .glb.
                for obj in context.scene.objects:
                    if obj.type in {"MESH", "FONT", "CURVE"} and obj.name not in baked_names:
                        obj.hide_set(True)
                        obj.hide_render = True
                        hidden_before.append(obj)

                export_objects = [o for o in context.scene.objects if o.name in baked_names]

            if not export_objects and not temp_coll.objects:
                self.report({"WARNING"}, "Nada para exportar.")
                return {"CANCELLED"}

            # Seleção final só com os temporários (sem tocar na seleção do usuário
            # depois de restaurar — a seleção não é dado persistente).
            for o in context.selected_objects:
                o.select_set(False)
            for o in temp_coll.objects:
                o.select_set(True)

            bpy.ops.export_scene.gltf(
                filepath=target_path,
                export_format="GLB",
                use_selection=True,
                use_visible=False,
                export_apply=False if not self.bake_animations else True,
                export_animations=self.bake_animations,
                export_cameras=True,
                export_lights=True,
                export_materials="EXPORT",
                export_draco_mesh_compression_enable=self.draco,
                export_yup=True,
            )
            self.report({"INFO"}, f"GLB exportado para {target_path}")
            return {"FINISHED"}
        except RuntimeError as exc:
            self.report({"ERROR"}, f"Falha ao exportar GLB: {exc}")
            return {"CANCELLED"}
        finally:
            # Restaura visibilidade do que foi escondido temporariamente.
            for obj in hidden_before:
                try:
                    obj.hide_set(False)
                    obj.hide_render = False
                except (RuntimeError, ReferenceError):
                    pass
            _cleanup(context, temp_coll, created_meshes)
            for obj in context.selected_objects:
                if obj.get("mgs_owner") is None and obj.name.startswith("MGS_Bake_"):
                    try:
                        obj.select_set(False)
                    except (RuntimeError, ReferenceError):
                        pass


_CLASSES = (MGS_OT_export_web_glb,)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)


def unregister() -> None:
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
    # Garante que nenhuma coleção temporária órfã sobreviva ao unregister.
    leftover = bpy.data.collections.get(TEMP_COLLECTION)
    if leftover is not None:
        _cleanup(bpy.context, leftover, [])
