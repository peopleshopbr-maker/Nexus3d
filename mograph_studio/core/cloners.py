"""Sistema MoGraph Cloner — instâncias via Geometry Nodes geradas em Python.

Modelo de dados da árvore (correto para Blender 4.2+ / 5.3):

    Mesh Line (Count) ─► pontos implícitos
        └─ Set Position (offset por índice) ─► Instance On Points
                                                     └─ Collection Info (protótipos)
                                                          ▼
                                    [Effector Chain injetada por effectors.py]
                                                          ▼
                                                    Group Output

`Instance On Points` lê posição/rotação/scale dos PONTOS de entrada — ele não tem
input "Position". Por isso cada modalidade gera pontos e usa `Set Position` /
`Store Named Attribute` no PRÓPRIO ponto antes do instanciador.

Performance: `queue_cloner_update()` recalcula a árvore de geometria só quando o
MODO muda; os sliders vão para sockets expostos no modificador (sem rebuild).
"""

from __future__ import annotations

import math
from typing import Optional

import bpy
from bpy.props import BoolProperty, EnumProperty, FloatProperty, IntProperty, PointerProperty, StringProperty

from . import ng_utils as NG

CLONER_MODIFIER_NAME = "MoGraph Cloner"
CLONER_TREE_PREFIX = "MGS_ClonerTree"

# Limite duro de segurança: a UI avisa acima disto, e o Grid usa contagem clampada.
MAX_INSTANCES_SAFE = 20000


# --------------------------------------------------------------------------- #
#  Propriedades
# --------------------------------------------------------------------------- #

def _on_slider(self, context):  # noqa: ARG001
    """`update=` dos sliders: só empurra valores para sockets (sem rebuild)."""
    obj = self.id_data
    if isinstance(obj, bpy.types.Object):
        _sync_cloner_sockets(obj)


def _on_mode(self, context):  # noqa: ARG001
    obj = self.id_data
    if isinstance(obj, bpy.types.Object):
        build_cloner_tree(obj)


class MGS_ClonerSettings(bpy.types.PropertyGroup):
    """Parâmetros persistentes do Cloner, gravados no próprio objeto controlador."""

    mode: EnumProperty(
        name="Modo",
        items=(
            ("LINEAR", "Linear", "Distribui em linha", "ALIGN_LEFT", 0),
            ("GRID", "Grid", "Distribui em grade 3D", "MESH_GRID", 1),
            ("RADIAL", "Radial", "Distribui em círculo/anel", "MOD_LATTICE", 2),
        ),
        default="LINEAR",
        update=_on_mode,
    )

    # Linear
    count: IntProperty(name="Contagem", default=5, min=1, max=500, update=_on_slider)
    offset: FloatProperty(name="Offset", subtype="DISTANCE", default=1.0, soft_min=0.0, soft_max=20.0,
                          update=_on_slider)
    linear_axis: EnumProperty(
        name="Eixo",
        items=(("X", "X", ""), ("Y", "Y", ""), ("Z", "Z", "")),
        default="X",
        update=_on_slider,
    )

    # Grid
    grid_x: IntProperty(name="X", default=3, min=1, max=40, update=_on_slider)
    grid_y: IntProperty(name="Y", default=3, min=1, max=40, update=_on_slider)
    grid_z: IntProperty(name="Z", default=1, min=1, max=40, update=_on_slider)
    spacing_x: FloatProperty(name="Espaço X", subtype="DISTANCE", default=1.2, soft_min=0.01, soft_max=50.0,
                             update=_on_slider)
    spacing_y: FloatProperty(name="Espaço Y", subtype="DISTANCE", default=1.2, soft_min=0.01, soft_max=50.0,
                             update=_on_slider)
    spacing_z: FloatProperty(name="Espaço Z", subtype="DISTANCE", default=1.2, soft_min=0.01, soft_max=50.0,
                             update=_on_slider)

    # Radial
    radial_count: IntProperty(name="Contagem", default=8, min=1, max=500, update=_on_slider)
    radial_radius: FloatProperty(name="Raio", subtype="DISTANCE", default=2.0, soft_min=0.0, soft_max=50.0,
                                 update=_on_slider)
    radial_angle_start: FloatProperty(name="Ângulo Inicial", subtype="ANGLE", default=0.0,
                                      update=_on_slider)
    radial_angle_end: FloatProperty(name="Ângulo Final", subtype="ANGLE", default=math.tau,
                                    unit="ROTATION", update=_on_slider)
    radial_axis: EnumProperty(
        name="Eixo",
        items=(("Z", "Z", "Anel no plano X/Y"), ("X", "X", "Anel no plano Y/Z"), ("Y", "Y", "Anel no plano X/Z")),
        default="Z",
        update=_on_slider,
    )
    align_radial: BoolProperty(name="Orientar", default=True, update=_on_slider)


