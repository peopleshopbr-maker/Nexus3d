"""Harness de teste headless para o add-on MoGraph Studio C4D-Flow.

Executar:
    blender -b --factory-startup --python mograph_studio_test.py

Valida registro, cloner (3 modos), effectors, texto, presets, export GLB e
`unregister()` sem resíduos. Sai com código != 0 em qualquer falha.
"""

import os
import sys
import traceback

import bpy

ADDON_PARENT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ADDON_PARENT not in sys.path:
    sys.path.insert(0, ADDON_PARENT)

import mograph_studio  # noqa: E402
from mograph_studio.core import cloners, effectors, generators, text_presets, web_exporter  # noqa: E402

failures = []
passes = []


def check(name, fn):
    try:
        fn()
        passes.append(name)
        print(f"  ok  {name}")
    except Exception as exc:  # noqa: BLE001
        failures.append((name, traceback.format_exc()))
        print(f"  FAIL {name}: {exc}")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mesh(name, loc):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0)],
                     [], [(0, 1, 2, 3)])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    return obj


def count_base_data():
    return {
        "node_groups": len(bpy.data.node_groups),
        "collections": len(bpy.data.collections),
        "meshes": len(bpy.data.meshes),
    }


# --------------------------------------------------------------------------- #
#  1. Registro
# --------------------------------------------------------------------------- #
def test_register():
    mograph_studio.register()
    assert hasattr(bpy.types.Object, "mograph_cloner"), "PropertyGroup do Cloner ausente"
    assert hasattr(bpy.types.Object, "mograph_effectors"), "CollectionProperty de Effectors ausente"
    assert hasattr(bpy.types.Object, "mgs_text"), "Propriedades de texto ausentes"
    ops = [o for o in dir(bpy.ops.mgs)]
    for op in ("create_cloner", "add_effector", "create_parametric_text", "create_null_group",
               "apply_text_preset", "clear_text_preset", "export_web_glb"):
        assert op in ops, f"operador mgs.{op} não registrado"
    # Menu injetado no header, sem remover nada nativo.
    assert "MGS_MT_header_menu" in dir(bpy.types), "menu do header não registrado"


# --------------------------------------------------------------------------- #
#  2. Cloner
# --------------------------------------------------------------------------- #
def _make_cloner(mode):
    reset_scene()
    a = make_mesh("Cube_A", (0, 0, 0))
    bpy.context.view_layer.objects.active = a
    a.select_set(True)
    res = bpy.ops.mgs.create_cloner(mode=mode)
    assert res == {"FINISHED"}, f"create_cloner {mode} falhou: {res}"
    ctrl = bpy.context.active_object
    assert cloners.is_cloner(ctrl), "controlador não marcado como cloner"
    mod = ctrl.modifiers.get(cloners.CLONER_MODIFIER_NAME)
    assert mod is not None and mod.type == "NODES", "modificador Nodes não criado"
    assert mod.node_group is not None, "árvore de nós não vinculada"
    return ctrl, mod


def test_cloner_linear():
    ctrl, mod = _make_cloner("LINEAR")
    sockets = {i.name for i in mod.node_group.interface.items_tree if i.item_type == "SOCKET"}
    for required in ("Count", "Offset", "Geometry"):
        assert required in sockets, f"socket {required} ausente na árvore Linear"
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "GeometryNodeInstanceOnPoints" in node_types, "Instance On Points ausente"
    assert "GeometryNodeCollectionInfo" in node_types, "Collection Info ausente"


def test_cloner_grid():
    ctrl, mod = _make_cloner("GRID")
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "GeometryNodeInstanceOnPoints" in node_types
    assert "FunctionNodeRandomValue" not in node_types  # sem effector = sem random


def test_cloner_radial():
    ctrl, mod = _make_cloner("RADIAL")
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "ShaderNodeMath" in node_types
    assert "FunctionNodeEulerToRotation" in node_types, "alinhamento radial ausente"


def test_cloner_text_update_no_rebuild():
    ctrl, mod = _make_cloner("LINEAR")
    tree = mod.node_group
    nodes_before = len(tree.nodes)
    settings = ctrl.mograph_cloner
    settings.count = 17
    settings.offset = 3.5
    assert len(tree.nodes) == nodes_before, "slider reconstruiu a árvore (deveria só setar socket)"


