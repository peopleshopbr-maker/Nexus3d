import bpy

c = bpy.data.curves.new("T", type="FONT")
c.body = "MoGraph"
c.extrude = 0.12
c.bevel_depth = 0.012
c.bevel_resolution = 2
o = bpy.data.objects.new("T", c)
bpy.context.scene.collection.objects.link(o)
o["mgs_parametric_text"] = True

dg = bpy.context.evaluated_depsgraph_get()
ev = o.evaluated_get(dg)
print("ev data type:", type(ev.data).__name__)
me = bpy.data.meshes.new_from_object(ev)
print("verts:", len(me.vertices), "faces:", len(me.polygons))
print("no to_mesh test:")

# to_mesh test
ob = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
me2 = ob.to_mesh()
print("to_mesh verts:", len(me2.vertices) if me2 else None)
ob.to_mesh_clear()

# check existing add-on style
c2 = bpy.data.curves.new("T2", type="FONT")
c2.body = "Hi"
o2 = bpy.data.objects.new("T2", c2)
bpy.context.scene.collection.objects.link(o2)
w = o2.modifiers.new("MGS Weld", "WELD")
print("weld on font ok:", w.name)
bpy.context.view_layer.update()
