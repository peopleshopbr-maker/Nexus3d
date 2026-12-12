"""MoGraph Studio C4D-Flow — camada MoGraph estilo Cinema 4D para Blender 5.3+.

Fluxo C4D sobre Geometry Nodes nativos:
  * Cloner (Linear / Grid / Radial) com árvore gerada em Python.
  * Effectors (Plain / Random / Delay-Spring) com Empty de falloff visual.
  * Texto 3D paramétrico com pilha Weld + Bevel + Weighted Normal (+ Remesh seguro).
  * Null Group preservando transformações.
  * Presets de animação de texto com curvas Bézier (Easy Ease).
  * Exportador .GLB com bake temporário e limpeza em `try/finally`.

Contrato de segurança:
  1. Nenhum keymap do Blender é modificado.
  2. Nenhum painel nativo é substituído (um menu é ACRESCENTADO ao header).
  3. `unregister()` remove classes, propriedades, menus, árvores de nós e objetos
     auxiliares criados pelo add-on — nenhum resíduo no arquivo .blend.
"""

from __future__ import annotations

import bpy

from . import core, ui

bl_info = {
    "name": "MoGraph Studio C4D-Flow",
    "author": "MoGraph Studio",
    "version": (1, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Header > MoGraph | View3D > Sidebar (N) > MoGraph",
    "description": "Cloners, Effectors e motion design estilo C4D sobre Geometry Nodes",
    "category": "Add Mesh",
}

# Identificador de pacote (usado por manifests e por helpers de depuração).
ADDON_TAG = "mograph_studio"

_modules_registered = False


def register() -> None:
    """Registra core e UI. Idempotente: chamadas repetidas são seguras."""
    global _modules_registered
    if _modules_registered:
        return
    core.register()
    ui.register()
    _modules_registered = True


def unregister() -> None:
    """Desfaz exatamente o que `register()` fez, sem deixar resíduos."""
    global _modules_registered
    if not _modules_registered:
        return
    try:
        ui.unregister()
    finally:
        core.unregister()
    _modules_registered = False


if __name__ == "__main__":
    register()
