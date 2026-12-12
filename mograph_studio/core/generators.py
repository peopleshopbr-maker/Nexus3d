"""Geradores não destrutivos: Texto 3D Paramétrico e Null Group (estilo C4D).

* Texto: FONT + pilha de modificadores Weld → Bevel(Bevel do próprio Curve) →
  Weighted Normal, com Remesh opcional protegido por voxel mínimo seguro.
* Null Group: Empty organizador que parenta a seleção preservando transformações
  globais (equivalente ao "Null" do Cinema 4D).
"""

from __future__ import annotations

from typing import Optional

import bpy
from bpy.props import BoolProperty, EnumProperty, FloatProperty, IntProperty, StringProperty
from mathutils import Matrix

from . import ng_utils as NG

# Trava de segurança do Remesh: abaixo de 0.01 m a densidade explode em RAM.
VOXEL_MIN_SAFE = 0.01
VOXEL_MAX_SAFE = 0.5

# Modificadores de propriedade exclusiva do add-on (nunca tocamos nos do usuário).
MANAGED_MODIFIERS = ("MGS Weld", "MGS Remesh", "MGS Weighted Normal")


def _is_parametric_text(obj: Optional[bpy.types.Object]) -> bool:
    return obj is not None and obj.type == "FONT" and bool(obj.get("mgs_parametric_text"))


def _weighted_normal_supported(obj: bpy.types.Object) -> bool:
    """Weighted Normal só é exposto em objetos MESH (não em FONT/CURVE)."""
    return obj.data is not None and isinstance(obj.data, bpy.types.Mesh)


def _remove_managed_modifiers(obj: bpy.types.Object) -> None:
    for name in MANAGED_MODIFIERS:
        mod = obj.modifiers.get(name)
        if mod is not None:
            obj.modifiers.remove(mod)


def apply_text_stack(obj: bpy.types.Object) -> None:
    """Mantém a pilha de modificadores do texto numa ordem determinística.

    Em objetos ``FONT`` o Blender não expõe o modificador WEIGHTED_NORMAL
    (``modifiers.new`` devolve ``None`` na 5.3). Por isso o nó é aplicado apenas
    quando há malha de fato (texto convertido), evitando ``AttributeError`` no
    toggle ``use_weighted_normal``.
    """
    settings = obj.mgs_text
    # Remove apenas os modificadores que gerenciamos, preservando os do usuário.
    _remove_managed_modifiers(obj)

    if settings.use_weld:
        weld = obj.modifiers.new("MGS Weld", "WELD")
        if weld is not None:
            weld.merge_threshold = max(0.0001, settings.weld_threshold)

    if settings.use_remesh:
        remesh = obj.modifiers.new("MGS Remesh", "REMESH")
        if remesh is not None:
            remesh.mode = "VOXEL"
            remesh.voxel_size = max(VOXEL_MIN_SAFE, min(VOXEL_MAX_SAFE, settings.voxel_size))
            remesh.use_smooth_shade = True

    if settings.use_weighted_normal:
        if _weighted_normal_supported(obj):
            wn = obj.modifiers.new("MGS Weighted Normal", "WEIGHTED_NORMAL")
            if wn is not None:
                wn.keep_sharp = True
                wn.weight = 50
        elif obj.type == "FONT":
            wn_gn = obj.modifiers.new("MGS Weighted Normal", "NODES")
            if wn_gn is not None:
                ng_name = "MGS_Font_WeightedNormal_NG"
                ng = bpy.data.node_groups.get(ng_name)
                if ng is None:
                    ng = bpy.data.node_groups.new(ng_name, "GeometryNodeTree")
                    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
                    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
                    n_in = ng.nodes.new("NodeGroupInput")
                    n_out = ng.nodes.new("NodeGroupOutput")
                    n_smooth = ng.nodes.new("GeometryNodeSetShadeSmooth")
                    n_smooth.inputs["Shade Smooth"].default_value = True
                    n_split = ng.nodes.new("GeometryNodeSplitEdges")
                    n_angle = ng.nodes.new("GeometryNodeInputMeshEdgeAngle")
                    n_gt = ng.nodes.new("FunctionNodeCompare")
                    n_gt.data_type = "FLOAT"
                    n_gt.operation = "GREATER_THAN"
                    n_gt.inputs["B"].default_value = 0.610865
                    ng.links.new(n_in.outputs[0], n_smooth.inputs["Geometry"])
                    ng.links.new(n_smooth.outputs["Geometry"], n_split.inputs["Mesh"])
                    ng.links.new(n_angle.outputs["Unsigned Angle"], n_gt.inputs["A"])
                    ng.links.new(n_gt.outputs["Result"], n_split.inputs["Selection"])
                    ng.links.new(n_split.outputs["Mesh"], n_out.inputs[0])
                wn_gn.node_group = ng


