"""Effectors MoGraph: Plain, Random e Delay/Spring (Simulation Zone).

Cada Effector é um Empty esférico que serve de *Field / Falloff* visual. A lista
de Effectors fica no controlador (`control.mograph_effectors`) e a cadeia de nós
é reconstruída **apenas** quando a lista muda (add/remove/reorder/toggle). Os
sliders de cada Effector (força, raio, seed, mola) vão para sockets expostos no
MODIFICADOR do cloner — mexer num slider não recria a árvore.
"""

from __future__ import annotations

from typing import Optional

import bpy
from bpy.props import BoolProperty, CollectionProperty, EnumProperty, FloatProperty, IntProperty, PointerProperty, StringProperty

from . import cloners as CL
from . import ng_utils as NG

EFFECTOR_KINDS = {
    "PLAIN": ("Plain", "Planar", "Aplica Posição/Rotação/Escala pelo falloff do Empty"),
    "RANDOM": ("Random", "Random", "Variação aleatória modulada pelo falloff"),
    "DELAY": ("Delay / Spring", "Simulation", "Inércia e mola via Simulation Zone"),
}

# Segurança: raio mínimo evita divisão por zero no falloff; força máxima limita
# deslocamentos absurdos que travariam a viewport.
MIN_RADIUS = 0.001
MAX_FORCE = 100.0


class MGS_EffectorEntry(bpy.types.PropertyGroup):
    """Entrada da UIList de Effectors (referencia o Empty de campo)."""

    kind: EnumProperty(
        name="Tipo",
        items=(
            ("PLAIN", "Plain", "Effector Planar (Pos/Rot/Escala)"),
            ("RANDOM", "Random", "Effector de Variação Aleatória"),
            ("DELAY", "Delay / Spring", "Simulação de Inércia (Simulation Zone)"),
        ),
        default="PLAIN",
        update=_on_list_mutated,
    )

    field_object: PointerProperty(
        name="Campo",
        type=bpy.types.Object,
        description="Empty esférico usado como Field / Falloff",
        update=_on_list_mutated,
    )

    enabled: BoolProperty(
        name="Ativo",
        default=True,
        description="Silenciar / ativar este Effector",
        update=_on_list_mutated,
    )

    name: StringProperty(name="Nome", default="Effector")

    # -- Parâmetros ajustáveis ao vivo (sincronizados com sockets do modificador) --
    strength: FloatProperty(name="Força", default=1.0, soft_min=0.0, soft_max=5.0,
                            update=_on_slider_mutated)
    offset: FloatProperty(name="Offset", subtype="DISTANCE", default=0.0, soft_min=-10.0, soft_max=10.0,
                          update=_on_slider_mutated)
    rot_x: FloatProperty(name="Rot X", subtype="ANGLE", default=0.0,
                         update=_on_slider_mutated)
    rot_y: FloatProperty(name="Rot Y", subtype="ANGLE", default=0.0,
                         update=_on_slider_mutated)
    rot_z: FloatProperty(name="Rot Z", subtype="ANGLE", default=0.0,
                         update=_on_slider_mutated)
    scale: FloatProperty(name="Escala", default=1.0, soft_min=0.0, soft_max=3.0,
                         update=_on_slider_mutated)
    falloff_inner: FloatProperty(name="Raio Interno", subtype="DISTANCE", default=0.5,
                                 soft_min=0.0, soft_max=10.0,
                                 update=_on_slider_mutated)
    falloff_outer: FloatProperty(name="Raio Externo", subtype="DISTANCE", default=2.0,
                                 min=MIN_RADIUS, soft_min=0.0, soft_max=20.0,
                                 update=_on_slider_mutated)

    random_seed: IntProperty(name="Seed", default=0, min=0, max=99999,
                             update=_on_slider_mutated)
    random_amount: FloatProperty(name="Intensidade", default=0.5, min=0.0, max=10.0,
                                 update=_on_slider_mutated)

    spring: FloatProperty(name="Spring", default=0.35, min=0.0, max=0.999,
                          description="Força da mola (0 = colado, próximo de 1 = muito leve)",
                          update=_on_slider_mutated)


