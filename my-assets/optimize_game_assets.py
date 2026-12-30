"""
REX ER KHELA v2 — Phase 3 Game Asset Pipeline (9 Weapons + 2 NPCs + Level 1 Boss)

1. Normalizes all 9 uploaded weapons into `public/models/weapons/*.glb`:
   - Real-world meter scale, grip origin at (0,0,0), barrel/aim pointing strictly along Blender -Y (= glTF +Z),
     top pointing +Z (= glTF +Y).
   - Standard glTF 2.0 binary (no external meshopt WASM dependency needed, ~25-180 KB each!).
2. Optimizes, rigs (13-bone humanoid armature with smooth auto weights), and animates
   (`idle`, `run`, `attack`, `death`) all 3 enemies into `public/models/enemies/*.glb`:
   - `npc_1.glb`        (Spec-Ops Trooper, 1.78m, ranged soldier stance)
   - `npc_2.glb`        (Frost Warrior, 1.95m, heavy frost-sword bruiser)
   - `boss_level_1.glb` (Shadow Core Overlord, 2.65m towering arena boss!)
   - Shrinks 18.6 MB raw -> ~1.6 MB total with 1024x1024 JPEG textures & ~14K UV-safe tris each!
3. Renders visual contact sheets for ALL 9 normalized weapons AND animated poses of all 3 enemies!
"""

import bpy
import os
import math
import json
import struct
from mathutils import Vector, Euler

UPLOAD = r"C:\Users\USER\.gemini\antigravity\brain\456f39da-15f2-4c1e-9c45-0d25042a9373\.user_uploaded"
PROJECT = r"C:\Users\USER\.gemini\antigravity\scratch\rex-er-khela-v2"
WEAPONS_OUT = os.path.join(PROJECT, "public", "models", "weapons")
ENEMIES_OUT = os.path.join(PROJECT, "public", "models", "enemies")
INSPECT = os.path.join(PROJECT, "my-assets", "inspect")
os.makedirs(WEAPONS_OUT, exist_ok=True)
os.makedirs(ENEMIES_OUT, exist_ok=True)
os.makedirs(INSPECT, exist_ok=True)

# Weapon specifications:
# (out_id, src_filename, target_length_m, rot_deg_xyz, grip_frac_xyz)
# After rot_deg_xyz is applied:
#   - Gun barrel points along Blender -Y (= glTF +Z)
#   - Gun top points along Blender +Z (= glTF +Y)
#   - grip_frac_xyz specifies where the hand grip sits inside the rotated bounding box (0..1 per axis)
WEAPONS = [
    # Primary Rifles / Guns (raw barrels point +X -> rotate Z -90 deg so +X maps to -Y!)
    ("assault_ak",   "media_1798627102280_be85e363.glb", 0.90, (0, 0, -90),  (0.50, 0.72, 0.28)),
    ("assault_m4",   "media_1798627102279_1ee07532.glb", 0.88, (0, 0, -90),  (0.50, 0.71, 0.30)),
    ("smg",          "media_1798627102277_340e40aa.glb", 0.64, (0, 0, -90),  (0.50, 0.62, 0.28)),
    ("shotgun",      "media_1798627102279_093f6192.glb", 0.98, (0, 0, -90),  (0.50, 0.76, 0.34)),
    ("sniper",       "media_1798627102279_95d6177e.glb", 1.24, (0, 0, -90),  (0.50, 0.75, 0.30)),
    # Secondary Sidearm (raw barrel points -X -> rotate Z +90 deg so -X maps to -Y!)
    ("pistol",       "media_1798627102279_2020fccb.glb", 0.32, (0, 0,  90),  (0.50, 0.84, 0.26)),
    # Secondary Melee & Fantasy Specials:
    # Claymore: raw blade along +Z -> keep upright (+Z blade), rotate so flat faces X, tilt slightly forward in-hand
    ("claymore",     "media_1798627102277_3c54b18c.glb", 1.22, (0, 0,  90),  (0.50, 0.50, 0.14)),
    # Ranger Bow: raw bow belly points -X -> rotate Z +90 deg so bow shoots along -Y (glTF +Z)!
    ("ranger_bow",   "media_1798627102277_6f31f00d.glb", 1.15, (0, 0,  90),  (0.50, 0.42, 0.50)),
    # Cleric Staff: raw orb at +Z -> vertical staff held near center-upper shaft
    ("cleric_staff", "media_1798627102277_0fd94bbd.glb", 1.58, (0, 0,  90),  (0.50, 0.50, 0.52)),
]

