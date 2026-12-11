# ==============================================================================
# Nexus3D Startup Module for Blender 5.3+ (Mixar Architecture)
# Automatically registers operators, panels, AI agent, layered painting, and web bridge.
# ==============================================================================

bl_info = {
    "name": "Nexus3D Studio Overlay",
    "author": "Nexus3D Open-Source Community",
    "version": (1, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar > Nexus3D",
    "description": "Next-gen 3D editing overlay with AI multi-provider agent, layered PBR paint, and web bridge.",
    "warning": "",
    "wiki_url": "https://github.com/nexus3d/nexus3d",
    "category": "3D View",
}

import bpy
from . import ai_agent
from . import layered_paint
from . import mesh_tools
from . import ui_panels
from . import web_bridge
from . import preferences_interface

modules = [
    ai_agent,
    layered_paint,
    mesh_tools,
    ui_panels,
    web_bridge,
    preferences_interface,
]

def register():
    print("==================================================")
    print("Initializing Nexus3D Studio Overlay for Blender 5.3+")
    print("==================================================")
    for mod in modules:
        if hasattr(mod, "register"):
            mod.register()

def unregister():
    print("Unregistering Nexus3D Studio Overlay...")
    for mod in reversed(modules):
        if hasattr(mod, "unregister"):
            mod.unregister()

if __name__ == "__main__":
    register()
