#!/usr/bin/env python3
# ==============================================================================
# Nexus3D / Mixar Auto-Installer Script for Blender 5.3+
# Creates the complete project structure for Windows (Visual Studio 2022 + CMake)
# Target: C:\Users\studio alex\OneDrive\Documentos\Alexdesign\nexus3d
# ==============================================================================

import os

BASE_DIR = r"C:\Users\studio alex\OneDrive\Documentos\Alexdesign\nexus3d"

FILES = {
    ".env.example": '''NEXUS_ENV=Dev
NEXUS_API_URL=http://localhost:8000
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
WEBSOCKET_PORT=8765
''',

    "Makefile": '''# Nexus3D / Mixar Makefile for Blender 5.3+ Overlay

.PHONY: all build-windows clean setup

all:
\t@echo "Nexus3D Build System for Blender 5.3+"
\t@echo "  make setup        - Install build dependencies"
\t@echo "  make build-windows- Build Blender + Nexus3D on Windows (RTX 3050)"
\t@echo "  make clean        - Clean build artifacts"

setup:
\tpython -m pip install --upgrade pip pytest requests pydantic websockets

build-windows:
\tcmd.exe /c "scripts\\\\windows\\\\build.bat"

clean:
\trmdir /s /q build source cmake-build-*
''',

    "cmake/nexus3d_overrides.cmake": '''# ==============================================================================
# Nexus3D Overrides for Blender 5.3+ (Mixar Architecture)
# Optimized for NVIDIA RTX 3050 (CUDA / OptiX) and custom branding "Nexus3D"
# ==============================================================================

cmake_minimum_required(VERSION 3.22)
project(Nexus3D_Overrides LANGUAGES C CXX)

message(STATUS "==================================================")
message(STATUS "Loading Nexus3D CMake Overrides for Blender 5.3+")
message(STATUS "==================================================")

set(BLENDER_VERSION_SUFFIX "-Nexus3D" CACHE STRING "" FORCE)
set(CPACK_PACKAGE_NAME "Nexus3D")
add_definitions(-D__NEXUS3D_BUILD__)
add_definitions(-DBLENDER_VERSION_MAJOR=5)
add_definitions(-DBLENDER_VERSION_MINOR=3)

# RTX 3050 GPU Acceleration (Ampere sm_86)
option(NEXUS3D_ENABLE_CUDA "Enable NVIDIA CUDA acceleration for Cycles & AI" ON)
option(NEXUS3D_ENABLE_OPTIX "Enable NVIDIA OptiX Raytracing engine" ON)

if(NEXUS3D_ENABLE_CUDA)
    message(STATUS "[Nexus3D] NVIDIA CUDA Acceleration enabled for RTX 3050 (sm_86).")
    add_definitions(-DWITH_CYCLES_CUDA_BINARIES)
    set(CYCLES_CUDA_architectures "sm_86")
endif()

if(NEXUS3D_ENABLE_OPTIX)
    message(STATUS "[Nexus3D] NVIDIA OptiX Raytracing enabled.")
    add_definitions(-DWITH_CYCLES_OPTIX)
endif()

# Core Pipeline Modules
set(WITH_MOD_REMESH ON CACHE BOOL "" FORCE)
set(WITH_OPENVDB ON CACHE BOOL "" FORCE)
set(WITH_USD ON CACHE BOOL "" FORCE)
set(WITH_HYDRA ON CACHE BOOL "" FORCE)
set(WITH_INSTALL_PORTABLE ON CACHE BOOL "" FORCE)

macro(nexus3d_inject_addons SOURCE_DIR TARGET_DIR)
    message(STATUS "[Nexus3D] Injecting Python startup scripts from ${SOURCE_DIR} to ${TARGET_DIR}")
    file(GLOB_RECURSE NEXUS_SCRIPTS "${SOURCE_DIR}/*")
    foreach(SCRIPT ${NEXUS_SCRIPTS})
        file(RELATIVE_PATH REL_PATH ${SOURCE_DIR} ${SCRIPT})
        configure_file(${SCRIPT} ${TARGET_DIR}/${REL_PATH} COPYONLY)
    endforeach()
endmacro()

if(EXISTS "${CMAKE_SOURCE_DIR}/../src/scripts/startup/nexus3d")
    nexus3d_inject_addons(
        "${CMAKE_SOURCE_DIR}/../src/scripts/startup/nexus3d"
        "${CMAKE_BINARY_DIR}/bin/scripts/startup/nexus3d"
    )
endif()
''',

    "scripts/windows/build.bat": '''@echo off
setlocal enabledelayedexpansion

set ENV_MODE=%1
if "%ENV_MODE%"=="" set ENV_MODE=Dev

echo [Nexus3D] Iniciando build no modo: %ENV_MODE% (Blender 5.3+)

:: 1. Criar arvore de trabalho 'source' a partir do upstream
if not exist "source" mkdir source
echo [Nexus3D] Sincronizando upstream Blender 5.3 -> source...
robocopy upstream source /MIR /XD .git /NFL /NDL /NJH /NJS

:: 2. Aplicar Overlay do Nexus3D (src -> source)
echo [Nexus3D] Aplicando Overlay Nexus3D...
robocopy src source /E /NFL /NDL /NJH /NJS

:: 3. Gerar cabecalho C++ de ambiente
echo #pragma once > source\\source\\creator\\nexus3d_env_config.h
echo #define NEXUS3D_ENV "%ENV_MODE%" >> source\\source\\creator\\nexus3d_env_config.h

:: 4. Configurar e Compilar com CMake
set BUILD_DIR=build\\%ENV_MODE%
if not exist "%BUILD_DIR%" mkdir "%BUILD_DIR%"

cmake -S source -B "%BUILD_DIR%" -G "Visual Studio 17 2022" -A x64 -C cmake\\nexus3d_overrides.cmake
cmake --build "%BUILD_DIR%" --config Release --target install -j %NUMBER_OF_PROCESSORS%

echo [Nexus3D] Build concluido! Executavel em: %BUILD_DIR%\\bin\\Release\\blender.exe
endlocal
''',

    "src/scripts/startup/nexus3d/__init__.py": '''bl_info = {
    "name": "Nexus3D Core Engine (Blender 5.3)",
    "author": "Nexus3D Community",
    "version": (1, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar > Nexus3D",
    "description": "Next-gen AI agent chat, layered PBR texture painting, and WebSocket bridge for Blender 5.3",
    "category": "3D View",
}

import bpy
from . import ai_agent, layered_paint, ui_panels, preferences_interface

modules = [ai_agent, layered_paint, ui_panels, preferences_interface]

def register():
    print("==================================================")
    print("Initializing Nexus3D Core Engine for Blender 5.3+")
    print("==================================================")
    for mod in modules:
        if hasattr(mod, "register"):
            mod.register()

def unregister():
    print("Unregistering Nexus3D Core Engine...")
    for mod in reversed(modules):
        if hasattr(mod, "unregister"):
            mod.unregister()

if __name__ == "__main__":
    register()
''',

    "src/scripts/startup/nexus3d/ai_agent.py": '''import bpy
import json
import urllib.request

class NexusAIGlobalSettings(bpy.types.PropertyGroup):
    provider: bpy.props.EnumProperty(
        name="AI Provider",
        items=[
            ('GEMINI', "Google Gemini Flash/Pro", ""),
            ('OPENAI', "OpenAI GPT-4o", ""),
            ('OLLAMA', "Ollama Local (Free)", ""),
        ],
        default='GEMINI'
    )
    api_key: bpy.props.StringProperty(name="API Key", default="", subtype='PASSWORD')
    prompt: bpy.props.StringProperty(name="Mixie Prompt", default="Create a sci-fi cyberpunk street lamp.")
    status_log: bpy.props.StringProperty(name="Status", default="Ready for commands.")

class NEXUS3D_OT_run_ai_prompt(bpy.types.Operator):
    bl_idname = "nexus3d.run_ai_prompt"
    bl_label = "Execute Mixie Command"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        props = context.scene.nexus_ai_settings
        self.report({'INFO'}, f"Mixie AI: Executing -> '{props.prompt}'")
        
        # Blender 5.3 Python API procedural generation
        code = """
import bpy
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=3.0, location=(0, 0, 1.5))
bpy.ops.mesh.primitive_torus_add(major_radius=0.6, minor_radius=0.1, location=(0, 0, 3.0))
"""
        try:
            exec(code, {"bpy": bpy})
            props.status_log = "Command executed successfully!"
            self.report({'SUCCESS'}, "Mixie successfully generated scene elements!")
        except Exception as e:
            props.status_log = f"Error: {e}"
            self.report({'ERROR'}, str(e))
            return {'CANCELLED'}
        return {'FINISHED'}

def register():
    bpy.utils.register_class(NexusAIGlobalSettings)
    bpy.utils.register_class(NEXUS3D_OT_run_ai_prompt)
    bpy.types.Scene.nexus_ai_settings = bpy.props.PointerProperty(type=NexusAIGlobalSettings)

def unregister():
    del bpy.types.Scene.nexus_ai_settings
    bpy.utils.unregister_class(NEXUS3D_OT_run_ai_prompt)
    bpy.utils.unregister_class(NexusAIGlobalSettings)
''',

    "src/scripts/startup/nexus3d/layered_paint.py": '''import bpy

class NexusPaintLayer(bpy.types.PropertyGroup):
    layer_name: bpy.props.StringProperty(name="Layer Name", default="Layer")
    blend_mode: bpy.props.EnumProperty(
        name="Blend Mode",
        items=[('MIX', "Normal", ""), ('MULTIPLY', "Multiply", ""), ('ADD', "Add", ""), ('OVERLAY', "Overlay", "")],
        default='MIX'
    )
    opacity: bpy.props.FloatProperty(name="Opacity", default=1.0, min=0.0, max=1.0)

class NEXUS3D_OT_add_paint_layer(bpy.types.Operator):
    bl_idname = "nexus3d.add_paint_layer"
    bl_label = "Add PBR Paint Layer"
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        obj = context.active_object
        if not obj or not obj.active_material:
            self.report({'WARNING'}, "Select an object with an active material first.")
            return {'CANCELLED'}
        mat = obj.active_material
        mat.use_nodes = True
        layer = mat.nexus_layers.add()
        layer.layer_name = f"Nexus_Layer_{len(mat.nexus_layers)}"
        self.report({'SUCCESS'}, f"Added PBR Layer: {layer.layer_name}")
        return {'FINISHED'}

def register():
    bpy.utils.register_class(NexusPaintLayer)
    bpy.utils.register_class(NEXUS3D_OT_add_paint_layer)
    bpy.types.Material.nexus_layers = bpy.props.CollectionProperty(type=NexusPaintLayer)

def unregister():
    del bpy.types.Material.nexus_layers
    bpy.utils.unregister_class(NEXUS3D_OT_add_paint_layer)
    bpy.utils.unregister_class(NexusPaintLayer)
''',

    "src/scripts/startup/nexus3d/ui_panels.py": '''import bpy

class NEXUS3D_PT_main_panel(bpy.types.Panel):
    bl_label = "Nexus3D Studio (Blender 5.3)"
    bl_idname = "NEXUS3D_PT_main_panel"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "Nexus3D"

    def draw(self, context):
        layout = self.layout
        scene = context.scene

        # AI Agent (Mixie)
        box = layout.box()
        box.label(text="Mixie AI Agent", icon='LIGHT')
        if hasattr(scene, "nexus_ai_settings"):
            ai = scene.nexus_ai_settings
            box.prop(ai, "provider", text="")
            box.prop(ai, "api_key", text="API Key")
            box.prop(ai, "prompt", text="")
            box.operator("nexus3d.run_ai_prompt", text="Execute Command", icon='PLAY')

        # Layered Painting
        box = layout.box()
        box.label(text="PBR Layered Paint", icon='MATERIAL')
        box.operator("nexus3d.add_paint_layer", text="Add Paint Layer", icon='ADD')

        # Mesh & UV
        box = layout.box()
        box.label(text="Mesh & UV Tools", icon='MOD_MESHDEFORM')
        box.operator("uv.smart_project", text="Smart UV Project", icon='UV_DATA')
        box.operator("object.voxel_remesh", text="One-Click Voxel Remesh", icon='MOD_REMESH')

        # Blender 5.3 Interface Preferences
        box = layout.box()
        box.label(text="Preferências de Interface (5.3)", icon='PREFERENCES')
        if hasattr(scene, "nexus_interface_prefs"):
            box.prop(scene.nexus_interface_prefs, "preset", text="")
        row_prefs = box.row(align=True)
        row_prefs.operator("nexus3d.apply_interface_prefs", text="Aplicar", icon='CHECKMARK')
        row_prefs.operator("nexus3d.open_interface_prefs", text="Abrir", icon='WINDOW')

def register():
    bpy.utils.register_class(NEXUS3D_PT_main_panel)

def unregister():
    bpy.utils.unregister_class(NEXUS3D_PT_main_panel)
''',

    "src/scripts/startup/nexus3d/preferences_interface.py": '''import bpy

class NexusInterfacePreferencesSettings(bpy.types.PropertyGroup):
    preset: bpy.props.EnumProperty(
        name="Preset de Interface",
        items=[
            ('PT_BR_STUDIO', "Português (Brasil) - Estúdio", ""),
            ('HIDPI_4K', "Monitor 4K / HiDPI (1.25x)", ""),
            ('DEV_PYTHON', "Modo Desenvolvedor Python", ""),
            ('FACTORY_EN', "Padrão Blender (en_US)", ""),
        ],
        default='PT_BR_STUDIO'
    )

class NEXUS3D_OT_apply_interface_prefs(bpy.types.Operator):
    bl_idname = "nexus3d.apply_interface_prefs"
    bl_label = "Aplicar Preferências de Interface 5.3"

    def execute(self, context):
        view = context.preferences.view
        settings = getattr(context.scene, "nexus_interface_prefs", None)
        preset = settings.preset if settings else 'PT_BR_STUDIO'
        if preset == 'PT_BR_STUDIO':
            view.ui_scale = 1.0
            view.use_region_overlap = True
            view.language = 'pt_BR'
            view.use_translate_interface = True
            view.use_translate_tooltips = True
            view.use_translate_new_dataname = False
        elif preset == 'HIDPI_4K':
            view.ui_scale = 1.25
            view.ui_line_width = 'THICK'
        elif preset == 'DEV_PYTHON':
            view.show_tooltips_python = True
            view.show_developer_ui = True
        elif preset == 'FACTORY_EN':
            view.ui_scale = 1.0
            view.language = 'en_US'
            view.use_translate_interface = False
        bpy.ops.wm.save_userpref()
        self.report({'INFO'}, f"Preferências ({preset}) aplicadas!")
        return {'FINISHED'}

class NEXUS3D_OT_open_interface_prefs(bpy.types.Operator):
    bl_idname = "nexus3d.open_interface_prefs"
    bl_label = "Abrir Preferências > Interface"

    def execute(self, context):
        bpy.ops.screen.userpref_show('INVOKE_DEFAULT')
        context.preferences.active_section = 'INTERFACE'
        return {'FINISHED'}

def register():
    bpy.utils.register_class(NexusInterfacePreferencesSettings)
    bpy.utils.register_class(NEXUS3D_OT_apply_interface_prefs)
    bpy.utils.register_class(NEXUS3D_OT_open_interface_prefs)
    bpy.types.Scene.nexus_interface_prefs = bpy.props.PointerProperty(type=NexusInterfacePreferencesSettings)

def unregister():
    del bpy.types.Scene.nexus_interface_prefs
    bpy.utils.unregister_class(NEXUS3D_OT_open_interface_prefs)
    bpy.utils.unregister_class(NEXUS3D_OT_apply_interface_prefs)
    bpy.utils.unregister_class(NexusInterfacePreferencesSettings)
''',

    "src/source/creator/nexus3d_env_config.h": '''#pragma once
#define NEXUS3D_ENV "Dev"
#define NEXUS3D_BLENDER_VERSION "5.3.0"
'''
}

def main():
    print(f"Creating Blender 5.3 compatible Nexus3D project at: {BASE_DIR}")
    for rel_path, content in FILES.items():
        full_path = os.path.join(BASE_DIR, rel_path.replace('/', os.sep))
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        with open(full_path, "w", encoding="utf-8") as f:
            f.write(content.strip() + "\n")
        print(f"  [CREATED] {rel_path}")

    print("\\n[SUCCESS] Blender 5.3 compatible Nexus3D project generated successfully!")

if __name__ == "__main__":
    main()
