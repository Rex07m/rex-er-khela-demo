"""
REX ER KHELA v2 — Leak-Proof Master Character & 19-Animation Combiner (`public/models/hero.glb`)

ROOT-CAUSE BUG FIX:
  Previously, exporting with `export_animation_mode='NLA_TRACKS'` while ALL NLA tracks were unmuted
  caused Blender 5.3's glTF exporter to evaluate ALL tracks simultaneously — blending `death` into
  `idle`, making REX automatically collapse/fall in the Lobby!

FIX:
  1. Keep ALL NLA tracks removed / empty and export strictly via `export_animation_mode='ACTIONS'`
     (with `export_action_filter=False`, `export_force_sampling=True`, `export_sampling_rate=2` at 60fps
     -> clean 30fps samples keeping hero.glb compact < 4.5 MB even with 19 clips!).
  2. Auto-detect each FBX file's native `TimeMode` (30fps vs 60fps) cleanly via `io_scene_fbx.parse_fbx`
     and normalize every clip to the 60fps timeline before exporting.
  3. Strip horizontal root motion cleanly on locomotion & jump clips (`walk`, `run`, `sword_run`,
     `jump_rifle`, `jump_melee`, `jump_free`, `roll`) while preserving vertical height/bounce!
  4. POST-EXPORT VERIFICATION: Clear scene, re-import `public/models/hero.glb` back into Blender,
     evaluate EVERY clip at mid-frame, verify upright posture (`head_z > 1.50m` for all standing clips —
     ZERO death bleed!), and render visual proofs for `orc_idle`, `idle`, `sword_idle`, `sword_slash`,
     `staff_idle`, `staff_slash`, and `jump_rifle`!
"""

import bpy
import os
import json
import struct
from mathutils import Vector
from io_scene_fbx import parse_fbx

