# File: tests_blender/_probe.py
"""Probe: WELD / REMESH / WEIGHTED_NORMAL em FONT -> MESH (Blender 5.3+).

Executar headless:
    blender -b --factory-startup -P tests_blender/_probe.py

Objetivo: validar a cadeia nao destrutiva do add-on e o ponto exato em que o
WEIGHTED_NORMAL passa a existir (somente em MESH, nunca em FONT).
"""
import sys
import traceback
import bpy


def log(msg: str) -> None:
    print(f"[PROBE] {msg}", flush=True)


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_test_font(name: str = "ProbeText", body: str = "C4D FLOW") -> bpy.types.Object:
    font_data = bpy.data.curves.new(name=f"{name}_Data", type="FONT")
    font_data.body = body
    font_data.extrude = 0.12
    font_data.bevel_depth = 0.015
    font_data.bevel_resolution = 2
    font_data.resolution_u = 8

    obj = bpy.data.objects.new(name, font_data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    return obj


def inspect_evaluated_mesh(obj: bpy.types.Object) -> dict:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    mesh = eval_obj.to_mesh()
    if mesh is None:
        return {"verts": 0, "edges": 0, "polys": 0, "has_custom_normals": False}

    info = {
        "verts": len(mesh.vertices),
        "edges": len(mesh.edges),
        "polys": len(mesh.polygons),
        "has_custom_normals": bool(mesh.has_custom_normals),
    }
    eval_obj.to_mesh_clear()
    return info


def to_mesh_object(name: str, source_obj: bpy.types.Object) -> bpy.types.Object:
    """Cria um objeto MESH novo a partir do resultado avaliado do FONT."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(source_obj.evaluated_get(depsgraph))
    mesh.name = f"{name}_Data"
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = source_obj.matrix_world.copy()
    return obj


def apply_modifier_specs(obj: bpy.types.Object, modifier_specs: list[tuple[str, dict]]) -> int:
    """Adiciona os modificadores especificados; devolve quantos falharam."""
    failed = 0
    for mod_type, props in modifier_specs:
        try:
            mod = obj.modifiers.new(name=f"MOD_{mod_type}", type=mod_type)
            if mod is None:
                log(
                    f"  [FALHA] modifiers.new retornou None para '{mod_type}' "
                    f"em objeto {obj.type} (modificador nao aceito por este tipo)"
                )
                failed += 1
                continue

            for key, value in props.items():
                if hasattr(mod, key):
                    setattr(mod, key, value)
                else:
                    log(f"  [AVISO] Propriedade '{key}' inexistente em {mod_type}")

            bpy.context.view_layer.update()
            stats = inspect_evaluated_mesh(obj)
            log(
                f"  [OK] {mod_type} em {obj.type} | show_viewport={mod.show_viewport} | "
                f"is_active={getattr(mod, 'is_active', 'N/A')} | stats={stats}"
            )
        except Exception as exc:
            failed += 1
            log(f"  [ERRO] Excecao ao configurar '{mod_type}': {exc}")
            traceback.print_exc()
    return failed


def run_probe_case(label: str, modifier_specs: list[tuple[str, dict]]) -> None:
    log("=" * 64)
    log(f"CASO: {label}")
    reset_scene()
    obj = create_test_font()

    base_stats = inspect_evaluated_mesh(obj)
    log(f"Base FONT (sem modificadores): {base_stats}")
    apply_modifier_specs(obj, modifier_specs)


def run_mesh_pipeline_case(label: str, font_specs: list[tuple[str, dict]],
                           mesh_specs: list[tuple[str, dict]]) -> None:
    """FONT + specs -> converte para MESH -> aplica specs de malha (Weighted Normal)."""
    log("=" * 64)
    log(f"CASO: {label}")
    reset_scene()
    font_obj = create_test_font()

    log(f"Fase 1 - FONT: {inspect_evaluated_mesh(font_obj)}")
    apply_modifier_specs(font_obj, font_specs)

    converted = None
    try:
        converted = to_mesh_object("ProbeText_MESH", font_obj)
        log(f"Fase 2 - convertido para MESH: {inspect_evaluated_mesh(converted)}")

        failed = apply_modifier_specs(converted, mesh_specs)
        if failed == 0:
            log(f"Fase 2 - pipeline de malha concluido sem falhas: {inspect_evaluated_mesh(converted)}")
    finally:
        if converted is not None:
            mesh_data = converted.data
            bpy.data.objects.remove(converted, do_unlink=True)
            bpy.data.meshes.remove(mesh_data, do_unlink=True)


def main() -> int:
    log(f"Blender version: {bpy.app.version_string}")

    run_probe_case(
        "1. WELD isolado em FONT",
        [
            ("WELD", {"merge_threshold": 0.0005, "mode": "ALL"}),
        ],
    )

    run_probe_case(
        "2. REMESH (VOXEL) isolado em FONT",
        [
            ("REMESH", {"mode": "VOXEL", "voxel_size": 0.03, "use_smooth_shade": False}),
        ],
    )

    run_probe_case(
        "3. WEIGHTED_NORMAL isolado em FONT (esperado: FALHA)",
        [
            ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "keep_sharp": True}),
        ],
    )

    run_probe_case(
        "4. Pipeline WELD -> REMESH em FONT + WEIGHTED_NORMAL apos converter",
        [
            ("WELD", {"merge_threshold": 0.0005, "mode": "ALL"}),
            ("REMESH", {"mode": "SHARP", "octree_depth": 5, "use_remove_disconnected": False}),
        ],
    )
    run_mesh_pipeline_case(
        "4b. MESH: WELD -> REMESH(SHARP) -> WEIGHTED_NORMAL",
        [
            ("WELD", {"merge_threshold": 0.0005, "mode": "ALL"}),
            ("REMESH", {"mode": "SHARP", "octree_depth": 5, "use_remove_disconnected": False}),
        ],
        [
            ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "keep_sharp": True}),
        ],
    )

    run_probe_case(
        "5. Pipeline WELD isolado em FONT (Weighted Normal exige MESH)",
        [
            ("WELD", {"merge_threshold": 0.0005, "mode": "ALL"}),
        ],
    )
    run_mesh_pipeline_case(
        "5b. MESH: WELD -> WEIGHTED_NORMAL",
        [
            ("WELD", {"merge_threshold": 0.0005, "mode": "ALL"}),
        ],
        [
            ("WEIGHTED_NORMAL", {"mode": "FACE_AREA", "keep_sharp": True}),
        ],
    )

    log("=" * 64)
    log("Probe finalizado com sucesso.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