def sync_text_curve(obj: bpy.types.Object) -> None:
    """Empurra os parâmetros da UI para o Curve (sem recriar o objeto)."""
    settings = obj.mgs_text
    curve = obj.data
    if not isinstance(curve, bpy.types.TextCurve):
        return
    if curve.body != settings.text:
        curve.body = settings.text
    curve.size = max(0.01, settings.size)
    curve.extrude = max(0.0, settings.extrude)
    curve.bevel_depth = max(0.0, settings.bevel_depth)
    curve.bevel_resolution = max(0, min(8, settings.bevel_resolution))
    curve.offset = settings.offset
    curve.align_x = settings.align_x
    curve.align_y = "TOP_BASELINE"
    if settings.font is not None:
        curve.font = settings.font
    # Weighted Normal exige faces trianguladas consistentes; a pilha é reaplicada.
    apply_text_stack(obj)


def _get_voxel_size(self) -> float:
    return float(self.get("voxel_size", 0.05))


def _set_voxel_size(self, value: float) -> None:
    self["voxel_size"] = max(VOXEL_MIN_SAFE, min(VOXEL_MAX_SAFE, float(value)))


def _clamp_voxel_size(self, curr_val, new_val, is_set):
    return max(VOXEL_MIN_SAFE, min(VOXEL_MAX_SAFE, new_val))

class MGS_TextSettings(bpy.types.PropertyGroup):
    """Parâmetros expostos do Texto 3D Paramétrico."""

    text: StringProperty(name="Texto", default="MoGraph", update=_on_change)
    size: FloatProperty(name="Tamanho", default=1.0, soft_min=0.05, soft_max=10.0,
                        update=_on_change)
    extrude: FloatProperty(name="Profundidade", default=0.12, soft_min=0.0, soft_max=2.0,
                           update=_on_change)
    bevel_depth: FloatProperty(name="Bevel", default=0.012, soft_min=0.0, soft_max=0.3,
                               update=_on_change)
    bevel_resolution: IntProperty(name="Segmentos Bevel", default=2, min=0, max=8,
                                  update=_on_change)
    offset: FloatProperty(name="Espaçamento", default=0.0, soft_min=-0.5, soft_max=0.5,
                          update=_on_change)
    align_x: EnumProperty(
        name="Alinhamento",
        items=(("LEFT", "Esquerda", ""), ("CENTER", "Centro", ""), ("RIGHT", "Direita", "")),
        default="CENTER",
        update=_on_change,
    )
    font: bpy.props.PointerProperty(name="Fonte", type=bpy.types.VectorFont,
                                    update=_on_change)

    use_weld: BoolProperty(name="Weld", default=True, update=_on_change)
    weld_threshold: FloatProperty(name="Weld Threshold", default=0.0005, min=0.0001, max=0.05,
                                  update=_on_change)
    use_remesh: BoolProperty(name="Remesh", default=False, update=_on_change)
    voxel_size: FloatProperty(
        name="Voxel Size",
        default=0.05,
        min=VOXEL_MIN_SAFE,
        max=VOXEL_MAX_SAFE,
        soft_min=VOXEL_MIN_SAFE,
        soft_max=0.2,
        set_transform=_clamp_voxel_size,
        description=f"Mínimo seguro: {VOXEL_MIN_SAFE} m (evita congelar RAM/VRAM)",
        update=_on_change,
    )
    use_weighted_normal: BoolProperty(name="Weighted Normal", default=True,
                                      update=_on_change)


_IN_TEXT_UPDATE = False

def _on_change(settings: MGS_TextSettings, context=None) -> None:
    global _IN_TEXT_UPDATE
    if _IN_TEXT_UPDATE:
        return
    _IN_TEXT_UPDATE = True
    try:
        if settings.get("voxel_size", 0.05) < VOXEL_MIN_SAFE:
            settings["voxel_size"] = VOXEL_MIN_SAFE
        obj = settings.id_data
        if isinstance(obj, bpy.types.Object) and obj.type == "FONT":
            sync_text_curve(obj)
    finally:
        _IN_TEXT_UPDATE = False