def get_controller(scene: Optional[bpy.types.Scene], obj: Optional[bpy.types.Object]) -> Optional[bpy.types.Object]:
    """Resolve qual cloner governa um objeto (controller direto ou Empty de campo)."""
    if obj is None:
        return None
    if CL.is_cloner(obj):
        return obj
    owner_name = obj.get("mgs_owner")
    if owner_name:
        owner = bpy.data.objects.get(owner_name)
        if owner is not None and CL.is_cloner(owner):
            return owner
    return None


# --------------------------------------------------------------------------- #
#  Mutação da lista (rebuild) e dos sliders (sem rebuild)
# --------------------------------------------------------------------------- #

def _on_list_mutated(entry: MGS_EffectorEntry, context) -> None:
    controller = get_controller(getattr(context, "scene", None), entry.id_data)
    if controller is not None:
        rebuild_chain(controller)


def _on_slider_mutated(entry: MGS_EffectorEntry, context) -> None:
    controller = get_controller(getattr(context, "scene", None), entry.id_data)
    if controller is not None:
        sync_effector_sockets(controller)


def rebuild_chain(controller: bpy.types.Object) -> None:
    if CL.is_cloner(controller):
        CL.build_cloner_tree(controller)


def sync_effector_sockets(controller: bpy.types.Object) -> None:
    """Atualiza os sockets expostos sem reconstruir a árvore."""
    ids = controller.get("mograph_effector_socket_ids") or {}
    entries = getattr(controller, "mograph_effectors", None)
    if not entries:
        return
    mod = CL.CLONER_MODIFIER_NAME
    for idx, entry in enumerate(entries):
        prefix = f"E{idx}_"
        live = bool(entry.enabled and entry.field_object is not None)
        strength = entry.strength if live else 0.0
        offset = entry.offset if live else 0.0
        rot = (entry.rot_x, entry.rot_y, entry.rot_z) if live else (0.0, 0.0, 0.0)
        scale = entry.scale if live else 1.0
        inner = entry.falloff_inner if live else 0.0
        outer = max(MIN_RADIUS, entry.falloff_outer if live else MAX_FORCE)

        NG.set_modifier_input(controller, mod, ids.get(prefix + "strength", ""), float(strength))
        NG.set_modifier_input(controller, mod, ids.get(prefix + "offset", ""), float(offset))
        NG.set_modifier_input(controller, mod, ids.get(prefix + "rot", ""), rot)
        NG.set_modifier_input(controller, mod, ids.get(prefix + "scale", ""), float(scale))
        NG.set_modifier_input(controller, mod, ids.get(prefix + "inner", ""), float(inner))
        NG.set_modifier_input(controller, mod, ids.get(prefix + "outer", ""), float(outer))
        if entry.kind == "RANDOM":
            NG.set_modifier_input(controller, mod, ids.get(prefix + "seed", ""),
                                  int(entry.random_seed) if live else 0)
            NG.set_modifier_input(controller, mod, ids.get(prefix + "ramount", ""),
                                  float(entry.random_amount) if live else 0.0)
        elif entry.kind == "DELAY":
            NG.set_modifier_input(controller, mod, ids.get(prefix + "spring", ""),
                                  float(entry.spring) if live else 0.0)


# --------------------------------------------------------------------------- #
#  Injeção de nós
# --------------------------------------------------------------------------- #

def _gi(group_input_node: bpy.types.Node, name: str):
    """Socket de saída de um NodeGroupInput pela interface."""
    for sock in group_input_node.outputs:
        if sock.name == name:
            return sock
    return None