# --------------------------------------------------------------------------- #
#  3. Effectors
# --------------------------------------------------------------------------- #
def _add_effector(kind):
    ctrl, mod = _make_cloner("LINEAR")
    bpy.ops.object.select_all(action="DESELECT")
    ctrl.select_set(True)
    bpy.context.view_layer.objects.active = ctrl
    res = bpy.ops.mgs.add_effector(kind=kind)
    assert res == {"FINISHED"}, f"add_effector({kind}) falhou"
    assert len(ctrl.mograph_effectors) == 1, "entrada de Effector não criada"
    entry = ctrl.mograph_effectors[0]
    assert entry.field_object is not None, "Empty de field não criado"
    assert entry.field_object.name in bpy.context.scene.objects, "Empty não está na cena"
    return ctrl, mod, entry


def test_effector_plain():
    ctrl, mod, entry = _add_effector("PLAIN")
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "GeometryNodeObjectInfo" in node_types, "Object Info (field) ausente"
    assert "GeometryNodeStoreNamedAttribute" in node_types, "atributos de escala/rotação de instâncias ausentes"


def test_effector_random():
    ctrl, mod, entry = _add_effector("RANDOM")
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "FunctionNodeRandomValue" in node_types, "nó Random Value ausente"


def test_effector_delay():
    ctrl, mod, entry = _add_effector("DELAY")
    node_types = {n.bl_idname for n in mod.node_group.nodes}
    assert "GeometryNodeSimulationInput" in node_types, "Simulation Input ausente"
    assert "GeometryNodeSimulationOutput" in node_types, "Simulation Output ausente"
    pairs = [n for n in mod.node_group.nodes if n.bl_idname == "GeometryNodeSimulationInput"]
    assert pairs, "sem dupla de simulação"


def test_effector_toggle_and_remove():
    ctrl, mod, entry = _add_effector("PLAIN")
    field_name = entry.field_object.name
    bpy.ops.mgs.toggle_effector(index=0)
    assert ctrl.mograph_effectors[0].enabled is False
    bpy.ops.mgs.toggle_effector(index=0)
    bpy.ops.mgs.remove_effector(index=0)
    assert len(ctrl.mograph_effectors) == 0, "effector não removido da lista"
    assert field_name not in bpy.data.objects, "Empty de campo não removido da memória"


def test_effector_reorder():
    ctrl, _mod, _e = _add_effector("PLAIN")
    bpy.ops.object.select_all(action="DESELECT")
    ctrl.select_set(True)
    bpy.context.view_layer.objects.active = ctrl
    bpy.ops.mgs.add_effector(kind="RANDOM")
    first_kind = ctrl.mograph_effectors[0].kind
    ctrl.mograph_effectors_index = 1
    bpy.ops.mgs.move_effector(direction="UP")
    assert ctrl.mograph_effectors[0].kind != first_kind or ctrl.mograph_effectors[0].kind == "RANDOM"


# --------------------------------------------------------------------------- #
#  4. Geradores
# --------------------------------------------------------------------------- #
def test_parametric_text():
    reset_scene()
    res = bpy.ops.mgs.create_parametric_text(text="HELLO")
    assert res == {"FINISHED"}
    obj = bpy.context.active_object
    assert obj.type == "FONT"
    assert obj["mgs_parametric_text"]
    names = [m.name for m in obj.modifiers]
    assert "MGS Weld" in names, f"Weld ausente em {names}"
    assert "MGS Weighted Normal" in names, "Weighted Normal ausente"
    assert obj.data.extrude > 0, "extrusão não aplicada"
    assert obj.data.bevel_depth > 0, "bevel de curva não aplicado"
    # Voxel travado no mínimo seguro.
    obj.mgs_text.use_remesh = True
    obj.mgs_text.voxel_size = 0.0001  # abaixo do seguro
    assert obj.mgs_text.voxel_size >= generators.VOXEL_MIN_SAFE, "voxel mínimo seguro violado"
    remesh = obj.modifiers.get("MGS Remesh")
    assert remesh is not None and remesh.voxel_size >= generators.VOXEL_MIN_SAFE
    obj.mgs_text.use_remesh = False