def get_cloner_settings(obj: Optional[bpy.types.Object]) -> Optional[MGS_ClonerSettings]:
    if obj is None or obj.get("mograph_cloner") is None:
        return None
    try:
        return obj.mograph_cloner  # type: ignore[attr-defined]
    except AttributeError:
        return None


def is_cloner(obj: Optional[bpy.types.Object]) -> bool:
    return obj is not None and bool(obj.get("mograph_cloner")) and obj.type == "EMPTY"


# --------------------------------------------------------------------------- #
#  Construção da árvore
# --------------------------------------------------------------------------- #

def build_cloner_tree(control: bpy.types.Object) -> bpy.types.NodeTree:
    """(Re)Gera a árvore do cloner no modo atual e injeta os effectors ativos."""
    from . import effectors  # import tardio: evita ciclo

    settings: MGS_ClonerSettings = control.mograph_cloner
    tree = NG.ensure_tree(f"{CLONER_TREE_PREFIX}_{control.name}", "GeometryNodeTree")
    reg = NG.SocketRegistry(tree)

    reg.input("Geometry", "NodeSocketGeometry")
    reg.output("Geometry", "NodeSocketGeometry")
    g_in = NG.add_group_input(tree, control)
    g_out = NG.add_group_output(tree, control)

    # ---- Sockets expostos ao modificador (UI sem rebuild) ----------------
    reg.input("Count", "NodeSocketInt", 5, min_value=1, max_value=500)
    reg.input("Offset", "NodeSocketVector", (1.0, 0.0, 0.0))
    reg.input("Grid X", "NodeSocketInt", 3, min_value=1, max_value=40)
    reg.input("Grid Y", "NodeSocketInt", 3, min_value=1, max_value=40)
    reg.input("Grid Z", "NodeSocketInt", 1, min_value=1, max_value=40)
    reg.input("Grid Spacing", "NodeSocketVector", (1.2, 1.2, 1.2))
    reg.input("Radius", "NodeSocketFloat", 2.0, min_value=0.0, max_value=50.0)
    reg.input("Angle Start", "NodeSocketFloat", 0.0)
    reg.input("Angle End", "NodeSocketFloat", math.tau)
    reg.input("Align Radial", "NodeSocketBool", True)

    instancer = bpy.data.collections.get(f"MGS_Instancer_{control.name}")

    # ---- Pontos base ------------------------------------------------------
    # Mesh Line no modo END_POINTS + Count TOTAL gera N pontos de índice 0..N-1
    # (cada ponto expõe `Index` para a distribuição espacial).
    line = tree.nodes.new("GeometryNodeMeshLine")
    line.mode = "END_POINTS"
    line.count_mode = "TOTAL"  # type: ignore[attr-defined]
    if settings.mode in {"LINEAR", "RADIAL"}:
        NG.link(tree, _gi(g_in, "Count"), line.inputs["Count"])
    else:
        NG.link(tree, _count_all(g_in), line.inputs["Count"])

    # Converte a malha em pontos (preserva os atributos e o índice).
    to_points = tree.nodes.new("GeometryNodeMeshToPoints")
    NG.link(tree, line.outputs["Mesh"], to_points.inputs["Mesh"])
    to_points.inputs["Radius"].default_value = 0.0

    # Expõe `Index` como atributo nomeado — é o que a distribuição espacial lê.
    index_node = tree.nodes.new("GeometryNodeInputIndex")
    store_index = tree.nodes.new("GeometryNodeStoreNamedAttribute")
    store_index.data_type = "INT"
    store_index.domain = "POINT"
    store_index.inputs["Name"].default_value = "mgs_index"
    NG.link(tree, to_points.outputs["Points"], store_index.inputs["Geometry"])
    NG.link(tree, index_node.outputs["Index"], store_index.inputs["Value"])

    set_pos = tree.nodes.new("GeometryNodeSetPosition")
    NG.link(tree, store_index.outputs["Geometry"], set_pos.inputs["Geometry"])

    rotation_socket = None

    def _idx(socket_tree=tree):
        acc = socket_tree.nodes.new("GeometryNodeInputNamedAttribute")
        acc.data_type = "INT"
        acc.inputs["Name"].default_value = "mgs_index"
        return acc.outputs["Attribute"]

    if settings.mode == "LINEAR":
        sep = tree.nodes.new("ShaderNodeSeparateXYZ")
        NG.link(tree, _gi(g_in, "Offset"), sep.inputs[0])
        component = {"X": 0, "Y": 1, "Z": 2}[settings.linear_axis]
        comp_sock = [sep.outputs["X"], sep.outputs["Y"], sep.outputs["Z"]][component]

        mul = tree.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        NG.link(tree, _idx(), mul.inputs[0])
        NG.link(tree, comp_sock, mul.inputs[1])

        vec = NG.combine_xyz(tree)
        NG.link(tree, mul.outputs[0], vec.inputs[component])
        NG.link(tree, vec.outputs["Vector"], set_pos.inputs["Offset"])

    elif settings.mode == "GRID":
        gx = _gi(g_in, "Grid X")
        gy = _gi(g_in, "Grid Y")
        i = _idx()

        # x = i % gx ; row = floor(i / gx) ; y = row % gy ; z = floor(row / gy)
        mx = tree.nodes.new("ShaderNodeMath")
        mx.operation = "FLOORED_MODULO"
        NG.link(tree, i, mx.inputs[0])
        NG.link(tree, gx, mx.inputs[1])

        div = tree.nodes.new("ShaderNodeMath")
        div.operation = "DIVIDE"
        NG.link(tree, i, div.inputs[0])
        NG.link(tree, gx, div.inputs[1])
        row = tree.nodes.new("ShaderNodeMath")
        row.operation = "FLOOR"
        NG.link(tree, div.outputs[0], row.inputs[0])

        my = tree.nodes.new("ShaderNodeMath")
        my.operation = "FLOORED_MODULO"
        NG.link(tree, row.outputs[0], my.inputs[0])
        NG.link(tree, gy, my.inputs[1])

        divz = tree.nodes.new("ShaderNodeMath")
        divz.operation = "DIVIDE"
        NG.link(tree, row.outputs[0], divz.inputs[0])
        NG.link(tree, gy, divz.inputs[1])
        rowz = tree.nodes.new("ShaderNodeMath")
        rowz.operation = "FLOOR"
        NG.link(tree, divz.outputs[0], rowz.inputs[0])

        spacing = tree.nodes.new("ShaderNodeSeparateXYZ")
        NG.link(tree, _gi(g_in, "Grid Spacing"), spacing.inputs[0])

        def scaled(mod_sock, spacing_sock):
            n = tree.nodes.new("ShaderNodeMath")
            n.operation = "MULTIPLY"
            NG.link(tree, mod_sock, n.inputs[0])
            NG.link(tree, spacing_sock, n.inputs[1])
            return n.outputs[0]

        vec = NG.combine_xyz(tree)
        NG.link(tree, scaled(mx.outputs[0], spacing.outputs["X"]), vec.inputs[0])
        NG.link(tree, scaled(my.outputs[0], spacing.outputs["Y"]), vec.inputs[1])
        NG.link(tree, scaled(rowz.outputs[0], spacing.outputs["Z"]), vec.inputs[2])
        NG.link(tree, vec.outputs["Vector"], set_pos.inputs["Offset"])

    else:  # RADIAL
        denom = tree.nodes.new("ShaderNodeMath")
        denom.operation = "MAXIMUM"
        NG.link(tree, _gi(g_in, "Count"), denom.inputs[0])
        denom.inputs[1].default_value = 1.0

        t = tree.nodes.new("ShaderNodeMath")
        t.operation = "DIVIDE"
        NG.link(tree, _idx(), t.inputs[0])
        NG.link(tree, denom.outputs[0], t.inputs[1])

        span = tree.nodes.new("ShaderNodeMath")
        span.operation = "SUBTRACT"
        NG.link(tree, _gi(g_in, "Angle End"), span.inputs[0])
        NG.link(tree, _gi(g_in, "Angle Start"), span.inputs[1])

        spin = tree.nodes.new("ShaderNodeMath")
        spin.operation = "MULTIPLY_ADD"
        NG.link(tree, t.outputs[0], spin.inputs[0])
        NG.link(tree, span.outputs[0], spin.inputs[1])
        NG.link(tree, _gi(g_in, "Angle Start"), spin.inputs[2])

        cos_n = tree.nodes.new("ShaderNodeMath")
        cos_n.operation = "COSINE"
        NG.link(tree, spin.outputs[0], cos_n.inputs[0])
        sin_n = tree.nodes.new("ShaderNodeMath")
        sin_n.operation = "SINE"
        NG.link(tree, spin.outputs[0], sin_n.inputs[0])

        px = tree.nodes.new("ShaderNodeMath")
        px.operation = "MULTIPLY"
        NG.link(tree, cos_n.outputs[0], px.inputs[0])
        NG.link(tree, _gi(g_in, "Radius"), px.inputs[1])
        py = tree.nodes.new("ShaderNodeMath")
        py.operation = "MULTIPLY"
        NG.link(tree, sin_n.outputs[0], py.inputs[0])
        NG.link(tree, _gi(g_in, "Radius"), py.inputs[1])

        vec = NG.combine_xyz(tree)
        if settings.radial_axis == "Z":
            NG.link(tree, px.outputs[0], vec.inputs[0])
            NG.link(tree, py.outputs[0], vec.inputs[1])
        elif settings.radial_axis == "X":
            NG.link(tree, px.outputs[0], vec.inputs[1])
            NG.link(tree, py.outputs[0], vec.inputs[2])
        else:
            NG.link(tree, py.outputs[0], vec.inputs[0])
            NG.link(tree, px.outputs[0], vec.inputs[2])
        NG.link(tree, vec.outputs["Vector"], set_pos.inputs["Offset"])

        if settings.align_radial:
            euler = NG.combine_xyz(tree)
            comp = {"Z": 2, "X": 0, "Y": 1}[settings.radial_axis]
            NG.link(tree, spin.outputs[0], euler.inputs[comp])
            rot = NG.euler_to_rotation(tree, euler.outputs["Vector"])
            rotation_socket = rot.outputs[0]

    # ---- Effectors (aplicados nos PONTOS, antes de instanciar) ------------
    points_out = effectors.build_chain(tree, control, set_pos.outputs["Geometry"], g_in)
    points_final = points_out if points_out is not None else set_pos.outputs["Geometry"]

    # ---- Instanciação -----------------------------------------------------
    inst = tree.nodes.new("GeometryNodeInstanceOnPoints")
    NG.link(tree, points_final, inst.inputs["Points"])

    coll_info = tree.nodes.new("GeometryNodeCollectionInfo")
    coll_info.transform_space = "ORIGINAL"
    coll_info.inputs["Separate Children"].default_value = True
    coll_info.inputs["Reset Children"].default_value = False
    if instancer is not None and len(instancer.objects) > 0:
        coll_info.inputs["Collection"].default_value = instancer
    NG.link(tree, coll_info.outputs["Instances"], inst.inputs["Instance"])

    if rotation_socket is not None:
        NG.link(tree, rotation_socket, inst.inputs["Rotation"])

    NG.link(tree, inst.outputs["Instances"], g_out.inputs[0])

    # Mapa nome -> identificador dos sockets (usado pelos sliders).
    ids: dict[str, str] = dict(reg.ids)
    eff_ids = control.get("mograph_effector_socket_ids")
    if eff_ids:
        ids.update(eff_ids)
    control["mograph_cloner_socket_ids"] = ids

    mod = NG.attach_tree(control, tree, CLONER_MODIFIER_NAME)
    _sync_cloner_sockets(control)
    return tree


