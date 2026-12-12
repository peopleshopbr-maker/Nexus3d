"""Construção procedural de NodeTrees de Geometry Nodes (Blender 5.3+).

Centraliza todos os helpers de nós para que cloners, effectors, generators e
text_presets não repitam a mesma lógica de sockets e não toquem em operadores
frágeis de contexto. Nada aqui depende da UI — é importável e testável headless.

Regras de performance aplicadas:
  * `build_tree` só instancia tipografia/objetos quando pedido.
  * `set_modifier_input` altera somente o socket exposto no modificador (não
    recria a árvore), evitando rebuild completo por frame.
"""

from __future__ import annotations

import math
from typing import Iterable, Optional, Sequence

import bpy

# --------------------------------------------------------------------------- #
#  Interface sockets
# --------------------------------------------------------------------------- #

SOCKET_DEFAULTS = {
    "NodeSocketGeometry": None,
    "NodeSocketFloat": 0.0,
    "NodeSocketInt": 0,
    "NodeSocketBool": False,
    "NodeSocketVector": (0.0, 0.0, 0.0),
    "NodeSocketColor": (1.0, 1.0, 1.0, 1.0),
    "NodeSocketMenu": "",
    "NodeSocketObject": None,
    "NodeSocketCollection": None,
    "NodeSocketMaterial": None,
}


def ensure_tree(name: str, tree_type: str = "GeometryNodeTree") -> bpy.types.NodeTree:
    """Cria (ou reutiliza) um NodeTree novo, limpo."""
    existing = bpy.data.node_groups.get(name)
    if existing is not None:
        if existing.bl_idname == tree_type:
            existing.nodes.clear()
            existing.links.clear()
            return existing
        # Tipo errado com o mesmo nome: não apagamos dados do usuário, usamos sufixo.
        return bpy.data.node_groups.new(name + "_MGS", tree_type)
    return bpy.data.node_groups.new(name, tree_type)


def remove_tree(tree: Optional[bpy.types.NodeTree]) -> None:
    """Remove um NodeTree da memória seguindo o contrato de limpeza."""
    if tree is None:
        return
    try:
        if tree.users == 0 or tree.use_fake_user:
            bpy.data.node_groups.remove(tree)
    except (ReferenceError, RuntimeError):
        # Bloco já removido ou protegido — nunca deixa exceção escapar da limpeza.
        pass


class SocketRegistry:
    """Adiciona entradas/saídas e guarda os identificadores gerados pelo Blender.

    Blender 5.x gera `Socket_N` para identificadores; nunca hard-code esse valor.
    """

    def __init__(self, tree: bpy.types.NodeTree):
        self.tree = tree
        self.ids: dict[str, str] = {}

    def input(self, name: str, socket_type: str, default=None, *, min_value=None, max_value=None,
              description: str = "") -> str:
        sock = self.tree.interface.new_socket(name=name, in_out="INPUT", socket_type=socket_type)
        if default is not None and hasattr(sock, "default_value"):
            try:
                sock.default_value = default
            except (TypeError, ValueError):
                pass
        if min_value is not None and hasattr(sock, "min_value"):
            sock.min_value = min_value
        if max_value is not None and hasattr(sock, "max_value"):
            sock.max_value = max_value
        if description:
            sock.description = description
        self.ids[name] = sock.identifier
        return sock.identifier

    def output(self, name: str, socket_type: str = "NodeSocketGeometry") -> str:
        sock = self.tree.interface.new_socket(name=name, in_out="OUTPUT", socket_type=socket_type)
        self.ids[name] = sock.identifier
        return sock.identifier

    def id_of(self, name: str) -> str:
        return self.ids[name]


def add_group_input(tree: bpy.types.NodeTree, node: bpy.types.Node) -> bpy.types.Node:
    return tree.nodes.new("NodeGroupInput")


def add_group_output(tree: bpy.types.NodeTree, node: bpy.types.Node) -> bpy.types.Node:
    return tree.nodes.new("NodeGroupOutput")


# --------------------------------------------------------------------------- #
#  Ligação segura de sockets (case por identidade, nunca por string solta)
# --------------------------------------------------------------------------- #

def link(tree: bpy.types.NodeTree, out_socket, in_socket) -> None:
    if out_socket is None or in_socket is None:
        return
    tree.links.new(out_socket, in_socket)


def socket_by_name(sockets: Iterable, name: str):
    for s in sockets:
        if s.name == name:
            return s
    return None


def input_socket(node: bpy.types.Node, index: int = 0):
    if index >= len(node.inputs):
        return None
    return node.inputs[index]


