import bpy

c = bpy.data.curves.new("T", type="FONT")
c.body = "MoGraph"
c.extrude = 0.12
o = bpy.data.objects.new("T", c)
bpy.context.scene.collection.objects.link(o)

for t in ("WELD", "REMESH", "WEIGHTED_NORMAL", "TRIANGULATE"):
    m = o.modifiers.new("m_" + t, t)
    print(f"FONT {t}: {type(m).__name__}")

# Now the mesh conversion path (what C4D does: text -> geometry)
bpy.context.view_layer.objects.active = o
o.select_set(True)
try:
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o],
                                   selected_editable_objects=[o]):
        bpy.ops.object.convert(target="MESH")
except Exception as e:
    print("convert err:", e)
print("after convert type:", o.type)
for t in ("WELD", "REMESH", "WEIGHTED_NORMAL"):
    m = o.modifiers.new("n_" + t, t)
    print(f"MESH {t}: {type(m).__name__}")

# depsgraph evaluated mesh of a FONT with a WELD mod
c2 = bpy.data.curves.new("T2", type="FONT")
c2.body = "Hi"
o2 = bpy.data.objects.new("T2", c2)
bpy.context.scene.collection.objects.link(o2)
w = o2.modifiers.new("w", "WELD")
print("font weld mod:", w)
dg = bpy.context.evaluated_depsgraph_get()
ev = o2.evaluated_get(dg)
print("eval type:", ev.type, "verts:", len(ev.data.vertices) if ev.type == "MESH" else "n/a")
