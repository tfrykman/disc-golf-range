import bpy
import math
from mathutils import Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, color, rough=0.55):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    return m

SKIN = mat("skin", (0.93, 0.74, 0.60))
SHIRT = mat("shirt", (0.96, 0.96, 0.94))
COLLAR = mat("collar", (0.82, 0.86, 0.90))
SHORTS = mat("shorts", (0.45, 0.48, 0.52))
SHOE = mat("shoe", (0.95, 0.95, 0.93))
CAP = mat("cap", (0.10, 0.22, 0.48))
BAG = mat("bag", (0.12, 0.16, 0.24))
STRAP = mat("strap", (0.08, 0.09, 0.12))
HAIR = mat("hair", (0.18, 0.12, 0.08))

def smooth(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj

def sphere(name, loc, scale, material, segments=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=16, radius=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(material)
    return smooth(obj)

def capsule(name, loc, radius, depth, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    bpy.ops.object.modifier_add(type="SUBSURF")
    obj.modifiers["Subdivision"].levels = 1
    return smooth(obj)

# Body built from smooth overlapping forms, then joined per material group later.
parts = []
parts.append(sphere("pelvis", (0, 0, 2.55), (0.42, 0.28, 0.28), SHORTS))
parts.append(sphere("chest", (0, 0.02, 3.35), (0.48, 0.30, 0.55), SHIRT))
parts.append(sphere("belly", (0, 0.02, 2.95), (0.40, 0.26, 0.28), SHIRT))
parts.append(sphere("neck", (0, 0.02, 3.85), (0.14, 0.13, 0.16), SKIN))
parts.append(sphere("head", (0, 0.04, 4.28), (0.38, 0.36, 0.40), SKIN, 28))
parts.append(sphere("cap", (0, 0.02, 4.48), (0.42, 0.40, 0.28), CAP, 28))
parts.append(sphere("brim", (0, 0.28, 4.32), (0.40, 0.28, 0.06), CAP))
parts.append(sphere("hair", (0, -0.18, 4.22), (0.30, 0.16, 0.18), HAIR))
parts.append(sphere("collar", (0, 0.08, 3.78), (0.28, 0.18, 0.08), COLLAR))

# arms
parts.append(capsule("lup", (-0.58, 0.02, 3.35), 0.13, 0.62, SHIRT, (0, 0.15, 0)))
parts.append(capsule("lfore", (-0.78, 0.08, 2.78), 0.11, 0.58, SKIN, (0.2, 0.1, 0)))
parts.append(sphere("lhand", (-0.86, 0.16, 2.42), (0.12, 0.10, 0.14), SKIN))
parts.append(capsule("rup", (0.58, 0.02, 3.35), 0.13, 0.62, SHIRT, (0, -0.15, 0)))
parts.append(capsule("rfore", (0.78, 0.10, 2.78), 0.11, 0.58, SKIN, (0.25, -0.1, 0)))
parts.append(sphere("rhand", (0.84, 0.22, 2.42), (0.12, 0.10, 0.14), SKIN))

# legs and shoes
parts.append(capsule("lthigh", (-0.20, 0.0, 2.05), 0.16, 0.72, SHORTS))
parts.append(capsule("lshin", (-0.20, 0.02, 1.28), 0.13, 0.70, SKIN))
parts.append(sphere("lshoe", (-0.20, 0.12, 0.82), (0.16, 0.28, 0.12), SHOE))
parts.append(capsule("rthigh", (0.20, 0.0, 2.05), 0.16, 0.72, SHORTS))
parts.append(capsule("rshin", (0.20, 0.02, 1.28), 0.13, 0.70, SKIN))
parts.append(sphere("rshoe", (0.20, 0.12, 0.82), (0.16, 0.28, 0.12), SHOE))

# crossbody bag
parts.append(sphere("bag", (-0.42, -0.22, 2.85), (0.16, 0.10, 0.28), BAG))
parts.append(capsule("strap", (-0.08, -0.05, 3.35), 0.035, 1.15, STRAP, (0.4, 0.5, 0.6)))

# Armature
bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
arm_obj = bpy.context.active_object
arm_obj.name = "GolferRig"
arm = arm_obj.data
arm.name = "GolferRig"
bpy.ops.armature.select_all(action="SELECT")
bpy.ops.armature.delete()

def bone(name, head, tail, parent=None):
    b = arm.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = arm.edit_bones[parent]
    return b

bone("hips", (0, 0, 2.45), (0, 0, 2.85))
bone("spine", (0, 0, 2.85), (0, 0, 3.55), "hips")
bone("chest", (0, 0, 3.55), (0, 0, 3.95), "spine")
bone("neck", (0, 0, 3.95), (0, 0, 4.15), "chest")
bone("head", (0, 0, 4.15), (0, 0.05, 4.55), "neck")
bone("upper_arm.L", (-0.42, 0, 3.62), (-0.72, 0.02, 3.15), "chest")
bone("forearm.L", (-0.72, 0.02, 3.15), (-0.88, 0.12, 2.55), "upper_arm.L")
bone("hand.L", (-0.88, 0.12, 2.55), (-0.92, 0.18, 2.32), "forearm.L")
bone("upper_arm.R", (0.42, 0, 3.62), (0.72, 0.02, 3.15), "chest")
bone("forearm.R", (0.72, 0.02, 3.15), (0.88, 0.12, 2.55), "upper_arm.R")
bone("hand.R", (0.88, 0.12, 2.55), (0.92, 0.18, 2.32), "forearm.R")
bone("thigh.L", (-0.20, 0, 2.45), (-0.20, 0, 1.70), "hips")
bone("shin.L", (-0.20, 0, 1.70), (-0.20, 0.04, 0.95), "thigh.L")
bone("foot.L", (-0.20, 0.04, 0.95), (-0.20, 0.28, 0.82), "shin.L")
bone("thigh.R", (0.20, 0, 2.45), (0.20, 0, 1.70), "hips")
bone("shin.R", (0.20, 0, 1.70), (0.20, 0.04, 0.95), "thigh.R")
bone("foot.R", (0.20, 0.04, 0.95), (0.20, 0.28, 0.82), "shin.R")
bpy.ops.object.mode_set(mode="OBJECT")

# Parent each mesh to the nearest bone with automatic weights where possible.
mesh_to_bone = {
    "pelvis": "hips",
    "chest": "chest",
    "belly": "spine",
    "neck": "neck",
    "head": "head",
    "cap": "head",
    "brim": "head",
    "hair": "head",
    "collar": "chest",
    "lup": "upper_arm.L",
    "lfore": "forearm.L",
    "lhand": "hand.L",
    "rup": "upper_arm.R",
    "rfore": "forearm.R",
    "rhand": "hand.R",
    "lthigh": "thigh.L",
    "lshin": "shin.L",
    "lshoe": "foot.L",
    "rthigh": "thigh.R",
    "rshin": "shin.R",
    "rshoe": "foot.R",
    "bag": "chest",
    "strap": "chest",
}

for obj in list(bpy.context.scene.objects):
    if obj.type != "MESH":
        continue
    bone_name = mesh_to_bone.get(obj.name)
    if not bone_name:
        continue
    obj.parent = arm_obj
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = arm_obj
    group = obj.vertex_groups.new(name=bone_name)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")

# Simple throw animation clips, scrubbed later in the game.
arm_obj.animation_data_create()

def key_pose(frame, poses):
    bpy.context.scene.frame_set(frame)
    for name, rot in poses.items():
        pb = arm_obj.pose.bones[name]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = rot
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)

idle = {
    "hips": (0.05, 0.0, 0.0),
    "spine": (0.08, 0.15, 0.0),
    "chest": (0.04, 0.1, 0.0),
    "upper_arm.R": (0.4, 0.0, -0.5),
    "forearm.R": (-0.9, 0.0, 0.0),
    "upper_arm.L": (0.3, 0.0, 0.4),
    "forearm.L": (-0.6, 0.0, 0.0),
}
reach = {
    "hips": (0.1, -0.9, 0.0),
    "spine": (0.15, -0.7, 0.1),
    "chest": (0.1, -0.5, 0.15),
    "upper_arm.R": (-1.3, -0.4, -1.1),
    "forearm.R": (-0.15, 0.0, 0.0),
    "upper_arm.L": (0.2, 0.4, 0.6),
    "thigh.L": (0.7, -0.6, 0.0),
    "shin.L": (0.4, 0.0, 0.0),
    "thigh.R": (-0.45, 0.0, 0.0),
    "shin.R": (0.35, 0.0, 0.0),
}
pocket = {
    "hips": (0.05, 0.2, 0.0),
    "spine": (0.05, 0.25, 0.0),
    "chest": (0.0, 0.35, 0.0),
    "upper_arm.R": (0.2, 0.6, -0.2),
    "forearm.R": (-1.2, 0.0, 0.0),
    "thigh.R": (-0.1, 0.0, 0.0),
    "thigh.L": (0.2, 0.1, 0.0),
}
release = {
    "hips": (0.0, 0.7, 0.0),
    "spine": (0.0, 0.55, 0.0),
    "chest": (0.0, 0.45, 0.0),
    "upper_arm.R": (0.1, 0.9, 0.3),
    "forearm.R": (-0.05, 0.0, 0.0),
    "hand.R": (-0.3, 0.0, 0.0),
}
follow = {
    "hips": (0.05, 1.2, 0.0),
    "spine": (0.08, 0.8, 0.0),
    "chest": (0.05, 0.6, 0.0),
    "upper_arm.R": (0.8, 1.1, 0.9),
    "forearm.R": (-0.7, 0.0, 0.0),
    "thigh.L": (0.9, 0.2, 0.0),
    "shin.L": (0.2, 0.0, 0.0),
    "thigh.R": (-0.05, 0.0, 0.0),
}

action = bpy.data.actions.new("Throw")
arm_obj.animation_data.action = action
key_pose(1, idle)
key_pose(20, reach)
key_pose(32, pocket)
key_pose(40, release)
key_pose(52, follow)

# Disc held in the right hand, exported as its own object so the game can recolor it.
bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.36, depth=0.04, location=(0.95, 0.28, 2.38))
disc = bpy.context.active_object
disc.name = "heldDisc"
disc.data.materials.append(mat("disc", (0.95, 0.93, 0.86)))
disc.parent = arm_obj
disc_mod = disc.modifiers.new("Armature", "ARMATURE")
disc_mod.object = arm_obj
disc_group = disc.vertex_groups.new(name="hand.R")
disc_group.add(list(range(len(disc.data.vertices))), 1.0, "REPLACE")

out = "/workspace/public/golfer.glb"
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_animations=True,
    export_skins=True,
    export_apply=False,
)
print("wrote", out)