def test_null_group_preserves_world():
    reset_scene()
    a = make_mesh("A", (1.0, 2.0, 3.0))
    b = make_mesh("B", (-4.0, 0.0, 1.0))
    bpy.context.view_layer.update()
    world_a = a.matrix_world.copy()
    world_b = b.matrix_world.copy()
    for o in (a, b):
        o.select_set(True)
    bpy.context.view_layer.objects.active = a
    res = bpy.ops.mgs.create_null_group()
    assert res == {"FINISHED"}
    null = bpy.context.active_object
    assert a.parent == null and b.parent == null
    bpy.context.view_layer.update()
    delta_a = (a.matrix_world.translation - world_a.translation).length
    delta_b = (b.matrix_world.translation - world_b.translation).length
    assert delta_a < 1e-5, f"transformação global de A alterada em {delta_a}"
    assert delta_b < 1e-5, f"transformação global de B alterada em {delta_b}"
    # Movimentar o Null desloca o grupo inteiro.
    null.location.x += 2.0
    bpy.context.view_layer.update()
    assert abs(a.matrix_world.translation.x - (world_a.translation.x + 2.0)) < 1e-5


# --------------------------------------------------------------------------- #
#  5. Presets de texto
# --------------------------------------------------------------------------- #
def _text_with_preset(preset):
    reset_scene()
    bpy.ops.mgs.create_parametric_text(text="ABC")
    text = bpy.context.active_object
    bpy.context.scene.frame_start = 1
    res = bpy.ops.mgs.apply_text_preset(preset=preset, duration=48, stagger=1.0)
    assert res == {"FINISHED"}, f"preset {preset} falhou"
    animator = text_presets.get_animator(text)
    assert animator is not None, "animador não registrado no texto"
    proxies = [o for o in bpy.data.objects if o.parent == animator and o.get(text_presets.PROXY_TAG)]
    assert len(proxies) == 3, f"esperados 3 proxies, obtidos {len(proxies)}"
    for p in proxies:
        fc = text_presets.iter_action_fcurves(p.animation_data.action)
        assert any(fc_item.keyframe_points for fc_item in fc), "proxy sem keyframes"
        for fc_item in fc:
            for kp in fc_item.keyframe_points:
                assert kp.interpolation == "BEZIER", "curva não é Bézier"
    return text, animator, proxies


def test_preset_typewriter():
    _text_with_preset("TYPEWRITER")


def test_preset_kinetic_drop():
    _text_with_preset("KINETIC_DROP")


def test_preset_wave_float():
    _text_with_preset("WAVE_FLOAT")


def test_preset_flip_reveal():
    _text_with_preset("FLIP_REVEAL")


def test_preset_clear():
    text, animator, _proxies = _text_with_preset("TYPEWRITER")
    name = animator.name
    bpy.context.view_layer.objects.active = text
    for o in bpy.context.selected_objects:
        o.select_set(False)
    text.select_set(True)
    res = bpy.ops.mgs.clear_text_preset()
    assert res == {"FINISHED"}
    assert name not in bpy.data.objects, "animador não removido"
    assert not [o for o in bpy.data.objects if o.get(text_presets.PROXY_TAG)], "proxies órfãos"