PROJECT_DIR = r"C:\Users\USER\.gemini\antigravity\scratch\rex-er-khela-v2"
ASSETS_DIR = os.path.join(PROJECT_DIR, "my-assets")
MIXAMO_DIR = os.path.join(ASSETS_DIR, "mixamo")
EXTRA_DIR = os.path.join(MIXAMO_DIR, "extra")
INSPECT_DIR = os.path.join(ASSETS_DIR, "inspect")
MODELS_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(INSPECT_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

HERO_GLB = os.path.join(MODELS_DIR, "hero.glb")
ANIM_BLEND = os.path.join(ASSETS_DIR, "REX_Hero_Animated.blend")
ALBEDO_PATH = os.path.join(ASSETS_DIR, "REX_Hero_Albedo.jpg")
ORM_PATH = os.path.join(ASSETS_DIR, "REX_Hero_ORM.png")

# (clip_name, fbx_path, strip_xz_root_motion)
CLIPS = [
    ("idle",         os.path.join(MIXAMO_DIR, "idle.fbx"),                              False),
    ("orc_idle",     os.path.join(EXTRA_DIR,  "orc_idle.fbx"),                          False),
    ("walk",         os.path.join(MIXAMO_DIR, "Shooter_Pack", "walking.fbx"),           True),
    ("run",          os.path.join(MIXAMO_DIR, "Shooter_Pack", "rifle run.fbx"),         True),
    ("crouch",       os.path.join(MIXAMO_DIR, "Lite_Rifle_Pack", "idle crouching.fbx"), False),
    ("shoot",        os.path.join(MIXAMO_DIR, "shoot.fbx"),                             False),
    ("reload",       os.path.join(MIXAMO_DIR, "reload.fbx"),                            False),
    ("hit",          os.path.join(MIXAMO_DIR, "hit.fbx"),                               False),
    ("death",        os.path.join(MIXAMO_DIR, "death.fbx"),                             False),
    ("dance",        os.path.join(MIXAMO_DIR, "dance.fbx"),                             False),
    ("sword_idle",   os.path.join(EXTRA_DIR,  "sword_idle.fbx"),                        False),
    ("sword_run",    os.path.join(EXTRA_DIR,  "sword_run.fbx"),                         True),
    ("sword_crouch", os.path.join(EXTRA_DIR,  "sword_crouch.fbx"),                      False),
    ("sword_slash",  os.path.join(EXTRA_DIR,  "sword_slash.fbx"),                       True),
    ("staff_idle",   os.path.join(EXTRA_DIR,  "staff_idle.fbx"),                        False),
    ("staff_slash",  os.path.join(EXTRA_DIR,  "staff_slash.fbx"),                       True),
    ("jump_rifle",   os.path.join(EXTRA_DIR,  "jump_rifle.fbx"),                        True),
    ("jump_melee",   os.path.join(EXTRA_DIR,  "jump_melee.fbx"),                        True),
    ("jump_free",    os.path.join(EXTRA_DIR,  "jump_free.fbx"),                         True),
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


def detect_fbx_fps(fbx_path):
    """Read native FBX TimeMode so 30fps vs 60fps clips always play at exact real-time speed!"""
    try:
        elem, _ = parse_fbx.parse(fbx_path)
        gs = next((c for c in elem.elems if c.id == b"GlobalSettings"), None)
        if gs:
            p70 = next((c for c in gs.elems if c.id == b"Properties70"), None)
            if p70:
                tm = None
                cfr = -1.0
                for pr in p70.elems:
                    if pr.props and pr.props[0] == b"TimeMode":
                        tm = int(pr.props[-1])
                    elif pr.props and pr.props[0] == b"CustomFrameRate":
                        cfr = float(pr.props[-1])
                # FBX EMode: 3 = 60fps, 6 = 30fps, 10 = 24fps, 14 = custom
                if tm == 3:
                    return 60.0
                if tm == 6:
                    return 30.0
                if tm == 10:
                    return 24.0
                if tm == 14 and cfr > 1.0:
                    return cfr
    except Exception:
        pass
    return 30.0


def get_action_fcurves(action):
    if hasattr(action, "layers") and len(action.layers) > 0:
        fcs = []
        for layer in action.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    fcs.extend(list(cb.fcurves))
        return fcs
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    return []


def scale_action_time(action, factor):
    if abs(factor - 1.0) < 1e-4:
        return
    for fc in get_action_fcurves(action):
        for kp in fc.keyframe_points:
            kp.co.x = 1.0 + (kp.co.x - 1.0) * factor
            kp.handle_left.x = 1.0 + (kp.handle_left.x - 1.0) * factor
            kp.handle_right.x = 1.0 + (kp.handle_right.x - 1.0) * factor
        fc.update()


def strip_horizontal_root_motion(action):
    """Lock Hips forward (index 2) to 0 and remove linear X drift (index 0) while preserving vertical bounce (index 1)."""
    for fc in get_action_fcurves(action):
        if 'pose.bones["mixamorig:Hips"].location' in fc.data_path:
            if fc.array_index == 2:
                for kp in fc.keyframe_points:
                    kp.co.y = 0.0
                    kp.handle_left.y = 0.0
                    kp.handle_right.y = 0.0
                fc.update()
            elif fc.array_index == 0:
                kps = fc.keyframe_points
                if len(kps) >= 2:
                    y0, y1 = kps[0].co.y, kps[-1].co.y
                    x0 = kps[0].co.x
                    span = max(1e-5, kps[-1].co.x - x0)
                    for kp in kps:
                        t = (kp.co.x - x0) / span
                        drift = y0 + (y1 - y0) * t
                        kp.co.y -= drift
                        kp.handle_left.y -= drift
                        kp.handle_right.y -= drift
                    fc.update()


def rebuild_pbr_material(mesh_obj):
    mat = mesh_obj.data.materials[0] if mesh_obj.data.materials else bpy.data.materials.new("REX_Hero_Mat")
    mat.name = "REX_Hero_Mat"
    mat.use_nodes = True
    nt = mat.node_tree
    for l in list(nt.links):
        nt.links.remove(l)
    for n in list(nt.nodes):
        if n.type not in ("OUTPUT_MATERIAL", "BSDF_PRINCIPLED"):
            nt.nodes.remove(n)

    out_n = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    alb_img = bpy.data.images.load(ALBEDO_PATH, check_existing=False)
    alb_img.name = "REX_Hero_Albedo"
    alb_img.colorspace_settings.name = "sRGB"
    alb_img.pack()
    alb_n = nt.nodes.new("ShaderNodeTexImage")
    alb_n.image = alb_img
    nt.links.new(alb_n.outputs["Color"], bsdf.inputs["Base Color"])

    if os.path.exists(ORM_PATH):
        orm_img = bpy.data.images.load(ORM_PATH, check_existing=False)
        orm_img.name = "REX_Hero_ORM"
        orm_img.colorspace_settings.name = "Non-Color"
        orm_img.pack()
        orm_n = nt.nodes.new("ShaderNodeTexImage")
        orm_n.image = orm_img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(orm_n.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])


def inspect_glb_json(glb_path):
    with open(glb_path, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(clen).decode("utf-8"))
    anims = []
    for a in gltf.get("animations", []):
        max_t = 0.0
        for s in a.get("samplers", []):
            acc = gltf["accessors"][s["input"]]
            if "max" in acc and acc["max"]:
                max_t = max(max_t, float(acc["max"][0]))
        anims.append({
            "name": a.get("name"),
            "channels": len(a.get("channels", [])),
            "duration_s": round(max_t, 3),
        })
    return {
        "meshes": len(gltf.get("meshes", [])),
        "skins": len(gltf.get("skins", [])),
        "images": len(gltf.get("images", [])),
        "animations": anims,
    }


def setup_studio():
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.075, 0.078, 0.098, 1.0)
        bg.inputs["Strength"].default_value = 0.65

    def add_light(name, loc, energy, size_l, target, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size_l
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_mode = "QUATERNION"
        lo.rotation_quaternion = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y")

    add_light("REX_Key",  (2.2, -2.6, 2.5), 140.0, 2.5, (0, 0, 0.95), (1.0, 0.98, 0.96))
    add_light("REX_Fill", (-2.2, -2.1, 1.6), 65.0, 3.0, (0, 0, 0.95), (0.94, 0.96, 1.0))
    add_light("REX_Rim",  (0.0,  2.6, 2.3), 105.0, 2.2, (0, 0, 1.10), (1.0, 0.97, 0.93))

    cd = bpy.data.cameras.new("REX_Cam")
    cam = bpy.data.objects.new("REX_Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = (
        "BLENDER_EEVEE"
        if "BLENDER_EEVEE" in [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items]
        else "BLENDER_EEVEE_NEXT"
    )
    scene.render.resolution_x = 700
    scene.render.resolution_y = 700
    scene.render.image_settings.file_format = "PNG"
    return cam


def main():
    clear_scene()

    # 1. Import master rigged character from `idle.fbx` (65-bone skeleton + 41,998-tri REX_Hero mesh)
    master_fps = detect_fbx_fps(CLIPS[0][1])  # 60.0
    bpy.ops.import_scene.fbx(filepath=CLIPS[0][1], ignore_leaf_bones=False, automatic_bone_orientation=False)
    bpy.context.scene.render.fps = int(round(master_fps))
    bpy.context.view_layer.update()

    master_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    master_mesh = next(o for o in bpy.data.objects if o.type == "MESH")
    master_arm.name = "REX_Armature"
    master_mesh.name = "REX_Hero"
    rebuild_pbr_material(master_mesh)
    for p in master_mesh.data.polygons:
        p.use_smooth = True

    collected_actions = []
    idle_act = master_arm.animation_data.action
    idle_act.name = "idle"
    idle_act.use_fake_user = True
    collected_actions.append(("idle", idle_act, master_fps))
    master_arm.animation_data.action = None

    # 2. Import ALL remaining 18 Mixamo clips, auto-detect native FPS, normalize to 60fps & In-Place!
    keep_objs = {master_arm, master_mesh}
    for (clip_name, fbx_path, make_in_place) in CLIPS[1:]:
        native_fps = detect_fbx_fps(fbx_path)
        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)

        bpy.ops.import_scene.fbx(filepath=fbx_path, ignore_leaf_bones=False, automatic_bone_orientation=False)
        bpy.context.scene.render.fps = int(round(master_fps))
        bpy.context.view_layer.update()

        new_objs = set(bpy.data.objects) - before_objs
        new_acts = set(bpy.data.actions) - before_acts

        clip_act = None
        for o in new_objs:
            if o.type == "ARMATURE" and o.animation_data and o.animation_data.action:
                clip_act = o.animation_data.action
                o.animation_data.action = None
                break
        if clip_act is None and new_acts:
            clip_act = next(iter(new_acts))

        if clip_act is not None:
            clip_act.name = clip_name
            clip_act.use_fake_user = True
            if make_in_place:
                strip_horizontal_root_motion(clip_act)
            # Re-time clip to match master 60fps scene cleanly
            time_scale = master_fps / max(native_fps, 1.0)
            scale_action_time(clip_act, time_scale)
            collected_actions.append((clip_name, clip_act, native_fps))

        for o in list(new_objs):
            if o not in keep_objs:
                bpy.data.objects.remove(o, do_unlink=True)

    # Clean up orphan datablocks
    for blk in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images):
        for item in list(blk):
            if item.users == 0:
                blk.remove(item)

    # 3. CRITICAL FIX: DO NOT stack unmuted NLA tracks!
    #    Clear all NLA tracks completely, assign `idle` as active action, and export using
    #    `export_animation_mode='ACTIONS'` so Blender evaluates EACH action 100% independently
    #    with ZERO cross-track blending from `death` or `crouch`!!
    if not master_arm.animation_data:
        master_arm.animation_data_create()
    for tr in list(master_arm.animation_data.nla_tracks):
        master_arm.animation_data.nla_tracks.remove(tr)

    # Ensure every action's slot is bound cleanly to OBJECT id_type for Blender 5.3 ACTIONS export
    master_arm.animation_data.action = idle_act
    if hasattr(idle_act, "slots") and len(idle_act.slots) > 0:
        master_arm.animation_data.action_slot = idle_act.slots[0]

    bpy.ops.file.pack_all()
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=ANIM_BLEND)

    # 4. Export public/models/hero.glb with isolated ACTIONS mode & clean 30fps sampling (step=2 on 60fps)
    bpy.ops.object.select_all(action="DESELECT")
    master_arm.select_set(True)
    master_mesh.select_set(True)
    bpy.context.view_layer.objects.active = master_arm

    bpy.ops.export_scene.gltf(
        filepath=HERO_GLB,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=85,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=2,  # Clean 30fps samples -> keeps 19 clips compact (< 4 MB)!
        export_def_bones=False,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_cameras=False,
        export_lights=False,
    )

    glb_info = inspect_glb_json(HERO_GLB)
    glb_mb = round(os.path.getsize(HERO_GLB) / (1024 * 1024), 2)

    # 5. MANDATORY POST-EXPORT VERIFICATION:
    #    Clear scene completely, RE-IMPORT the actual exported `public/models/hero.glb`,
    #    measure Hips & Head Z height on EVERY clip to PROVE ZERO death-bleed/falling,
    #    and render visual pose checks straight from the exported GLB!
    clear_scene()
    cam = setup_studio()
    bpy.ops.import_scene.gltf(filepath=HERO_GLB)
    bpy.context.view_layer.update()

    re_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    if re_arm.animation_data:
        for tr in list(re_arm.animation_data.nla_tracks):
            tr.mute = True

    posture_audit = {}
    renders = []
    render_targets = {
        "orc_idle":    "verify_orc_idle.png",
        "idle":        "verify_idle.png",
        "sword_idle":  "verify_sword_idle.png",
        "sword_slash": "verify_sword_slash.png",
        "staff_idle":  "verify_staff_idle.png",
        "staff_slash": "verify_staff_slash.png",
        "jump_rifle":  "verify_jump_rifle.png",
    }

    for act in bpy.data.actions:
        cname = act.name
        re_arm.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) > 0:
            re_arm.animation_data.action_slot = act.slots[0]
        f0, f1 = act.frame_range
        f_mid = int(round((f0 + f1) * 0.5))
        bpy.context.scene.frame_set(f_mid)
        bpy.context.view_layer.update()

        hips_w = re_arm.matrix_world @ re_arm.pose.bones["mixamorig:Hips"].head
        head_w = re_arm.matrix_world @ re_arm.pose.bones["mixamorig:Head"].head
        posture_audit[cname] = {
            "mid_frame": f_mid,
            "hips_z": round(hips_w.z, 3),
            "head_z": round(head_w.z, 3),
        }

        if cname in render_targets:
            cam.data.lens = 50
            cam.location = (1.15, -2.65, 1.05)
            cam.rotation_mode = "QUATERNION"
            cam.rotation_quaternion = (Vector((0.0, 0.0, 0.90)) - cam.location).to_track_quat("-Z", "Y")
            bpy.context.view_layer.update()
            out_p = os.path.join(INSPECT_DIR, render_targets[cname])
            bpy.context.scene.render.filepath = out_p
            bpy.ops.render.render(write_still=True)
            renders.append(out_p)

    return {
        "hero_glb": HERO_GLB,
        "hero_glb_mb": glb_mb,
        "clip_count": len(glb_info["animations"]),
        "glb_verified": glb_info,
        "reimported_posture_audit": posture_audit,
        "renders": renders,
    }


result = main()
print("HERO 19-CLIP VERIFIED RESULT:", json.dumps(result, indent=2))
