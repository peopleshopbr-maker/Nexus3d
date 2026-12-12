"""Barra de acesso rápido no cabeçalho da 3D Viewport (estilo C4D).

Um único menu "MoGraph" com 4 submenus — nunca poluímos a barra com dezenas de
ícones, e nunca sobrescrevemos atalhos do Blender.
"""

from __future__ import annotations

import bpy

from ..core import cloners as CL


def _active_cloner(context):
    return CL.get_cloner_settings(context.active_object)


class MGS_MT_header_menu(bpy.types.Menu):
    """Menu compacto de acesso rápido do MoGraph Studio."""

    bl_idname = "MGS_MT_header_menu"
    bl_label = "MoGraph Studio"

    def draw(self, context):
        layout = self.layout

        gen = layout.column(align=True)
        gen.label(text="Geradores", icon="GEOMETRY_NODES")
        gen.operator("mgs.create_parametric_text", text="Texto 3D Paramétrico", icon="FONT_DATA")
        gen.operator("mgs.create_null_group", text="Null Group", icon="EMPTY_AXIS")

        layout.separator()
        mg = layout.column(align=True)
        mg.label(text="MoGraph Cloner", icon="MOD_ARRAY")
        op = mg.operator("mgs.create_cloner", text="Linear", icon="ALIGN_LEFT")
        op.mode = "LINEAR"
        op = mg.operator("mgs.create_cloner", text="Grid", icon="MESH_GRID")
        op.mode = "GRID"
        op = mg.operator("mgs.create_cloner", text="Radial", icon="MOD_LATTICE")
        op.mode = "RADIAL"

        layout.separator()
        eff = layout.column(align=True)
        eff.label(text="Effectors", icon="SNAP_FACE")
        has_cloner = _active_cloner(context) is not None
        eff.enabled = has_cloner
        op = eff.operator("mgs.add_effector", text="Plain", icon="SNAP_FACE")
        op.kind = "PLAIN"
        op = eff.operator("mgs.add_effector", text="Random", icon="RNDCURVE")
        op.kind = "RANDOM"
        op = eff.operator("mgs.add_effector", text="Delay / Spring", icon="MOD_WAVE")
        op.kind = "DELAY"

        layout.separator()
        layout.operator("mgs.export_web_glb", text="Exportar Web (.GLB)", icon="EXPORT")


def draw_header(self, context):
    """Injetado em VIEW3D_HT_header — um único botão de menu."""
    layout = self.layout
    layout.menu("MGS_MT_header_menu", text="MoGraph", icon="NODETREE")


_CLASSES = (MGS_MT_header_menu,)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.VIEW3D_HT_header.append(draw_header)


def unregister() -> None:
    try:
        bpy.types.VIEW3D_HT_header.remove(draw_header)
    except (ValueError, RuntimeError):
        pass
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