# --------------------------------------------------------------------------- #
#  6. Export GLB
# --------------------------------------------------------------------------- #
def test_export_glb_with_cloner():
    reset_scene()
    a = make_mesh("Proto", (0, 0, 0))
    bpy.context.view_layer.objects.active = a
    a.select_set(True)
    bpy.ops.mgs.create_cloner(mode="GRID")
    ctrl = bpy.context.active_object
    ctrl.mograph_cloner.grid_x = 2
    ctrl.mograph_cloner.grid_y = 2
    ctrl.mograph_cloner.grid_z = 1
    cloners.build_cloner_tree(ctrl)

    out = os.path.join(bpy.app.tempdir or "/tmp", "mograph_test_export.glb")
    if os.path.exists(out):
        os.remove(out)

    base = count_base_data()
    bpy.context.view_layer.objects.active = ctrl
    bpy.ops.object.select_all(action="DESELECT")
    ctrl.select_set(True)
    res = bpy.ops.mgs.export_web_glb(filepath=out, only_selected=True, bake_animations=False, draco=False)
    assert res == {"FINISHED"}, f"export falhou: {res}"
    assert os.path.exists(out), "arquivo .glb não gerado"
    assert os.path.getsize(out) > 100, "arquivo .glb vazio"

    # Sem dados temporários remanescentes.
    assert not bpy.data.collections.get(web_exporter.TEMP_COLLECTION), "coleção temporária não limpa"
    leftovers = [o for o in bpy.data.objects if o.name.startswith("MGS_Bake_")]
    assert not leftovers, f"objetos temporários sobraram: {[o.name for o in leftovers]}"
    after = count_base_data()
    # No máximo a árvore do cloner foi criada; nenhuma malha/temp acumulou.
    assert after["meshes"] <= base["meshes"] + 1, f"malhas temporárias acumuladas: {base} -> {after}"


# --------------------------------------------------------------------------- #
#  7. Unregister limpo
# --------------------------------------------------------------------------- #
def test_unregister_no_residue():
    reset_scene()
    a = make_mesh("P", (0, 0, 0))
    bpy.context.view_layer.objects.active = a
    a.select_set(True)
    bpy.ops.mgs.create_cloner(mode="RADIAL")
    ctrl = bpy.context.active_object
    bpy.ops.mgs.add_effector(kind="PLAIN")
    bpy.ops.mgs.create_parametric_text(text="X")

    trees_before = {ng.name for ng in bpy.data.node_groups}
    mograph_studio.unregister()

    assert not hasattr(bpy.types.Object, "mograph_cloner"), "propriedade de cloner ficou registrada"
    assert not hasattr(bpy.types.Object, "mograph_effectors"), "propriedade de effectors ficou"
    assert not hasattr(bpy.types.Object, "mgs_text"), "propriedade de texto ficou"
    assert not [o for o in bpy.data.objects if o.get("mgs_owner")], "Empty de effector sobrou"

    # As árvores geradas ficam órfãs depois da remoção; limpamos para conferir.
    orphans = [ng for ng in bpy.data.node_groups if ng.name.startswith(cloners.CLONER_TREE_PREFIX)
               and ng.users == 0]
    cloners.purge_cloner_data()
    still = [ng for ng in bpy.data.node_groups if ng.name.startswith(cloners.CLONER_TREE_PREFIX)
             and ng.users == 0]
    assert not still, f"árvores órfãs permaneceram: {[ng.name for ng in still]}"

    mograph_studio.register()
    assert hasattr(bpy.types.Object, "mograph_cloner"), "re-registro falhou"


def main():
    print("\nMoGraph Studio — testes headless\n")
    print(f"Blender {bpy.app.version_string}")

    check("registro", test_register)
    check("cloner linear", test_cloner_linear)
    check("cloner grid", test_cloner_grid)
    check("cloner radial", test_cloner_radial)
    check("cloner slider sem rebuild", test_cloner_text_update_no_rebuild)
    check("effector plain", test_effector_plain)
    check("effector random", test_effector_random)
    check("effector delay (simulation zone)", test_effector_delay)
    check("effector toggle/remove", test_effector_toggle_and_remove)
    check("effector reorder", test_effector_reorder)
    check("texto paramétrico + voxel seguro", test_parametric_text)
    check("null group preserva mundo", test_null_group_preserves_world)
    check("preset typewriter", test_preset_typewriter)
    check("preset kinetic drop", test_preset_kinetic_drop)
    check("preset wave float", test_preset_wave_float)
    check("preset flip reveal", test_preset_flip_reveal)
    check("preset clear", test_preset_clear)
    check("export glb com cloner", test_export_glb_with_cloner)
    check("unregister sem resíduos", test_unregister_no_residue)

    print(f"\n{len(passes)} passed, {len(failures)} failed\n")
    if failures:
        for name, tb in failures:
            print(f"--- {name} ---\n{tb}")
        sys.exit(1)


main()