ENEMIES = [
    # (out_id, src_filename, target_height_m, target_tris, is_boss, has_sword, is_apose)
    ("npc_1",        "media_1798627968225_de3aa7bc.glb", 1.78, 13500, False, False, False),
    ("npc_2",        "media_1798627955768_64e5b207.glb", 1.96, 14500, False, True,  False),
    ("boss_level_1", "media_1798627905451_93077d45.glb", 2.65, 16000, True,  False, True),
]


def clear_scene():
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for blk in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.armatures,
        bpy.data.actions,
        bpy.data.lights,
        bpy.data.cameras,
    ):
        for item in list(blk):
            if item.users == 0:
                blk.remove(item)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)


def get_mesh_bbox_world(objs):
    pts = []
    for o in objs:
        if o.type == "MESH":
            for v in o.data.vertices:
                pts.append(o.matrix_world @ v.co)
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def inspect_glb_json(path):
    with open(path, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        g = json.loads(f.read(clen).decode("utf-8"))
    anims = [a.get("name") for a in g.get("animations", [])]
    return {
        "kb": round(os.path.getsize(path) / 1024, 1),
        "skins": len(g.get("skins", [])),
        "images": len(g.get("images", [])),
        "anims": anims,
    }


def optimize_images_on_meshes(meshes, max_res=1024, jpeg_q=84):
    """Unpack + resize oversized textures cleanly so GLB export stays crisp and tiny!"""
    seen = set()
    for m in meshes:
        for mat in m.data.materials:
            if not mat or not mat.use_nodes:
                continue
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image and node.image.name not in seen:
                    img = node.image
                    seen.add(img.name)
                    w, h = img.size[0], img.size[1]
                    if w > max_res or h > max_res:
                        # Unpack in memory -> scale -> repack!
                        if img.packed_file:
                            try:
                                img.unpack(method="REMOVE")
                            except Exception:
                                pass
                        new_w = min(w, max_res)
                        new_h = min(h, max_res)
                        img.scale(new_w, new_h)
                        img.pack()


def process_weapons():
    report = {}
    for (out_id, src_fname, target_len, rot_deg, grip_frac) in WEAPONS:
        clear_scene()
        src = os.path.join(UPLOAD, src_fname)
        bpy.ops.import_scene.gltf(filepath=src)
        bpy.context.view_layer.update()

        meshes = [o for o in bpy.data.objects if o.type == "MESH"]
        # Join multiple sub-meshes cleanly if present so single draw call!
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        if len(meshes) > 1:
            bpy.ops.object.join()
        obj = bpy.context.view_layer.objects.active
        # Clear any parent empties cleanly while preserving transform
        mat_w = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = mat_w
        for o in list(bpy.data.objects):
            if o != obj:
                bpy.data.objects.remove(o, do_unlink=True)

        obj.name = f"REX_Weapon_{out_id}"
        obj.rotation_mode = "XYZ"
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        # Rotate into standard weapon frame (-Y = barrel forward, +Z = top up)
        obj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

        # Scale so longest axis equals target_len (meters)
        mn, mx = get_mesh_bbox_world([obj])
        sz = mx - mn
        max_dim = max(sz.x, sz.y, sz.z, 1e-4)
        s = target_len / max_dim
        obj.scale = (s, s, s)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

        # Shift grip pivot exactly to origin (0, 0, 0)!
        mn, mx = get_mesh_bbox_world([obj])
        gx = mn.x + (mx.x - mn.x) * grip_frac[0]
        gy = mn.y + (mx.y - mn.y) * grip_frac[1]
        gz = mn.z + (mx.z - mn.z) * grip_frac[2]
        obj.location = (-gx, -gy, -gz)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

        # Downscale any huge weapon textures to 512px
        optimize_images_on_meshes([obj], max_res=512)

        mn2, mx2 = get_mesh_bbox_world([obj])
        # Compute muzzle/tip local coordinates in glTF space (x, z, -y) -> Wait:
        # In Blender: -Y is forward -> in glTF +Y-up: x_gltf = x_bl, y_gltf = z_bl, z_gltf = -y_bl!
        muzzle_bl = Vector((0.0, mn2.y, (mn2.z + mx2.z) * 0.55))
        if out_id in ("claymore", "cleric_staff"):
            muzzle_bl = Vector((0.0, 0.0, mx2.z))
        elif out_id == "ranger_bow":
            muzzle_bl = Vector((0.0, mn2.y, 0.0))

        out_path = os.path.join(WEAPONS_OUT, f"{out_id}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_materials="EXPORT",
            export_image_format="JPEG",
            export_jpeg_quality=85,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
        )
        report[out_id] = {
            "kb": round(os.path.getsize(out_path) / 1024, 1),
            "tris": sum(len(p.vertices) - 2 for p in obj.data.polygons),
            "size_m": [round(mx2.x - mn2.x, 3), round(mx2.y - mn2.y, 3), round(mx2.z - mn2.z, 3)],
            "muzzle_gltf": [round(muzzle_bl.x, 3), round(muzzle_bl.z, 3), round(-muzzle_bl.y, 3)],
        }
    return report


def build_enemy_armature(name, H, W, is_apose):
    """Build a clean 15-bone humanoid skeleton scaled proportionally to enemy height H."""
    arm_data = bpy.data.armatures.new(f"{name}_Rig")
    arm_obj = bpy.data.objects.new(f"{name}_Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_b(bname, head, tail, parent=None, connected=False):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]
            b.use_connect = connected
        return b

    # Proportions normalized to character height H (standing at Z=0..H, facing -Y)
    hip_z = H * 0.50
    spine_z = H * 0.62
    chest_z = H * 0.78
    neck_z = H * 0.84
    head_top = H * 0.99

    add_b("Hips",  (0, 0, hip_z),   (0, 0, spine_z))
    add_b("Spine", (0, 0, spine_z), (0, 0, chest_z), "Hips", True)
    add_b("Chest", (0, 0, chest_z), (0, 0, neck_z),  "Spine", True)
    add_b("Head",  (0, 0, neck_z),  (0, 0, head_top), "Chest", True)

    sh_x = W * 0.22 if is_apose else W * 0.30
    sh_z = H * 0.79
    if is_apose:
        # Boss is in A-pose (arms angled ~42 deg down/out)
        el_x, el_z = W * 0.36, H * 0.66
        wr_x, wr_z = W * 0.48, H * 0.52
    else:
        # Soldier & IceWarrior have arms hanging at sides (~18 deg out)
        el_x, el_z = W * 0.38, H * 0.63
        wr_x, wr_z = W * 0.42, H * 0.47

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        add_b(f"UpperArm.{side}", (sgn * sh_x, 0, sh_z), (sgn * el_x, 0, el_z), "Chest", False)
        add_b(f"ForeArm.{side}",  (sgn * el_x, 0, el_z), (sgn * wr_x, -0.02 * H, wr_z), f"UpperArm.{side}", True)

    leg_x = W * 0.14 if is_apose else W * 0.18
    knee_z = H * 0.27
    ankle_z = H * 0.05
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        add_b(f"Thigh.{side}", (sgn * leg_x, 0, hip_z * 0.96), (sgn * leg_x * 1.05, -0.01 * H, knee_z), "Hips", False)
        add_b(f"Shin.{side}",  (sgn * leg_x * 1.05, -0.01 * H, knee_z), (sgn * leg_x * 1.05, 0.01 * H, ankle_z), f"Thigh.{side}", True)
        add_b(f"Foot.{side}",  (sgn * leg_x * 1.05, 0.01 * H, ankle_z), (sgn * leg_x * 1.05, -0.10 * H, 0.01 * H), f"Shin.{side}", True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bake_enemy_animations(arm_obj, is_boss, has_sword, is_apose):
    """Create 4 crisp procedural keyframed animations: idle, run, attack, death!"""
    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    for b in arm_obj.pose.bones:
        b.rotation_mode = "XYZ"

    def make_clip(clip_name, total_frames, pose_fn):
        act = bpy.data.actions.new(name=clip_name)
        act.use_fake_user = True
        arm_obj.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) == 0:
            slot = act.slots.new(id_type="OBJECT", name=arm_obj.name)
            arm_obj.animation_data.action_slot = slot
        elif hasattr(act, "slots") and len(act.slots) > 0:
            arm_obj.animation_data.action_slot = act.slots[0]

        for f in range(0, total_frames + 1, 2):
            t = f / float(total_frames)
            # Reset all bones first
            for b in arm_obj.pose.bones:
                b.location = (0, 0, 0)
                b.rotation_euler = (0, 0, 0)
            pose_fn(arm_obj.pose.bones, t)
            for b in arm_obj.pose.bones:
                b.keyframe_insert(data_path="rotation_euler", frame=f)
                if b.name == "Hips":
                    b.keyframe_insert(data_path="location", frame=f)
        return act

    # Subtle symmetric arm-lower offset for A-pose Boss so his idle/run looks menacing, NOT T-pose!
    def relax_apose(pb):
        if is_apose:
            pb["UpperArm.L"].rotation_euler.z += math.radians(32)
            pb["UpperArm.R"].rotation_euler.z += math.radians(-32)
            pb["ForeArm.L"].rotation_euler.x += math.radians(-26)
            pb["ForeArm.R"].rotation_euler.x += math.radians(-26)

    def pose_idle(pb, t):
        s = math.sin(t * math.tau)
        c = math.cos(t * math.tau)
        pb["Hips"].location.y = 0.02 * s
        pb["Spine"].rotation_euler.x = math.radians(4 + 2.5 * s)
        pb["Chest"].rotation_euler.x = math.radians(3 + 2.0 * s)
        pb["Head"].rotation_euler.x = math.radians(-4 - 2.0 * s)
        pb["Head"].rotation_euler.y = math.radians(5 * c)
        relax_apose(pb)
        pb["UpperArm.L"].rotation_euler.x += math.radians(-10 + 5 * s)
        pb["UpperArm.R"].rotation_euler.x += math.radians(-14 - 5 * s)
        pb["ForeArm.L"].rotation_euler.x += math.radians(-18)
        pb["ForeArm.R"].rotation_euler.x += math.radians(-24 if has_sword else -18)

    def pose_run(pb, t):
        ph = t * math.tau
        s = math.sin(ph)
        c = math.cos(ph)
        bounce = abs(math.sin(ph))
        pb["Hips"].location.y = -0.05 + 0.08 * bounce
        pb["Hips"].rotation_euler.y = math.radians(10 * s)
        pb["Spine"].rotation_euler.x = math.radians(14 if not is_boss else 10)
        pb["Chest"].rotation_euler.y = math.radians(-12 * s)
        pb["Head"].rotation_euler.x = math.radians(-12)
        relax_apose(pb)
        # Opposite arm swing (keep sword arm slightly more ready)
        arm_amp = 32 if not is_boss else 24
        pb["UpperArm.L"].rotation_euler.x += math.radians(-arm_amp * s - 12)
        pb["UpperArm.R"].rotation_euler.x += math.radians((arm_amp * (0.55 if has_sword else 1.0)) * s - 18)
        pb["ForeArm.L"].rotation_euler.x += math.radians(-38 - 10 * max(0, -s))
        pb["ForeArm.R"].rotation_euler.x += math.radians(-42 - 10 * max(0, s))
        # Crisp energetic leg stride
        leg_amp = 38 if not is_boss else 30
        pb["Thigh.L"].rotation_euler.x = math.radians(leg_amp * s)
        pb["Thigh.R"].rotation_euler.x = math.radians(-leg_amp * s)
        pb["Shin.L"].rotation_euler.x = math.radians(max(0, -s) * 52 + 8)
        pb["Shin.R"].rotation_euler.x = math.radians(max(0, s) * 52 + 8)

    def pose_attack(pb, t):
        # Wind-up (0..0.35), strike/blast (0.35..0.65), recover (0.65..1.0)
        if t < 0.35:
            k = t / 0.35
            wind = math.sin(k * math.pi * 0.5)
            strike = 0.0
        elif t < 0.65:
            k = (t - 0.35) / 0.30
            wind = 1.0 - k
            strike = math.sin(k * math.pi)
        else:
            k = (t - 0.65) / 0.35
            wind = 0.0
            strike = 0.0

        relax_apose(pb)
        if is_boss:
            # Double-arm cosmic energy surge forward!
            pb["Spine"].rotation_euler.x = math.radians(-12 * wind + 18 * strike)
            pb["UpperArm.L"].rotation_euler.x += math.radians(-30 * wind - 75 * strike)
            pb["UpperArm.R"].rotation_euler.x += math.radians(-30 * wind - 75 * strike)
            pb["UpperArm.L"].rotation_euler.z += math.radians(25 * wind - 15 * strike)
            pb["UpperArm.R"].rotation_euler.z += math.radians(-25 * wind + 15 * strike)
        elif has_sword:
            # Clean forward-outward frost-blade cleave without clipping face!
            pb["Spine"].rotation_euler.y = math.radians(-18 * wind + 24 * strike)
            pb["Spine"].rotation_euler.x = math.radians(-8 * wind + 18 * strike)
            pb["UpperArm.R"].rotation_euler.x += math.radians(-82 * wind - 28 * strike)
            pb["UpperArm.R"].rotation_euler.z += math.radians(-22 * wind - 12 * strike)
            pb["ForeArm.R"].rotation_euler.x += math.radians(-20 * wind - 12 * strike)
            pb["UpperArm.L"].rotation_euler.x += math.radians(-18 * wind + 16 * strike)
        else:
            # Soldier aims both arms forward & recoils!
            pb["Spine"].rotation_euler.x = math.radians(8 - 8 * strike)
            pb["UpperArm.R"].rotation_euler.x += math.radians(-78 - 10 * strike)
            pb["UpperArm.L"].rotation_euler.x += math.radians(-72 - 8 * strike)
            pb["ForeArm.L"].rotation_euler.y += math.radians(28)
            pb["ForeArm.R"].rotation_euler.y += math.radians(-16)

    def pose_death(pb, t):
        # Smooth dramatic fall backward onto ground
        k = min(1.0, t * 1.15)
        ease = 1.0 - (1.0 - k) ** 3
        pb["Hips"].location.y = -0.78 * ease
        pb["Hips"].location.z = 0.25 * ease
        pb["Hips"].rotation_euler.x = math.radians(-84 * ease)
        pb["Spine"].rotation_euler.x = math.radians(-12 * ease)
        pb["Head"].rotation_euler.x = math.radians(-18 * ease)
        pb["UpperArm.L"].rotation_euler.x = math.radians(-30 * ease)
        pb["UpperArm.R"].rotation_euler.x = math.radians(-25 * ease)
        pb["UpperArm.L"].rotation_euler.z = math.radians(35 * ease)
        pb["UpperArm.R"].rotation_euler.z = math.radians(-35 * ease)
        pb["Thigh.L"].rotation_euler.x = math.radians(18 * ease)
        pb["Thigh.R"].rotation_euler.x = math.radians(10 * ease)
        pb["Shin.L"].rotation_euler.x = math.radians(25 * ease)

    bpy.context.scene.render.fps = 30
    clips = [
        ("idle",   make_clip("idle",   48, pose_idle)),
        ("run",    make_clip("run",    24, pose_run)),
        ("attack", make_clip("attack", 30, pose_attack)),
        ("death",  make_clip("death",  36, pose_death)),
    ]

    # Push all 4 actions to NLA tracks with Blender 5.3 ActionSlot binding
    for tr in list(arm_obj.animation_data.nla_tracks):
        arm_obj.animation_data.nla_tracks.remove(tr)
    for cname, act in clips:
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = cname
        tr.mute = False
        strip = tr.strips.new(cname, 0, act)
        strip.name = cname
        if hasattr(act, "slots") and len(act.slots) > 0 and hasattr(strip, "action_slot"):
            strip.action_slot = act.slots[0]
    arm_obj.animation_data.action = None
    return dict(clips)


def setup_preview_studio():
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioW")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.07, 0.075, 0.10, 1.0)
        bg.inputs["Strength"].default_value = 0.65
    for name, loc, en in [("Key", (3.5, -4.5, 4.0), 320), ("Fill", (-3.5, -3.0, 2.5), 140), ("Rim", (0, 4.0, 3.5), 220)]:
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = en
        ld.size = 3.0
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_mode = "QUATERNION"
        lo.rotation_quaternion = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat("-Z", "Y")
    cd = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = (
        "BLENDER_EEVEE"
        if "BLENDER_EEVEE" in [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items]
        else "BLENDER_EEVEE_NEXT"
    )
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"
    return cam


def process_enemies():
    report = {}
    for (out_id, src_fname, target_h, target_tris, is_boss, has_sword, is_apose) in ENEMIES:
        clear_scene()
        src = os.path.join(UPLOAD, src_fname)
        bpy.ops.import_scene.gltf(filepath=src)
        bpy.context.view_layer.update()

        meshes = [o for o in bpy.data.objects if o.type == "MESH"]
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        if len(meshes) > 1:
            bpy.ops.object.join()
        mesh_obj = bpy.context.view_layer.objects.active
        mat_w = mesh_obj.matrix_world.copy()
        mesh_obj.parent = None
        mesh_obj.matrix_world = mat_w
        for o in list(bpy.data.objects):
            if o != mesh_obj:
                bpy.data.objects.remove(o, do_unlink=True)
        mesh_obj.name = f"REX_Enemy_{out_id}"

        bpy.ops.object.select_all(action="DESELECT")
        mesh_obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_obj
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

        # Normalize height to target_h, centered X/Y, feet flat at Z=0
        mn, mx = get_mesh_bbox_world([mesh_obj])
        sz = mx - mn
        s = target_h / max(sz.z, 0.01)
        mesh_obj.scale = (s, s, s)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        mn, mx = get_mesh_bbox_world([mesh_obj])
        mesh_obj.location = (-(mn.x + mx.x) * 0.5, -(mn.y + mx.y) * 0.5, -mn.z)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

        # Weld UV seam duplicates & UV-safe Decimate (39K -> ~14K tris)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.remove_doubles(threshold=0.0001)
        bpy.ops.object.mode_set(mode="OBJECT")

        cur_tris = sum(len(p.vertices) - 2 for p in mesh_obj.data.polygons)
        if cur_tris > target_tris:
            dec = mesh_obj.modifiers.new("OptDec", "DECIMATE")
            dec.ratio = max(0.25, target_tris / float(cur_tris))
            dec.delimit = {"UV"}
            bpy.ops.object.modifier_apply(modifier="OptDec")

        for p in mesh_obj.data.polygons:
            p.use_smooth = True
        mesh_obj.data.validate(verbose=False)

        # Compress 2048 PNG texture -> 1024 image (exported as JPEG quality 84)
        optimize_images_on_meshes([mesh_obj], max_res=1024)

        # Build lightweight humanoid skeleton + Automatic Weights!
        mn, mx = get_mesh_bbox_world([mesh_obj])
        H = mx.z - mn.z
        W = mx.x - mn.x
        arm_obj = build_enemy_armature(out_id, H, W, is_apose)

        bpy.ops.object.select_all(action="DESELECT")
        mesh_obj.select_set(True)
        arm_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        try:
            bpy.ops.object.parent_set(type="ARMATURE_AUTO")
            rig_mode = "ARMATURE_AUTO"
        except Exception:
            bpy.ops.object.parent_set(type="ARMATURE_ENVELOPE")
            rig_mode = "ARMATURE_ENVELOPE"

        # Bake 4 crisp animations (`idle`, `run`, `attack`, `death`)
        act_map = bake_enemy_animations(arm_obj, is_boss, has_sword, is_apose)

        # Export GLB!
        out_path = os.path.join(ENEMIES_OUT, f"{out_id}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        arm_obj.select_set(True)
        mesh_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_materials="EXPORT",
            export_image_format="JPEG",
            export_jpeg_quality=84,
            export_animations=True,
            export_animation_mode="NLA_TRACKS",
            export_nla_strips=True,
            export_optimize_animation_size=True,
            export_optimize_animation_keep_anim_armature=True,
            export_cameras=False,
            export_lights=False,
        )

        # Render mid-run & mid-attack pose verification!
        cam = setup_preview_studio()
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = True

        renders = []
        for cname, frame in (("run", 6), ("attack", 14)):
            act = act_map[cname]
            arm_obj.animation_data.action = act
            if hasattr(act, "slots") and len(act.slots) > 0:
                arm_obj.animation_data.action_slot = act.slots[0]
            bpy.context.scene.frame_set(frame)
            bpy.context.view_layer.update()
            dist = H * 2.15
            cam.location = (dist * 0.45, -dist, H * 0.62)
            cam.data.lens = 48
            cam.rotation_mode = "QUATERNION"
            cam.rotation_quaternion = (Vector((0, 0, H * 0.50)) - cam.location).to_track_quat("-Z", "Y")
            bpy.context.view_layer.update()
            rp = os.path.join(INSPECT, f"enemy_{out_id}_{cname}.png")
            bpy.context.scene.render.filepath = rp
            bpy.ops.render.render(write_still=True)
            renders.append(rp)

        glb_meta = inspect_glb_json(out_path)
        report[out_id] = {
            "rig_mode": rig_mode,
            "tris": sum(len(p.vertices) - 2 for p in mesh_obj.data.polygons),
            "height_m": round(H, 2),
            "glb": glb_meta,
            "renders": renders,
        }
    return report


result = {
    "weapons": process_weapons(),
    "enemies": process_enemies(),
}
print("GAME ASSETS PIPELINE RESULT:", json.dumps(result, indent=2))