def _gi(group_input_node, name: str):
    for sock in group_input_node.outputs:
        if sock.name == name:
            return sock
    return None


def _count_all(group_input_node):
    """Count total do Grid = gx*gy*gz (produto dos 3 sockets)."""
    a = tree_of(group_input_node).nodes.new("ShaderNodeMath")
    a.operation = "MULTIPLY"
    NG.link(tree_of(group_input_node), _gi(group_input_node, "Grid X"), a.inputs[0])
    NG.link(tree_of(group_input_node), _gi(group_input_node, "Grid Y"), a.inputs[1])
    b = tree_of(group_input_node).nodes.new("ShaderNodeMath")
    b.operation = "MULTIPLY"
    NG.link(tree_of(group_input_node), a.outputs[0], b.inputs[0])
    NG.link(tree_of(group_input_node), _gi(group_input_node, "Grid Z"), b.inputs[1])
    return b.outputs[0]


def tree_of(node: bpy.types.Node) -> bpy.types.NodeTree:
    return node.id_data  # type: ignore[return-value]


def _sync_cloner_sockets(obj: bpy.types.Object) -> None:
    """Empurra os sliders para os sockets do modificador (sem reconstruir nada)."""
    settings = get_cloner_settings(obj)
    ids = obj.get("mograph_cloner_socket_ids")
    if settings is None or not ids:
        return
    mod = CLONER_MODIFIER_NAME
    axis = {"X": (1.0, 0.0, 0.0), "Y": (0.0, 1.0, 0.0), "Z": (0.0, 0.0, 1.0)}[settings.linear_axis]
    offset = (axis[0] * settings.offset, axis[1] * settings.offset, axis[2] * settings.offset)

    NG.set_modifier_input(obj, mod, ids.get("Count", ""), settings.count)
    NG.set_modifier_input(obj, mod, ids.get("Offset", ""), offset)
    NG.set_modifier_input(obj, mod, ids.get("Grid X", ""), settings.grid_x)
    NG.set_modifier_input(obj, mod, ids.get("Grid Y", ""), settings.grid_y)
    NG.set_modifier_input(obj, mod, ids.get("Grid Z", ""), settings.grid_z)
    NG.set_modifier_input(obj, mod, ids.get("Grid Spacing", ""),
                          (settings.spacing_x, settings.spacing_y, settings.spacing_z))
    NG.set_modifier_input(obj, mod, ids.get("Radius", ""), settings.radial_radius)
    NG.set_modifier_input(obj, mod, ids.get("Angle Start", ""), settings.radial_angle_start)
    NG.set_modifier_input(obj, mod, ids.get("Angle End", ""), settings.radial_angle_end)
    NG.set_modifier_input(obj, mod, ids.get("Align Radial", ""), bool(settings.align_radial))

    from . import effectors  # import tardio (ciclo)
    effectors.sync_effector_sockets(obj)