def _falloff(tree, g_in, entry: MGS_EffectorEntry, prefix: str):
    """Retorna socket float 1→0 (dentro→fora) e cria os sockets expostos."""
    reg = NG.SocketRegistry(tree)
    reg.input(prefix + "strength", "NodeSocketFloat", 1.0, min_value=0.0, max_value=MAX_FORCE)
    reg.input(prefix + "offset", "NodeSocketFloat", 0.0)
    reg.input(prefix + "rot", "NodeSocketVector", (0.0, 0.0, 0.0))
    reg.input(prefix + "scale", "NodeSocketFloat", 1.0, min_value=0.0, max_value=3.0)
    reg.input(prefix + "inner", "NodeSocketFloat", 0.5, min_value=0.0)
    reg.input(prefix + "outer", "NodeSocketFloat", 2.0, min_value=MIN_RADIUS)

    # Object Info RELATIVE devolve Location relativa ao próprio objeto avaliado.
    info = tree.nodes.new("GeometryNodeObjectInfo")
    info.transform_space = "RELATIVE"
    if entry.field_object is not None:
        info.inputs["Object"].default_value = entry.field_object

    here = tree.nodes.new("GeometryNodeInputPosition")
    away = tree.nodes.new("ShaderNodeVectorMath")
    away.operation = "SUBTRACT"
    NG.link(tree, here.outputs["Position"], away.inputs[0])
    NG.link(tree, info.outputs["Location"], away.inputs[1])

    dist = tree.nodes.new("ShaderNodeVectorMath")
    dist.operation = "LENGTH"
    NG.link(tree, away.outputs["Vector"], dist.inputs[0])

    mr = tree.nodes.new("ShaderNodeMapRange")
    mr.clamp = True
    NG.link(tree, dist.outputs["Value"], mr.inputs["Value"])
    NG.link(tree, _gi(g_in, prefix + "inner"), mr.inputs["From Min"])
    NG.link(tree, _gi(g_in, prefix + "outer"), mr.inputs["From Max"])
    mr.inputs["To Min"].default_value = 1.0
    mr.inputs["To Max"].default_value = 0.0
    return reg, mr.outputs["Result"]


