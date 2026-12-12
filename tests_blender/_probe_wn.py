import bpy

c = bpy.data.curves.new("T", type="FONT")
c.body = "MoGraph"
c.extrude = 0.12
o = bpy.data.objects.new("T", c)
bpy.context.scene.collection.objects.link(o)

m = o.modifiers.new("MGS Weighted Normal", "WEIGHTED_NORMAL")
print("TYPE:", type(m), m)
print("props:", [p for p in dir(m) if not p.startswith("_")][:60])
for attr in ("keep_sharp", "weight", "mode", "thresh", "use_face_influence"):
    print(attr, hasattr(m, attr))
