import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
curve = bpy.data.curves.new("T", type="FONT")
curve.body = "ABC"
curve.extrude = 0.12
obj = bpy.data.objects.new("T", curve)
sc.collection.objects.link(obj)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj

print("hasattr WEIGHTED_NORMAL:", obj.modifiers.new("M_WN", "WEIGHTED_NORMAL"))
print("remaining modifiers:", [m.name for m in obj.modifiers])
print("--- convert ---")
r = bpy.ops.object.convert(target="MESH")
print("convert result", r, "obj now", obj.name, obj.type, "mesh", obj.data.name, "polys", len(obj.data.polygons))
print("--- weighted normal on mesh ---")
wn = obj.modifiers.new("W", "WEIGHTED_NORMAL")
if wn:
    print("wn attrs", [a for a in dir(wn) if a in ("keep_sharp", "weight", "mode", "weight", "thresh")])
    wn.keep_sharp = True
    wn.weight = 50
    print("wn ok")
else:
    print("wn None")
dg = bpy.context.evaluated_depsgraph_get()
ev = obj.evaluated_get(dg)
me = ev.to_mesh()
print("evaluated", ev.type, len(me.vertices), len(me.polygons))
ev.to_mesh_clear()

print("--- uv layer survived? ---")
print([l.name for l in obj.data.uv_layers], "materials", [m.name if m else None for m in obj.data.materials])
