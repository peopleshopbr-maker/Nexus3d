# ==============================================================================
# Nexus3D Interface Preferences Manager (Blender 5.3+)
# Implements docs.blender.org/manual/pt/5.3/editors/preferences/interface.html
# ==============================================================================

import bpy

class NexusInterfacePreferencesSettings(bpy.types.PropertyGroup):
    preset: bpy.props.EnumProperty(
        name="Preset de Interface",
        description="Aplica configurações oficiais de Preferences > Interface do Blender 5.3",
        items=[
            ('PT_BR_STUDIO', "Português (Brasil) - Estúdio", "Interface e Dicas em pt_BR, Sobreposição de Região ativa"),
            ('HIDPI_4K', "Monitor 4K / HiDPI (1.25x)", "Escala 1.25, Linhas Grossas, Sobreposição de Região"),
            ('DEV_PYTHON', "Modo Desenvolvedor Python", "Ativa Dicas de Python e Extras de Desenvolvedor"),
            ('FACTORY_EN', "Padrão Blender (en_US)", "Restaura idioma inglês padrão e escala 1.0"),
        ],
        default='PT_BR_STUDIO'
    )


class NEXUS3D_OT_apply_interface_prefs(bpy.types.Operator):
    bl_idname = "nexus3d.apply_interface_prefs"
    bl_label = "Aplicar Preferências de Interface 5.3"
    bl_description = "Configura bpy.context.preferences.view (Exibição, Editores, Tradução e Menus)"

    def execute(self, context):
        view = context.preferences.view
        settings = getattr(context.scene, "nexus_interface_prefs", None)
        preset = settings.preset if settings else 'PT_BR_STUDIO'

        if preset == 'PT_BR_STUDIO':
            view.ui_scale = 1.0
            view.ui_line_width = 'AUTO'
            view.show_splash = True
            view.show_tooltips = True
            view.use_region_overlap = True
            view.language = 'pt_BR'
            view.use_translate_interface = True
            view.use_translate_tooltips = True
            view.use_translate_new_dataname = False
            view.show_statusbar_stats = True
            view.show_statusbar_memory = True
            view.show_statusbar_vram = True
            view.show_statusbar_version = True
        elif preset == 'HIDPI_4K':
            view.ui_scale = 1.25
            view.ui_line_width = 'THICK'
            view.use_region_overlap = True
            view.use_text_antialiasing = True
        elif preset == 'DEV_PYTHON':
            view.show_tooltips = True
            view.show_tooltips_python = True
            view.show_developer_ui = True
            view.use_translate_new_dataname = False
        elif preset == 'FACTORY_EN':
            view.ui_scale = 1.0
            view.ui_line_width = 'AUTO'
            view.language = 'en_US'
            view.use_translate_interface = False
            view.use_translate_tooltips = False
            view.use_translate_new_dataname = False
            view.show_tooltips_python = False
            view.show_developer_ui = False

        bpy.ops.wm.save_userpref()
        self.report({'INFO'}, f"Preferências de Interface ({preset}) aplicadas e salvas!")
        return {'FINISHED'}


class NEXUS3D_OT_open_interface_prefs(bpy.types.Operator):
    bl_idname = "nexus3d.open_interface_prefs"
    bl_label = "Abrir Preferências > Interface"
    bl_description = "Abre a janela nativa de Preferências do Blender 5.3 na aba Interface"

    def execute(self, context):
        bpy.ops.screen.userpref_show('INVOKE_DEFAULT')
        context.preferences.active_section = 'INTERFACE'
        return {'FINISHED'}


def register():
    bpy.utils.register_class(NexusInterfacePreferencesSettings)
    bpy.utils.register_class(NEXUS3D_OT_apply_interface_prefs)
    bpy.utils.register_class(NEXUS3D_OT_open_interface_prefs)
    bpy.types.Scene.nexus_interface_prefs = bpy.props.PointerProperty(
        type=NexusInterfacePreferencesSettings
    )


def unregister():
    del bpy.types.Scene.nexus_interface_prefs
    bpy.utils.unregister_class(NEXUS3D_OT_open_interface_prefs)
    bpy.utils.unregister_class(NEXUS3D_OT_apply_interface_prefs)
    bpy.utils.unregister_class(NexusInterfacePreferencesSettings)
