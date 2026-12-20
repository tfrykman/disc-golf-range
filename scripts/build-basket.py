import bpy
import math
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)

FT = 3.280839895
RIM_Z = 0.82 * FT
ZONE = 0.51 * FT
BAND_BOT = RIM_Z + ZONE
BAND_H = 0.15 * FT
BAND_R = 0.285 * FT
TRAY_IN_R = 0.33 * FT
TRAY_DEPTH = 0.22 * FT
TRAY_BOT = RIM_Z - TRAY_DEPTH
POLE_R = 0.045 * FT

def mat(name, color, rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.15
    return m

YELLOW = mat("band", (0.96, 0.78, 0.12), 0.4)
METAL = mat("metal", (0.78, 0.84, 0.88), 0.35)
CHAIN = mat("chain", (0.86, 0.90, 0.93), 0.32)
SLEEVE = mat("sleeve", (0.55, 0.60, 0.64), 0.4)

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj

def cyl(name, z0, z1, r, material, verts=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=abs(z1 - z0), location=(0, 0, (z0 + z1) / 2))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    return obj

def torus(name, loc, major, minor, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=28, minor_segments=10, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    return obj

# pole and ground sleeve
cyl("pole", 0.28, BAND_BOT + 0.08, POLE_R, METAL, 24)
cyl("sleeve", 0.0, 0.38, POLE_R + 0.07, SLEEVE, 24)
torus("collar", (0, 0, 0.38), POLE_R + 0.07, 0.035, SLEEVE)

# rounded yellow band via a squashed torus plus a short cylinder
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=BAND_R, depth=BAND_H * 0.72, location=(0, 0, BAND_BOT + BAND_H * 0.5))
band = bpy.context.active_object
band.name = "band"
band.data.materials.append(YELLOW)
bpy.ops.object.modifier_add(type="BEVEL")
band.modifiers["Bevel"].width = 0.08
band.modifiers["Bevel"].segments = 4
bpy.ops.object.modifier_apply(modifier="Bevel")

# wire basket
wire = 0.028
for i, z in enumerate((TRAY_BOT, (TRAY_BOT + RIM_Z) * 0.5, RIM_Z)):
    torus(f"tray_ring_{i}", (0, 0, z), TRAY_IN_R + wire, wire, METAL)
for i in range(12):
    a = 2 * math.pi * i / 12
    x, y = (TRAY_IN_R + wire) * math.cos(a), (TRAY_IN_R + wire) * math.sin(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=wire * 0.9, depth=TRAY_DEPTH, location=(x, y, (TRAY_BOT + RIM_Z) * 0.5))
    v = bpy.context.active_object
    v.name = f"tray_vert_{i}"
    v.data.materials.append(METAL)
for i in range(12):
    a = 2 * math.pi * i / 12
    x, y = TRAY_IN_R * math.cos(a), TRAY_IN_R * math.sin(a)
    curve = bpy.data.curves.new(f"spoke_{i}", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = wire * 0.7
    spline = curve.splines.new("POLY")
    spline.points.add(1)
    spline.points[0].co = (0.08 * math.cos(a), 0.08 * math.sin(a), TRAY_BOT - 0.02, 1)
    spline.points[1].co = (x, y, TRAY_BOT - 0.02, 1)
    obj = bpy.data.objects.new(f"spoke_{i}", curve)
    obj.data.materials.append(METAL)
    link(obj)
cyl("hub", TRAY_BOT - 0.18, TRAY_BOT + 0.12, 0.12, METAL, 16)

# 10 chunky chains with oversized links
link_mesh_data = None
for i in range(10):
    a = 2 * math.pi * i / 10
    top = Vector(((BAND_R - 0.08) * math.cos(a), (BAND_R - 0.08) * math.sin(a), BAND_BOT + 0.02))
    bot = Vector((0.16 * math.cos(a), 0.16 * math.sin(a), TRAY_BOT + 0.18))
    steps = 9
    for k in range(steps):
        t = (k + 0.5) / steps
        # slight inward sag
        sag = math.sin(t * math.pi) * 0.08
        p = top.lerp(bot, t)
        radial = Vector((math.cos(a), math.sin(a), 0))
        p -= radial * sag
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.07,
            minor_radius=0.022,
            major_segments=14,
            minor_segments=8,
            location=p,
        )
        link_obj = bpy.context.active_object
        link_obj.name = f"chain_{i}_{k}"
        link_obj.scale = (1.35, 0.78, 1.0)
        # Hang each link in a vertical plane, alternating twist like real chain.
        link_obj.rotation_euler = (math.pi / 2, 0, a + (math.pi / 2 if k % 2 else 0))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        link_obj.data.materials.append(CHAIN)

# Convert curves, then join by material so the runtime mesh stays light and colored.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.convert(target="MESH")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
for material_name in ("band", "metal", "chain", "sleeve"):
    bpy.ops.object.select_all(action="DESELECT")
    chosen = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.data.materials and obj.data.materials[0].name == material_name]
    if not chosen:
        continue
    for obj in chosen:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = chosen[0]
    if len(chosen) > 1:
        bpy.ops.object.join()
    chosen[0].name = material_name

out = "/workspace/public/basket.glb"
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=False)
print("wrote", out)