def build_chain(tree, controller: bpy.types.Object, points_socket, g_in) -> Optional[object]:
    """Injeta os effectors ativos nos PONTOS base do cloner.

    Alterar atributos dos pontos (`position`, `rotation`, `scale`) ANTES do
    InstanceOnPoints faz cada instância respeitar posição, rotação e escala do
    Effector — é assim que o Cinema 4D aplica effectors no cloner.
    """
    entries = list(getattr(controller, "mograph_effectors", []) or [])
    socket_ids: dict[str, str] = {}
    controller["mograph_effector_socket_ids"] = socket_ids

    current = points_socket
    for idx, entry in enumerate(entries):
        prefix = f"E{idx}_"
        if entry.field_object is None:
            continue

        reg, fall = _falloff(tree, g_in, entry, prefix)

        if entry.kind == "RANDOM":
            reg.input(prefix + "seed", "NodeSocketInt", 0)
            reg.input(prefix + "ramount", "NodeSocketFloat", 0.5, min_value=0.0, max_value=10.0)
        elif entry.kind == "DELAY":
            reg.input(prefix + "spring", "NodeSocketFloat", 0.35, min_value=0.0, max_value=0.999)
        socket_ids.update({k: v for k, v in reg.ids.items() if k.startswith(prefix)})

        impulse = tree.nodes.new("ShaderNodeMath")
        impulse.operation = "MULTIPLY"
        NG.link(tree, fall, impulse.inputs[0])
        strength_sock = _gi(g_in, prefix + "strength")
        if entry.enabled:
            NG.link(tree, strength_sock, impulse.inputs[1])
        else:
            impulse.inputs[1].default_value = 0.0

        if entry.kind == "RANDOM":
            rnd = tree.nodes.new("FunctionNodeRandomValue")
            rnd.data_type = "FLOAT_VECTOR"
            rnd.inputs["Min"].default_value = (-1.0, -1.0, -1.0)
            rnd.inputs["Max"].default_value = (1.0, 1.0, 1.0)
            NG.link(tree, _gi(g_in, prefix + "seed"), rnd.inputs["Seed"])

            amp = tree.nodes.new("ShaderNodeMath")
            amp.operation = "MULTIPLY"
            NG.link(tree, impulse.outputs[0], amp.inputs[0])
            NG.link(tree, _gi(g_in, prefix + "ramount"), amp.inputs[1])

            scaled = tree.nodes.new("ShaderNodeVectorMath")
            scaled.operation = "SCALE"
            NG.link(tree, rnd.outputs["Value"], scaled.inputs[0])
            NG.link(tree, amp.outputs[0], scaled.inputs["Scale"])

            moved = tree.nodes.new("GeometryNodeSetPosition")
            NG.link(tree, current, moved.inputs["Geometry"])
            NG.link(tree, scaled.outputs["Vector"], moved.inputs["Offset"])
            current = moved.outputs["Geometry"]
            continue

        # PLAIN / DELAY — posição, rotação e escala gravadas nos atributos do ponto.
        offset_mul = tree.nodes.new("ShaderNodeMath")
        offset_mul.operation = "MULTIPLY"
        NG.link(tree, impulse.outputs[0], offset_mul.inputs[0])
        NG.link(tree, _gi(g_in, prefix + "offset"), offset_mul.inputs[1])
        offset_vec = NG.combine_xyz(tree)
        NG.link(tree, offset_mul.outputs[0], offset_vec.inputs[2])  # eleva no Z

        moved = tree.nodes.new("GeometryNodeSetPosition")
        NG.link(tree, current, moved.inputs["Geometry"])
        NG.link(tree, offset_vec.outputs["Vector"], moved.inputs["Offset"])
        current = moved.outputs["Geometry"]

        # Rotação do ponto (atributo `rotation` lido pelo InstanceOnPoints).
        rot_scale = tree.nodes.new("ShaderNodeVectorMath")
        rot_scale.operation = "SCALE"
        NG.link(tree, _gi(g_in, prefix + "rot"), rot_scale.inputs[0])
        NG.link(tree, impulse.outputs[0], rot_scale.inputs["Scale"])
        rot_n = NG.euler_to_rotation(tree, rot_scale.outputs["Vector"])
        store_rot = tree.nodes.new("GeometryNodeStoreNamedAttribute")
        store_rot.data_type = "FLOAT_VECTOR"
        store_rot.domain = "POINT"
        store_rot.inputs["Name"].default_value = "rotation"
        NG.link(tree, current, store_rot.inputs["Geometry"])
        NG.link(tree, rot_scale.outputs["Vector"], store_rot.inputs["Value"])
        current = store_rot.outputs["Geometry"]
        _ = rot_n

        # Escala = 1 + impulse*(scale-1) → 1 quando fora do campo.
        scale_delta = tree.nodes.new("ShaderNodeMath")
        scale_delta.operation = "SUBTRACT"
        NG.link(tree, _gi(g_in, prefix + "scale"), scale_delta.inputs[0])
        scale_delta.inputs[1].default_value = 1.0

        scale_amount = tree.nodes.new("ShaderNodeMath")
        scale_amount.operation = "MULTIPLY_ADD"
        NG.link(tree, impulse.outputs[0], scale_amount.inputs[0])
        NG.link(tree, scale_delta.outputs[0], scale_amount.inputs[1])
        scale_amount.inputs[2].default_value = 1.0

        scale_vec = NG.combine_xyz(tree)
        NG.link(tree, scale_amount.outputs[0], scale_vec.inputs[0])
        NG.link(tree, scale_amount.outputs[0], scale_vec.inputs[1])
        NG.link(tree, scale_amount.outputs[0], scale_vec.inputs[2])

        store_scale = tree.nodes.new("GeometryNodeStoreNamedAttribute")
        store_scale.data_type = "FLOAT_VECTOR"
        store_scale.domain = "POINT"
        store_scale.inputs["Name"].default_value = "scale"
        NG.link(tree, current, store_scale.inputs["Geometry"])
        NG.link(tree, scale_vec.outputs["Vector"], store_scale.inputs["Value"])
        current = store_scale.outputs["Geometry"]

    # Simulação de atraso é aplicada UMA vez, depois de todos os effectors.
    delay_entries = [(i, e) for i, e in enumerate(entries) if e.kind == "DELAY" and e.enabled and e.field_object]
    if delay_entries:
        idx, entry = delay_entries[0]
        spring = _gi(g_in, f"E{idx}_spring")
        if spring is not None:
            current = _wrap_simulation(tree, current, spring)

    return current