# --------------------------------------------------------------------------- #
#  Instancer collection
# --------------------------------------------------------------------------- #

def _instancer_collection(control: bpy.types.Object) -> bpy.types.Collection:
    name = f"MGS_Instancer_{control.name}"
    coll = bpy.data.collections.get(name)
    scene = bpy.context.scene
    if coll is None:
        coll = bpy.data.collections.new(name)
        if name not in scene.collection.children:
            scene.collection.children.link(coll)
    # Protótipos ficam ocultos na viewport (comportamento de "Child" no C4D) e
    # continuam instanciáveis pelo Collection Info do modificador.
    coll.hide_viewport = True
    coll.hide_render = True
    return coll


def _move_to_instancer(obj: bpy.types.Object, coll: bpy.types.Collection) -> None:
    """Move o protótipo para a coleção instancer (some da viewport principal)."""
    if obj.name not in coll.objects:
        coll.objects.link(obj)
    for other in list(obj.users_collection):
        if other != coll:
            try:
                other.objects.unlink(obj)
            except (RuntimeError, ReferenceError):
                pass


def make_cloner(control: bpy.types.Object, sources: list[bpy.types.Object],
                mode: str = "LINEAR") -> bpy.types.Object:
    coll = _instancer_collection(control)
    for src in sources:
        _move_to_instancer(src, coll)

    control["mograph_cloner"] = True
    settings: MGS_ClonerSettings = control.mograph_cloner
    # Atribuição direta no PropertyGroup (NÃO usar `settings["mode"]`, que tenta
    # indexar o StructRNA como coleção).
    settings.mode = mode
    build_cloner_tree(control)
    return control


