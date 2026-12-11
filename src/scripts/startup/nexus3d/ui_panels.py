# ==============================================================================
# Nexus3D User Interface Panels
# Clean sidebar panel in VIEW_3D with Zen Mode and Web Bridge controls.
# ==============================================================================

import bpy

class NEXUS3D_PT_main_panel(bpy.types.Panel):
    bl_label = "Nexus3D Studio"
    bl_idname = "NEXUS3D_PT_main_panel"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "Nexus3D"

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        ai_settings = getattr(scene, "nexus_ai_settings", None)
        web_settings = getattr(scene, "nexus_web_bridge", None)

        # Header Branding
        row = layout.row(align=True)
        row.scale_y = 1.2
        row.label(text="Nexus3D v1.0 (Blender 5.3)", icon='MESH_DATA')

        layout.separator()

        # 0. Web Bridge / Live Sync Section
        box = layout.box()
        box.label(text="Web Bridge (Spline Sync)", icon='NETWORK_DRIVE')
        if web_settings:
            box.prop(web_settings, "port", text="Port")
            if not web_settings.is_running:
                box.operator("nexus3d.start_web_bridge", text="Start Server", icon='PLAY')
            else:
                box.operator("nexus3d.stop_web_bridge", text="Stop Server", icon='PAUSE')
            box.operator("nexus3d.sync_web_scene", text="Sync Scene (.glb)", icon='EXPORT')

        layout.separator()

        # 1. AI Assistant Section
        box = layout.box()
        box.label(text="AI 3D Agent (BYOK + Local)", icon='LIGHT')
        if ai_settings:
            box.prop(ai_settings, "provider", text="")
            box.prop(ai_settings, "api_key", text="API Key")
            if ai_settings.provider == 'OLLAMA':
                box.prop(ai_settings, "ollama_url", text="Ollama URL")
            box.prop(ai_settings, "prompt", text="")
            box.operator("nexus3d.run_ai_prompt", text="Execute AI Command", icon='PLAY')
            box.operator("nexus3d.clear_ai_history", text="Clear History", icon='TRASH')

        layout.separator()

        # 2. Layered Painting Section
        box = layout.box()
        box.label(text="PBR Layered Paint", icon='MATERIAL')
        box.operator("nexus3d.add_paint_layer", text="Add Paint Layer", icon='ADD')
        box.operator("nexus3d.bake_pbr_textures", text="Bake PBR Textures", icon='RENDER_STILL')

        obj = context.active_object
        if obj and obj.active_material and hasattr(obj.active_material, "nexus_layers"):
            mat = obj.active_material
            for i, layer in enumerate(mat.nexus_layers):
                row = box.row(align=True)
                row.prop(layer, "layer_name", text="", emboss=False)
                row.prop(layer, "opacity", text="Op")
                op = row.operator("nexus3d.remove_paint_layer", text="", icon='X')
                op.index = i

        layout.separator()

        # 3. Mesh & Remesh Tools
        box = layout.box()
        box.label(text="Mesh & UV Optimization", icon='MOD_MESHDEFORM')
        box.operator("nexus3d.smart_uv_unwrap", text="Smart UV Project", icon='UV_DATA')
        box.operator("nexus3d.quick_remesh", text="One-Click Voxel Remesh", icon='MOD_REMESH')

        layout.separator()

        # 4. Blender 5.3 Interface Preferences
        box = layout.box()
        box.label(text="Preferências de Interface (5.3)", icon='PREFERENCES')
        if hasattr(scene, "nexus_interface_prefs"):
            box.prop(scene.nexus_interface_prefs, "preset", text="")
        row_prefs = box.row(align=True)
        row_prefs.operator("nexus3d.apply_interface_prefs", text="Aplicar Preset", icon='CHECKMARK')
        row_prefs.operator("nexus3d.open_interface_prefs", text="Abrir", icon='WINDOW')

class NEXUS3D_OT_toggle_zen_mode(bpy.types.Operator):
    bl_idname = "nexus3d.toggle_zen_mode"
    bl_label = "Toggle Zen Mode"
    bl_description = "Hide sidebar and toolbars for distraction-free 3D viewport focus"

    def execute(self, context):
        for area in context.screen.areas:
            if area.type == 'VIEW_3D':
                for space in area.spaces:
                    if space.type == 'VIEW_3D':
                        space.show_region_ui = not space.show_region_ui
                        space.show_region_header = not space.show_region_header
        self.report({'INFO'}, "Zen Mode toggled.")
        return {'FINISHED'}

class NEXUS3D_PT_zen_header(bpy.types.Panel):
    bl_label = "Zen Mode"
    bl_idname = "NEXUS3D_PT_zen_header"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "Nexus3D"

    def draw(self, context):
        layout = self.layout
        layout.operator("nexus3d.toggle_zen_mode", text="Toggle Zen Mode", icon='FULLSCREEN')

def register():
    bpy.utils.register_class(NEXUS3D_PT_main_panel)
    bpy.utils.register_class(NEXUS3D_OT_toggle_zen_mode)
    bpy.utils.register_class(NEXUS3D_PT_zen_header)

def unregister():
    bpy.utils.unregister_class(NEXUS3D_PT_zen_header)
    bpy.utils.unregister_class(NEXUS3D_OT_toggle_zen_mode)
    bpy.utils.unregister_class(NEXUS3D_PT_main_panel)