def set_value(node: bpy.types.Node, index: int, value) -> None:
    """Define valor literal num socket; ignora sockets ocupados (ligados)."""
    if index >= len(node.inputs):
        return
    sock = node.inputs[index]
    if getattr(sock, "is_linked", False):
        return
    try:
        sock.default_value = value
    except (TypeError, ValueError, AttributeError):
        pass


# --------------------------------------------------------------------------- #
#  Nós convenientes
# --------------------------------------------------------------------------- #

def math_node(tree, operation: str, a: float = 0.0, b: float = 0.0, *, clamp: bool = False):
    n = tree.nodes.new("ShaderNodeMath")
    n.operation = operation
    n.use_clamp = clamp
    set_value(n, 0, a)
    set_value(n, 1, b)
    return n


def vector_node(tree, operation: str):
    n = tree.nodes.new("ShaderNodeVectorMath")
    n.operation = operation
    return n


def combine_xyz(tree, x=0.0, y=0.0, z=0.0):
    n = tree.nodes.new("ShaderNodeCombineXYZ")
    if not isinstance(x, bpy.types.NodeSocket):
        set_value(n, 0, float(x))
    if not isinstance(y, bpy.types.NodeSocket):
        set_value(n, 1, float(y))
    if not isinstance(z, bpy.types.NodeSocket):
        set_value(n, 2, float(z))
    return n


def separate_xyz(tree, source):
    n = tree.nodes.new("ShaderNodeSeparateXYZ")
    link(tree, source, n.inputs[0])
    return n


def map_range(tree, value_socket, from_min: float, from_max: float, to_min: float, to_max: float,
              *, clamp: bool = True):
    n = tree.nodes.new("ShaderNodeMapRange")
    n.clamp = clamp
    link(tree, value_socket, n.inputs["Value"])
    set_value(n, 1, from_min)
    set_value(n, 2, from_max)
    set_value(n, 3, to_min)
    set_value(n, 4, to_max)
    return n


def angle_radians(degrees: float) -> float:
    return math.radians(degrees)


def euler_to_rotation(tree, euler_socket):
    n = tree.nodes.new("FunctionNodeEulerToRotation")
    link(tree, euler_socket, n.inputs[0])
    return n


def align_rotation(tree, vector_socket):
    n = tree.nodes.new("FunctionNodeAlignRotationToVector")
    n.axis = "Z"
    link(tree, vector_socket, n.inputs["Vector"])
    return n


# --------------------------------------------------------------------------- #
#  Modificador + instanciação de árvores
# --------------------------------------------------------------------------- #

def attach_tree(obj: bpy.types.Object, tree: bpy.types.NodeTree,
                modifier_name: str = "MoGraph GN") -> bpy.types.Modifier:
    """Cria/atualiza o modificador Nodes sem tocar nos outros modificadores."""
    mod = obj.modifiers.get(modifier_name)
    if mod is None or mod.type != "NODES":
        mod = obj.modifiers.new(modifier_name, "NODES")
    mod.node_group = tree
    return mod


def set_modifier_input(obj: bpy.types.Object, modifier_name: str, socket_identifier: str, value) -> bool:
    """Atualiza UM input exposto — não reconstrói a árvore.

    É o caminho rápido usado pelos sliders da UI para não recalcular a árvore
    inteira a cada frame de animação.
    """
    mod = obj.modifiers.get(modifier_name)
    if mod is None or mod.type != "NODES":
        return False
    try:
        # Blender 4.x+/5.x: modificador expõe os inputs em `mod.keys` (IDPropertyGroup).
        mod.keys[socket_identifier] = value
    except (KeyError, TypeError, AttributeError):
        try:
            mod[socket_identifier] = value
        except (KeyError, TypeError, AttributeError):
            return False
    return True


def get_modifier_input(obj: bpy.types.Object, modifier_name: str, socket_identifier: str, fallback=None):
    mod = obj.modifiers.get(modifier_name)
    if mod is None or mod.type != "NODES":
        return fallback
    try:
        return mod.keys[socket_identifier]
    except (KeyError, TypeError, AttributeError):
        try:
            return mod[socket_identifier]
        except (KeyError, TypeError, AttributeError):
            return fallback


def ensure_material_slot(obj: bpy.types.Object) -> bpy.types.Material:
    mat = obj.active_material
    if mat is None:
        mat = bpy.data.materials.new(f"{obj.name}_MoGraph_Mat")
        mat.use_nodes = True
        obj.data.materials.append(mat)
    return mat


def copy_to_collection(objs: Sequence[bpy.types.Object], coll: bpy.types.Collection) -> None:
    for o in objs:
        if o.name not in coll.objects:
            coll.objects.link(o)
