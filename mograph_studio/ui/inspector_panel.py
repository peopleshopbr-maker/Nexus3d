"""Painel Inspetor contextual "MoGraph" na aba N da 3D Viewport.

Uma única aba, conteúdo que se adapta à seleção:
  * nada selecionado  -> botões de criação + export
  * Cloner selecionado-> parâmetros do Cloner + UIList de Effectors + Effector ativo
  * Empty de Effector -> parâmetros do Effector e do falloff
  * Texto Paramétrico -> edição do texto + bevel + presets de animação

Rodapé fixo discreto com o gatilho de exportação GLB.
"""

from __future__ import annotations

import bpy

from ..core import cloners as CL
from ..core import effectors as EFF
from ..core import generators as GEN
from ..core import text_presets as TP


def _is_effector_empty(obj) -> bool:
    return obj is not None and obj.get("mgs_owner") is not None


class MGS_PT_inspector(bpy.types.Panel):
    """Inspetor contextual do MoGraph Studio."""

    bl_idname = "MGS_PT_inspector"
    bl_label = "MoGraph"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "MoGraph"
    bl_options = {"DEFAULT_CLOSED"}

    # -- seções ----------------------------------------------------------- #

    def _draw_empty_state(self, context):
        layout = self.layout
        col = layout.column(align=True)
        col.scale_y = 1.4
        col.operator("mgs.create_parametric_text", text="Texto 3D Paramétrico", icon="FONT_DATA")
        col.operator("mgs.create_null_group", text="Null Group", icon="EMPTY_AXIS")
        row = col.row(align=True)
        op = row.operator("mgs.create_cloner", text="Cloner Linear", icon="ALIGN_LEFT")
        op.mode = "LINEAR"
        op = row.operator("mgs.create_cloner", text="Grid", icon="MESH_GRID")
        op.mode = "GRID"
        op = row.operator("mgs.create_cloner", text="Radial", icon="MOD_LATTICE")
        op.mode = "RADIAL"

    def _draw_cloner(self, context, obj):
        layout = self.layout
        settings = CL.get_cloner_settings(obj)
        if settings is None:
            layout.label(text="Cloner inválido.", icon="ERROR")
            return

        box = layout.box()
        box.label(text=f"Cloner — {obj.name}", icon="MOD_ARRAY")
        box.prop(settings, "mode", expand=True)

        if settings.mode == "LINEAR":
            col = box.column(align=True)
            col.prop(settings, "count", slider=True)
            col.prop(settings, "offset", slider=True)
            col.prop(settings, "linear_axis", expand=True)
        elif settings.mode == "GRID":
            col = box.column(align=True)
            row = col.row(align=True)
            row.prop(settings, "grid_x")
            row.prop(settings, "grid_y")
            row.prop(settings, "grid_z")
            row = col.row(align=True)
            row.prop(settings, "spacing_x")
            row.prop(settings, "spacing_y")
            row.prop(settings, "spacing_z")
            total = settings.grid_x * settings.grid_y * settings.grid_z
            warn = total > CL.MAX_INSTANCES_SAFE
            col.label(
                text=f"{total} instâncias" + (" (limite seguro excedido)" if warn else ""),
                icon="ERROR" if warn else "INFO",
            )
        else:
            col = box.column(align=True)
            col.prop(settings, "radial_count", slider=True)
            col.prop(settings, "radial_radius", slider=True)
            col.prop(settings, "radial_axis", expand=True)
            row = col.row(align=True)
            row.prop(settings, "radial_angle_start", text="Início")
            row.prop(settings, "radial_angle_end", text="Fim")
            col.prop(settings, "align_radial")

        # Effectors
        eff_box = layout.box()
        header = eff_box.row()
        header.label(text="Effectors Ativos", icon="SNAP_FACE")
        add_row = header.row(align=True)
        add_row.alignment = "RIGHT"
        op = add_row.operator("mgs.add_effector", text="", icon="ADD")
        op.kind = "PLAIN"
        op = add_row.operator("mgs.add_effector", text="", icon="RNDCURVE")
        op.kind = "RANDOM"
        op = add_row.operator("mgs.add_effector", text="", icon="MOD_WAVE")
        op.kind = "DELAY"

        row = eff_box.row()
        row.template_list(
            "MGS_UL_effectors", "", obj, "mograph_effectors", obj, "mograph_effectors_index", rows=3
        )
        tools = row.column(align=True)
        tools.operator("mgs.move_effector", text="", icon="TRIA_UP").direction = "UP"
        tools.operator("mgs.move_effector", text="", icon="TRIA_DOWN").direction = "DOWN"
        tools.separator()
        tools.operator("mgs.remove_effector", text="", icon="REMOVE")

        idx = obj.mograph_effectors_index
        if 0 <= idx < len(obj.mograph_effectors):
            self._draw_effector_params(eff_box, obj.mograph_effectors[idx])

    def _draw_effector_params(self, layout, entry):
        sub = layout.column(align=True)
        sub.use_property_split = True
        sub.label(text=entry.name or "Effector", icon="EMPTY_DATA")
        sub.prop(entry, "enabled", text="Ativo")
        sub.prop(entry, "strength", slider=True)
        sub.prop(entry, "falloff_inner")
        sub.prop(entry, "falloff_outer")

        if entry.kind in {"PLAIN", "DELAY"}:
            sub.prop(entry, "offset")
            row = sub.row(align=True)
            row.prop(entry, "rot_x")
            row.prop(entry, "rot_y")
            row.prop(entry, "rot_z")
            sub.prop(entry, "scale", slider=True)
        if entry.kind == "RANDOM":
            row = sub.row(align=True)
            row.prop(entry, "random_seed")
            row.prop(entry, "random_amount")
        if entry.kind == "DELAY":
            sub.prop(entry, "spring", slider=True)

    def _draw_effector_empty(self, context, obj):
        layout = self.layout
        controller = EFF.get_controller(context.scene, obj)
        if controller is None:
            layout.label(text="Effector sem Cloner associado.", icon="ERROR")
            return
        box = layout.box()
        box.label(text="Effector (campo de influência)", icon="EMPTY_DATA")
        idx = controller.mograph_effectors_index
        entry = None
        for i, e in enumerate(controller.mograph_effectors):
            if e.field_object == obj:
                entry = e
                idx = i
                break
        if entry is None:
            box.label(text="Este Empty não está na lista.", icon="INFO")
            return
        self._draw_effector_params(box, entry)
        box.prop(obj, "empty_display_size", text="Tamanho do campo")

    def _draw_text(self, context, obj):
        layout = self.layout
        settings = obj.mgs_text

        box = layout.box()
        box.label(text=f"Texto Paramétrico — {obj.name}", icon="FONT_DATA")
        col = box.column(align=True)
        col.prop(settings, "text", text="")
        col.prop(settings, "size")
        col.prop(settings, "extrude", slider=True)
        col.prop(settings, "align_x", expand=True)
        col.prop(settings, "font")

        bevel = box.column(align=True)
        bevel.label(text="Bevel", icon="MOD_BEVEL")
        bevel.prop(settings, "bevel_depth", slider=True)
        bevel.prop(settings, "bevel_resolution")
        bevel.prop(settings, "offset")

        stack = box.column(align=True)
        stack.label(text="Pilha não destrutiva", icon="MODIFIER")
        stack.prop(settings, "use_weld")
        if settings.use_weld:
            stack.prop(settings, "weld_threshold")
        stack.prop(settings, "use_weighted_normal")
        stack.prop(settings, "use_remesh")
        if settings.use_remesh:
            row = stack.row(align=True)
            row.prop(settings, "voxel_size", slider=True)
            row.label(text=f"min {GEN.VOXEL_MIN_SAFE}", icon="LOCKED")

        presets = layout.box()
        presets.label(text="Presets de Animação de Texto", icon="ANIM")
        animator = TP.get_animator(obj)
        if animator is not None:
            presets.label(text=f"Ativo: {animator.get(TP.ANIMATOR_TAG, '—')}", icon="CHECKMARK")
        col = presets.column(align=True)
        for preset_id, label, _desc in TP.PRESETS:
            op = col.operator("mgs.apply_text_preset", text=label)
            op.preset = preset_id
        row = presets.row(align=True)
        row.operator("mgs.clear_text_preset", text="Remover Animação", icon="X")

    # -- draw -------------------------------------------------------------- #

    def draw(self, context):
        layout = self.layout
        obj = context.active_object

        if obj is None or not context.selected_objects:
            self._draw_empty_state(context)
        elif CL.is_cloner(obj):
            self._draw_cloner(context, obj)
        elif _is_effector_empty(obj):
            self._draw_effector_empty(context, obj)
        elif GEN._is_parametric_text(obj):
            self._draw_text(context, obj)
        elif obj.get(TP.ANIMATOR_TAG):
            layout.box().label(text="Animador de Texto", icon="ANIM")
            layout.operator("mgs.clear_text_preset", text="Remover Animação", icon="X")
        else:
            # Objeto comum: oferece só o que faz sentido (sem duplicar botões).
            self._draw_empty_state(context)

        # Rodapé fixo discreto.
        layout.separator(factor=1.5)
        footer = layout.box()
        footer.scale_y = 0.9
        row = footer.row(align=True)
        row.operator("mgs.export_web_glb", text="Exportar .GLB", icon="EXPORT")


class MGS_PT_export_popup(bpy.types.Panel):
    """Painel popup de exportação rápida (aberto pelo rodapé)."""

    bl_idname = "MGS_PT_export_popup"
    bl_label = "Exportação Web (.GLB)"
    bl_space_type = "VIEW_3D"
    bl_region_type = "WINDOW"

    def draw(self, context):
        layout = self.layout
        layout.label(text="Opções de Exportação", icon="EXPORT")
        op = layout.operator("mgs.export_web_glb", text="Exportar agora", icon="FILE_TICK")
        op.only_selected = True
        op.bake_animations = True
        op.draco = True


_CLASSES = (MGS_PT_inspector, MGS_PT_export_popup)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)


def unregister() -> None:
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