def refresh(control: bpy.types.Object) -> None:
    build_cloner_tree(control)


# --------------------------------------------------------------------------- #
#  Operador de criação (1 clique)
# --------------------------------------------------------------------------- #

class MGS_OT_create_cloner(bpy.types.Operator):
    """Cria um MoGraph Cloner a partir da seleção (ou do ativo)"""

    bl_idname = "mgs.create_cloner"
    bl_label = "Criar MoGraph Cloner"
    bl_description = "Cria um controlador Cloner com Geometry Nodes a partir das malhas selecionadas"
    bl_options = {"REGISTER", "UNDO"}

    mode: EnumProperty(
        name="Modo",
        items=(("LINEAR", "Linear", ""), ("GRID", "Grid", ""), ("RADIAL", "Radial", "")),
        default="LINEAR",
    )
    name: StringProperty(name="Nome", default="MoGraph Cloner")

    @classmethod
    def poll(cls, context):
        return context.mode in {"OBJECT", "EDIT"}

    def execute(self, context):
        active = context.active_object
        if is_cloner(active):
            active.mograph_cloner.mode = self.mode
            build_cloner_tree(active)
            self.report({"INFO"}, f"Cloner '{active.name}' no modo {self.mode}")
            return {"FINISHED"}

        sources = [o for o in context.selected_objects if o.type in {"MESH", "CURVE", "FONT", "META"}]
        if not sources:
            self.report({"ERROR"}, "Selecione ao menos um objeto para clonar.")
            return {"CANCELLED"}

        control = bpy.data.objects.new(f"{self.name} [{self.mode.title()}]", None)
        control.empty_display_type = "PLAIN_AXES"
        control.empty_display_size = 0.3
        control.location = sources[0].matrix_world.translation
        context.scene.collection.objects.link(control)

        make_cloner(control, sources, self.mode)

        for o in context.selected_objects:
            o.select_set(False)
        control.select_set(True)
        context.view_layer.objects.active = control
        self.report({"INFO"}, f"Cloner {self.mode} criado com {len(sources)} protótipo(s).")
        return {"FINISHED"}


_CLASSES = (MGS_ClonerSettings, MGS_OT_create_cloner)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)
    # PointerProperty: um ÚNICO grupo de parâmetros por objeto controlador.
    bpy.types.Object.mograph_cloner = PointerProperty(type=MGS_ClonerSettings)


def unregister() -> None:
    if hasattr(bpy.types.Object, "mograph_cloner"):
        try:
            del bpy.types.Object.mograph_cloner
        except AttributeError:
            pass
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
    purge_cloner_data()


def purge_cloner_data() -> None:
    """Remove árvores/coleções criadas pelo add-on que ficaram sem usuários."""
    for ng in list(bpy.data.node_groups):
        if ng.name.startswith(CLONER_TREE_PREFIX) and ng.users == 0:
            try:
                bpy.data.node_groups.remove(ng)
            except (RuntimeError, ReferenceError):
                pass
    for coll in list(bpy.data.collections):
        if coll.name.startswith("MGS_Instancer_") and coll.users <= 1 and len(coll.objects) == 0:
            try:
                bpy.data.collections.remove(coll)
            except (RuntimeError, ReferenceError):
                pass