def _wrap_simulation(tree, points_socket, spring_socket):
    """Simulation Zone: suaviza a posição dos PONTOS (inércia/mola).

    Suaviza a posição atual na direção da posição do frame anterior (Lerp), o
    que gera o típico “delay” de Effectors animados no Cinema 4D.
    """
    sim_in = tree.nodes.new("GeometryNodeSimulationInput")
    sim_out = tree.nodes.new("GeometryNodeSimulationOutput")
    try:
        sim_in.pair_with_output(sim_out)
    except (RuntimeError, AttributeError):
        pass

    NG.link(tree, points_socket, sim_in.inputs["Geometry"])

    prev = sim_in.outputs["Geometry"]
    current_pos = tree.nodes.new("GeometryNodeInputPosition")

    lag = tree.nodes.new("ShaderNodeMapRange")
    lag.clamp = True
    NG.link(tree, spring_socket, lag.inputs["Value"])
    lag.inputs["From Min"].default_value = 0.0
    lag.inputs["From Max"].default_value = 1.0
    lag.inputs["To Min"].default_value = 0.0
    lag.inputs["To Max"].default_value = 0.05

    smoothed = tree.nodes.new("GeometryNodeSetPosition")
    NG.link(tree, prev, smoothed.inputs["Geometry"])
    damping_vec = tree.nodes.new("ShaderNodeVectorMath")
    damping_vec.operation = "SCALE"
    NG.link(tree, current_pos.outputs["Position"], damping_vec.inputs[0])
    NG.link(tree, lag.outputs["Result"], damping_vec.inputs["Scale"])
    NG.link(tree, damping_vec.outputs["Vector"], smoothed.inputs["Offset"])

    NG.link(tree, smoothed.outputs["Geometry"], sim_out.inputs["Geometry"])
    return sim_out.outputs["Geometry"]


# --------------------------------------------------------------------------- #
#  Operadores
# --------------------------------------------------------------------------- #

class MGS_OT_add_effector(bpy.types.Operator):
    """Adiciona um Effector ao MoGraph Cloner ativo"""

    bl_idname = "mgs.add_effector"
    bl_label = "Adicionar Effector"
    bl_description = "Cria um Empty de Falloff e injeta o Effector na árvore do Cloner"
    bl_options = {"REGISTER", "UNDO"}

    kind: EnumProperty(
        name="Tipo",
        items=(
            ("PLAIN", "Plain", "Effector Planar"),
            ("RANDOM", "Random", "Effector Aleatório"),
            ("DELAY", "Delay / Spring", "Effector de Inércia"),
        ),
        default="PLAIN",
    )

    @classmethod
    def poll(cls, context):
        return get_controller(getattr(context, "scene", None), context.active_object) is not None

    def execute(self, context):
        controller = get_controller(context.scene, context.active_object)
        if controller is None:
            self.report({"ERROR"}, "Selecione um MoGraph Cloner para adicionar Effectors.")
            return {"CANCELLED"}

        entries = controller.mograph_effectors
        empty = bpy.data.objects.new(f"{EFFECTOR_KINDS[self.kind][0]} Effector", None)
        empty.empty_display_type = "SPHERE"
        empty.empty_display_size = 1.0
        empty["mgs_owner"] = controller.name
        empty["mgs_effector_kind"] = self.kind
        empty.location = controller.matrix_world.translation

        entry = entries.add()
        entry.name = empty.name
        entry.kind = self.kind
        entry.field_object = empty
        entry.enabled = True
        controller.mograph_effectors_index = len(entries) - 1

        try:
            context.scene.collection.objects.link(empty)
        except RuntimeError:
            pass

        rebuild_chain(controller)
        self.report({"INFO"}, f"Effector {EFFECTOR_KINDS[self.kind][0]} adicionado a '{controller.name}'.")
        return {"FINISHED"}


class MGS_OT_remove_effector(bpy.types.Operator):
    """Remove o Effector selecionado e seu Empty de campo"""

    bl_idname = "mgs.remove_effector"
    bl_label = "Remover Effector"
    bl_options = {"REGISTER", "UNDO"}

    index: IntProperty(default=-1)

    @classmethod
    def poll(cls, context):
        return CL.is_cloner(context.active_object)

    def execute(self, context):
        controller = context.active_object
        entries = getattr(controller, "mograph_effectors", None)
        if not entries or len(entries) == 0:
            return {"CANCELLED"}
        idx = self.index if 0 <= self.index < len(entries) else controller.mograph_effectors_index
        idx = min(max(0, idx), len(entries) - 1)
        field = entries[idx].field_object
        entries.remove(idx)
        if field is not None:
            try:
                bpy.data.objects.remove(field, do_unlink=True)
            except (RuntimeError, ReferenceError):
                pass
        controller.mograph_effectors_index = min(max(0, idx - 1), max(0, len(entries) - 1))
        rebuild_chain(controller)
        return {"FINISHED"}


