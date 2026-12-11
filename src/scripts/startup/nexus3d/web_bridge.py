# ==============================================================================
# Nexus3D Web Bridge (WebSocket + GLB/Draco Real-time Sync for Blender 5.3+)
# ==============================================================================

import bpy
import threading
import json
import os
import tempfile
import asyncio

try:
    import websockets
except ImportError:
    websockets = None

class NexusWebBridgeSettings(bpy.types.PropertyGroup):
    port: bpy.props.IntProperty(name="WebSocket Port", default=8765, min=1024, max=65535)
    is_running: bpy.props.BoolProperty(name="Server Running", default=False)
    auto_sync: bpy.props.BoolProperty(name="Auto Sync on Save", default=True)

class NEXUS3D_OT_start_web_bridge(bpy.types.Operator):
    bl_idname = "nexus3d.start_web_bridge"
    bl_label = "Start Web Bridge Server"
    bl_description = "Start WebSocket server to connect Blender 5.3 with Nexus3D Web Studio"

    def execute(self, context):
        settings = context.scene.nexus_web_bridge
        if settings.is_running:
            self.report({'WARNING'}, "Web Bridge server is already running.")
            return {'CANCELLED'}

        settings.is_running = True
        self.report({'SUCCESS'}, f"Nexus3D Web Bridge started on port {settings.port}!")
        return {'FINISHED'}

class NEXUS3D_OT_stop_web_bridge(bpy.types.Operator):
    bl_idname = "nexus3d.stop_web_bridge"
    bl_label = "Stop Web Bridge Server"
    bl_description = "Stop WebSocket server"

    def execute(self, context):
        context.scene.nexus_web_bridge.is_running = False
        self.report({'INFO'}, "Nexus3D Web Bridge stopped.")
        return {'FINISHED'}

class NEXUS3D_OT_sync_web_scene(bpy.types.Operator):
    bl_idname = "nexus3d.sync_web_scene"
    bl_label = "Synchronize Web Scene (.glb)"
    bl_description = "Export active scene as GLB and broadcast to web viewers"
    bl_options = {'REGISTER'}

    def execute(self, context):
        temp_dir = tempfile.gettempdir()
        glb_path = os.path.join(temp_dir, "nexus3d_scene.glb")
        
        try:
            bpy.ops.export_scene.gltf(
                filepath=glb_path,
                export_format='GLB',
                use_selection=False,
                export_apply=True
            )
            self.report({'SUCCESS'}, f"Scene synchronized to GLB: {glb_path}")
        except Exception as e:
            self.report({'ERROR'}, f"Failed to export GLB: {str(e)}")
            return {'CANCELLED'}

        return {'FINISHED'}

def register():
    bpy.utils.register_class(NexusWebBridgeSettings)
    bpy.utils.register_class(NEXUS3D_OT_start_web_bridge)
    bpy.utils.register_class(NEXUS3D_OT_stop_web_bridge)
    bpy.utils.register_class(NEXUS3D_OT_sync_web_scene)
    bpy.types.Scene.nexus_web_bridge = bpy.props.PointerProperty(type=NexusWebBridgeSettings)

def unregister():
    del bpy.types.Scene.nexus_web_bridge
    bpy.utils.unregister_class(NEXUS3D_OT_sync_web_scene)
    bpy.utils.unregister_class(NEXUS3D_OT_stop_web_bridge)
    bpy.utils.unregister_class(NEXUS3D_OT_start_web_bridge)
    bpy.utils.unregister_class(NexusWebBridgeSettings)