class MGS_OT_create_parametric_text(bpy.types.Operator):
    """Cria um Texto 3D Paramétrico com pilha não destrutiva"""

    bl_idname = "mgs.create_parametric_text"
    bl_label = "Texto 3D Paramétrico"
    bl_description = "Cria um texto com Weld + Bevel + Weighted Normal (e Remesh opcional seguro)"
    bl_options = {"REGISTER", "UNDO"}

    text: StringProperty(name="Texto", default="MoGraph")
    size: FloatProperty(name="Tamanho", default=1.0, min=0.01)

    def execute(self, context):
        curve = bpy.data.curves.new(name="MoGraph Text", type="FONT")
        curve.body = self.text
        curve.size = max(0.01, self.size)
        curve.extrude = 0.12
        curve.bevel_depth = 0.012
        curve.bevel_resolution = 2
        curve.align_x = "CENTER"

        obj = bpy.data.objects.new("MoGraph Text", curve)
        obj.location = context.scene.cursor.location
        obj["mgs_parametric_text"] = True
        context.scene.collection.objects.link(obj)

        # Define os defaults no PropertyGroup antes de montar a pilha.
        settings = obj.mgs_text
        settings.text = self.text
        settings.size = max(0.01, self.size)
        apply_text_stack(obj)

        for o in context.selected_objects:
            o.select_set(False)
        obj.select_set(True)
        context.view_layer.objects.active = obj
        self.report({"INFO"}, "Texto 3D Paramétrico criado (pilha não destrutiva).")
        return {"FINISHED"}


class MGS_OT_create_null_group(bpy.types.Operator):
    """Cria um Null Group e parenta a seleção preservando transformações"""

    bl_idname = "mgs.create_null_group"
    bl_label = "Null Group"
    bl_description = "Cria um Empty organizador e parenta os objetos selecionados mantendo posição global"
    bl_options = {"REGISTER", "UNDO"}

    name: StringProperty(name="Nome", default="Null")

    @classmethod
    def poll(cls, context):
        return len(context.selected_objects) > 0

    def execute(self, context):
        selected = list(context.selected_objects)
        if not selected:
            self.report({"WARNING"}, "Selecione ao menos um objeto para agrupar.")
            return {"CANCELLED"}

        null = bpy.data.objects.new(self.name or "Null", None)
        null.empty_display_type = "PLAIN_AXES"
        null.empty_display_size = 0.5
        # O Null nasce na média da seleção para não deslocar o grupo.
        total = [0.0, 0.0, 0.0]
        for o in selected:
            loc = o.matrix_world.translation
            total[0] += loc.x
            total[1] += loc.y
            total[2] += loc.z
        null.location = (total[0] / len(selected), total[1] / len(selected), total[2] / len(selected))
        context.scene.collection.objects.link(null)

        # Preserva o mundo: matrix_basis é relativa ao pai, não ao mundo.
        bpy.context.view_layer.update()
        null_inv = null.matrix_world.inverted()
        for o in selected:
            world = o.matrix_world.copy()
            o.parent = null
            o.matrix_parent_inverse = Matrix.Identity(4)
            o.matrix_basis = null_inv @ world
        bpy.context.view_layer.update()

        for o in context.selected_objects:
            o.select_set(False)
        null.select_set(True)
        context.view_layer.objects.active = null
        self.report({"INFO"}, f"Null Group '{null.name}' criado com {len(selected)} objeto(s).")
        return {"FINISHED"}


class MGS_OT_select_children(bpy.types.Operator):
    """Seleciona todos os filhos diretos do objeto ativo"""

    bl_idname = "mgs.select_children"
    bl_label = "Selecionar Filhos"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        parent = context.active_object
        if parent is None:
            return {"CANCELLED"}
        children = [o for o in context.scene.objects if o.parent == parent]
        for o in context.selected_objects:
            o.select_set(False)
        for child in children:
            child.select_set(True)
        if children:
            context.view_layer.objects.active = children[0]
        return {"FINISHED"}


_CLASSES = (
    MGS_TextSettings,
    MGS_OT_create_parametric_text,
    MGS_OT_create_null_group,
    MGS_OT_select_children,
)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Object.mgs_text = bpy.props.PointerProperty(type=MGS_TextSettings)


def unregister() -> None:
    if hasattr(bpy.types.Object, "mgs_text"):
        delattr(bpy.types.Object, "mgs_text")
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