class MGS_OT_move_effector(bpy.types.Operator):
    """Reordena o Effector na lista"""

    bl_idname = "mgs.move_effector"
    bl_label = "Mover Effector"
    bl_options = {"REGISTER", "UNDO"}

    direction: EnumProperty(items=(("UP", "Up", ""), ("DOWN", "Down", "")))

    @classmethod
    def poll(cls, context):
        return CL.is_cloner(context.active_object)

    def execute(self, context):
        controller = context.active_object
        entries = getattr(controller, "mograph_effectors", None)
        if not entries or len(entries) < 2:
            return {"CANCELLED"}
        idx = controller.mograph_effectors_index
        target = idx - 1 if self.direction == "UP" else idx + 1
        if target < 0 or target >= len(entries):
            return {"CANCELLED"}

        # Copiamos os valores (a ordernação mue o item, não os valores).
        src = entries[idx]
        snapshot = {
            "kind": src.kind, "field_object": src.field_object, "enabled": src.enabled,
            "name": src.name, "strength": src.strength, "offset": src.offset,
            "rot_x": src.rot_x, "rot_y": src.rot_y, "rot_z": src.rot_z, "scale": src.scale,
            "falloff_inner": src.falloff_inner, "falloff_outer": src.falloff_outer,
            "random_seed": src.random_seed, "random_amount": src.random_amount, "spring": src.spring,
        }
        entries.move(idx, target)
        for key, value in snapshot.items():
            setattr(entries[target], key, value)
        controller.mograph_effectors_index = target
        rebuild_chain(controller)
        return {"FINISHED"}


class MGS_OT_toggle_effector(bpy.types.Operator):
    """Silencia / reativa o Effector"""

    bl_idname = "mgs.toggle_effector"
    bl_label = "Silenciar Effector"
    bl_options = {"REGISTER", "UNDO"}

    index: IntProperty(default=-1)

    @classmethod
    def poll(cls, context):
        return CL.is_cloner(context.active_object)

    def execute(self, context):
        controller = context.active_object
        entries = controller.mograph_effectors
        idx = self.index if 0 <= self.index < len(entries) else controller.mograph_effectors_index
        if idx >= len(entries):
            return {"CANCELLED"}
        entries[idx].enabled = not entries[idx].enabled
        return {"FINISHED"}


class MGS_UL_effectors(bpy.types.UIList):
    """UIList 'Effectors Ativos' — estilo C4D com toggle e tipo."""

    bl_idname = "MGS_UL_effectors"

    def draw_item(self, context, layout, data, item, icon, active_data, active_propname):
        if self.layout_type not in {"DEFAULT", "COMPACT"}:
            layout.label(text="", icon="MESH_CUBE")
            return
        entry = item
        row = layout.row(align=True)
        op = row.operator(
            "mgs.toggle_effector",
            text="",
            icon="HIDE_OFF" if entry.enabled else "HIDE_ON",
            emboss=False,
        )
        op.index = list(active_data.mograph_effectors).index(entry) if entry in list(active_data.mograph_effectors) else 0
        type_icon = {"PLAIN": "SNAP_FACE", "RANDOM": "RNDCURVE", "DELAY": "MOD_WAVE"}[entry.kind]
        row.label(text=entry.name or "(Effector)", icon=type_icon)
        row.label(text=f"{entry.strength:.2f}x")


_CLASSES = (
    MGS_EffectorEntry,
    MGS_UL_effectors,
    MGS_OT_add_effector,
    MGS_OT_remove_effector,
    MGS_OT_move_effector,
    MGS_OT_toggle_effector,
)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Object.mograph_effectors = CollectionProperty(type=MGS_EffectorEntry)
    bpy.types.Object.mograph_effectors_index = IntProperty(default=0)


def unregister() -> None:
    for obj in list(bpy.data.objects):
        try:
            entries = getattr(obj, "mograph_effectors", None)
        except ReferenceError:
            continue
        if not entries:
            continue
        for entry in entries:
            field = entry.field_object
            if field is not None:
                try:
                    bpy.data.objects.remove(field, do_unlink=True)
                except (RuntimeError, ReferenceError):
                    pass
        entries.clear()
    for attr in ("mograph_effectors", "mograph_effectors_index"):
        if hasattr(bpy.types.Object, attr):
            try:
                delattr(bpy.types.Object, attr)
            except AttributeError:
                pass
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
