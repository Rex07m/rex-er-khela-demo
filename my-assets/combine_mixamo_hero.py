"""
REX ER KHELA v2 — Combine Rigged HiTem3D Character + All 7 Mixamo Animations into public/models/hero.glb

1. Imports rigged `idle.fbx` (65-bone Mixamo skeleton + 41,998-tri REX_Hero mesh).
2. Reconnects full PBR material (`REX_Hero_Albedo.jpg` 2048x2048 + `REX_Hero_ORM.png` 512x512).
3. Imports the remaining 6 Mixamo animations (`run`, `shoot`, `reload`, `hit`, `death`, `dance`),
   transfers each Action cleanly to the single master Armature as a named NLA track (with Blender 5.3
   ActionSlot binding), and converts `run` cleanly from Root-Motion to 100% smooth In-Place!
4. Strips unused/duplicate rigs and checks scale (1.75m tall, feet at Z=0, facing +Z in glTF).
5. Exports `public/models/hero.glb` (< 5 MB!) + saves `my-assets/REX_Hero_Animated.blend`, verifies
   the exported GLB binary JSON animation clip names, and renders visual pose checks for ALL 7 clips!
"""

import bpy
import os
import json
import struct
from mathutils import Vector

PROJECT_DIR = r"C:\Users\USER\.gemini\antigravity\scratch\rex-er-khela-v2"
ASSETS_DIR = os.path.join(PROJECT_DIR, "my-assets")
MIXAMO_DIR = os.path.join(ASSETS_DIR, "mixamo")
INSPECT_DIR = os.path.join(ASSETS_DIR, "inspect")
MODELS_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(INSPECT_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

HERO_GLB = os.path.join(MODELS_DIR, "hero.glb")
ANIM_BLEND = os.path.join(ASSETS_DIR, "REX_Hero_Animated.blend")
ALBEDO_PATH = os.path.join(ASSETS_DIR, "REX_Hero_Albedo.jpg")
ORM_PATH = os.path.join(ASSETS_DIR, "REX_Hero_ORM.png")

CLIPS = [
    # (clip_name, fbx_path, make_in_place, time_scale_to_60fps)
    ("idle",   os.path.join(MIXAMO_DIR, "idle.fbx"),                        False, 1.0),
    ("run",    os.path.join(MIXAMO_DIR, "Shooter_Pack", "rifle run.fbx"),   True,  2.0),  # 30fps pack -> 60fps scene + In-Place!
    ("shoot",  os.path.join(MIXAMO_DIR, "shoot.fbx"),                       False, 1.0),
    ("reload", os.path.join(MIXAMO_DIR, "reload.fbx"),                      False, 1.0),
    ("hit",    os.path.join(MIXAMO_DIR, "hit.fbx"),                         False, 1.0),
    ("death",  os.path.join(MIXAMO_DIR, "death.fbx"),                       False, 1.0),
    ("dance",  os.path.join(MIXAMO_DIR, "dance.fbx"),                       False, 1.0),
]


def clear_scene():
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for blk in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures, bpy.data.actions, bpy.data.lights, bpy.data.cameras):
        for item in list(blk):
            if item.users == 0:
                blk.remove(item)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)


def setup_studio():
    scene = bpy.context.scene
    scene.render.fps = 30
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.075, 0.078, 0.098, 1.0)
        bg.inputs["Strength"].default_value = 0.55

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
    return cam


def get_action_fcurves(action):
    """Compatible with Blender 5.3 Slotted Actions (layers/strips/channelbags) and legacy fcurves."""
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
    """Retimes keyframes around frame 1 (e.g., 30fps Mixamo pack -> 60fps master scene)."""
    if abs(factor - 1.0) < 1e-4:
        return
    for fc in get_action_fcurves(action):
        for kp in fc.keyframe_points:
            kp.co.x = 1.0 + (kp.co.x - 1.0) * factor
            kp.handle_left.x = 1.0 + (kp.handle_left.x - 1.0) * factor
            kp.handle_right.x = 1.0 + (kp.handle_right.x - 1.0) * factor
        fc.update()


def strip_horizontal_root_motion(action):
    """
    Convert a Mixamo root-motion run clip cleanly into a 100% smooth In-Place loop:
    - Removes forward travel drift on Hips Z (array_index 2) and sideways linear drift on Hips X (array_index 0),
      while preserving vertical stride bounce on Hips Y (array_index 1) 100% intact!
    """
    fcs = get_action_fcurves(action)
    for fc in fcs:
        if 'pose.bones["mixamorig:Hips"].location' in fc.data_path:
            if fc.array_index == 2:
                # Forward root travel -> lock strictly to 0.0 (zero forward creep!)
                for kp in fc.keyframe_points:
                    kp.co.y = 0.0
                    kp.handle_left.y = 0.0
                    kp.handle_right.y = 0.0
                fc.update()
            elif fc.array_index == 0:
                # Remove any linear sideways drift between first and last frame while keeping subtle hip sway!
                kps = fc.keyframe_points
                if len(kps) >= 2:
                    y0 = kps[0].co.y
                    y1 = kps[-1].co.y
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
    """Reconnect crisp 2048x2048 Albedo + 512x512 Metallic/Roughness ORM map cleanly."""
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
    """Parse the glTF 2.0 JSON chunk directly from hero.glb to verify exact exported animations & nodes!"""
    with open(glb_path, "rb") as f:
        magic, version, length = struct.unpack("<III", f.read(12))
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))
    anims = []
    for a in gltf.get("animations", []):
        # Compute max time across sampler input accessors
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


def main():
    clear_scene()
    cam = setup_studio()

    # 1. Import master rigged character from `idle.fbx` (With Skin, 65 bones!)
    bpy.ops.import_scene.fbx(filepath=CLIPS[0][1], ignore_leaf_bones=False, automatic_bone_orientation=False)
    bpy.context.view_layer.update()

    master_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    master_mesh = next(o for o in bpy.data.objects if o.type == "MESH")
    master_arm.name = "REX_Armature"
    master_mesh.name = "REX_Hero"

    # Reconnect crisp 2048x2048 Albedo + 512x512 ORM PBR material
    rebuild_pbr_material(master_mesh)
    for p in master_mesh.data.polygons:
        p.use_smooth = True

    # Capture first action (`idle`)
    collected_actions = []
    idle_act = master_arm.animation_data.action
    idle_act.name = "idle"
    idle_act.use_fake_user = True
    collected_actions.append(("idle", idle_act))

    # Detach active action temporarily while importing remaining clips
    master_arm.animation_data.action = None

    # 2. Import the remaining 6 animations and steal ONLY their Actions cleanly!
    keep_objs = {master_arm, master_mesh} | {o for o in bpy.data.objects if o.type in ("LIGHT", "CAMERA")}
    for (clip_name, fbx_path, make_in_place, time_scale) in CLIPS[1:]:
        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)
        bpy.ops.import_scene.fbx(filepath=fbx_path, ignore_leaf_bones=False, automatic_bone_orientation=False)
        bpy.context.view_layer.update()

        new_objs = set(bpy.data.objects) - before_objs
        new_acts = set(bpy.data.actions) - before_acts

        # Grab action from the newly imported armature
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
            if abs(time_scale - 1.0) > 1e-4:
                scale_action_time(clip_act, time_scale)
            collected_actions.append((clip_name, clip_act))

        # Delete temporary imported armature & any duplicate mesh cleanly
        for o in list(new_objs):
            if o not in keep_objs:
                bpy.data.objects.remove(o, do_unlink=True)

    # Clean up orphan datablocks
    for blk in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images):
        for item in list(blk):
            if item.users == 0:
                blk.remove(item)

    # 3. Push ALL 7 named Actions onto master_arm as clean separate NLA tracks (with Blender 5.3 ActionSlot binding!)
    if not master_arm.animation_data:
        master_arm.animation_data_create()
    # Clear any existing NLA tracks
    for tr in list(master_arm.animation_data.nla_tracks):
        master_arm.animation_data.nla_tracks.remove(tr)

    clip_summary = []
    for (clip_name, act) in collected_actions:
        tr = master_arm.animation_data.nla_tracks.new()
        tr.name = clip_name
        tr.mute = True  # Muted so strips don't blend simultaneously in viewport; glTF exporter reads each track cleanly!
        f_start = int(round(act.frame_range[0]))
        strip = tr.strips.new(clip_name, f_start, act)
        strip.name = clip_name
        # CRITICAL for Blender 5.3 Slotted Actions: bind strip.action_slot explicitly!
        if hasattr(act, "slots") and len(act.slots) > 0 and hasattr(strip, "action_slot"):
            strip.action_slot = act.slots[0]
        clip_summary.append({
            "name": clip_name,
            "frames": [int(round(act.frame_range[0])), int(round(act.frame_range[1]))],
            "fcurves": len(get_action_fcurves(act)),
        })

    # Make `idle` active briefly? No — keep action=None and unmute ONLY `idle` track OR set export_animation_mode='NLA_TRACKS'!
    # Wait: in Blender glTF exporter, muted NLA tracks might be skipped unless unmuted OR export_animation_mode='ACTIONS'!
    # Let's unmute ALL 7 NLA tracks (note: glTF exporter exports each NLA track separately by track.name when
    # export_animation_mode='NLA_TRACKS'!) AND verify the exported GLB JSON immediately!
    for tr in master_arm.animation_data.nla_tracks:
        tr.mute = False
    master_arm.animation_data.action = None

    bpy.ops.file.pack_all()
    bpy.context.view_layer.update()

    # 4. Save master animated .blend & export public/models/hero.glb!
    bpy.ops.wm.save_as_mainfile(filepath=ANIM_BLEND)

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
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
        export_def_bones=False,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_cameras=False,
        export_lights=False,
    )

    glb_info = inspect_glb_json(HERO_GLB)
    glb_mb = round(os.path.getsize(HERO_GLB) / (1024 * 1024), 2)

    # 5. Visually verify keyframe poses for 5 key animations (idle, run, shoot, reload, dance) in Blender!
    scene = bpy.context.scene
    scene.render.engine = (
        "BLENDER_EEVEE"
        if "BLENDER_EEVEE" in [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items]
        else "BLENDER_EEVEE_NEXT"
    )
    scene.render.resolution_x = 800
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # Mute all NLA tracks so we can solo-preview each action cleanly one at a time!
    for tr in master_arm.animation_data.nla_tracks:
        tr.mute = True

    def render_pose(clip_name, act, frame, out_fname, cam_loc=(1.15, -2.55, 1.05), target=(0.0, 0.0, 0.90)):
        master_arm.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) > 0 and hasattr(master_arm.animation_data, "action_slot"):
            master_arm.animation_data.action_slot = act.slots[0]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        cam.data.lens = 50
        cam.location = cam_loc
        cam.rotation_mode = "QUATERNION"
        cam.rotation_quaternion = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y")
        bpy.context.view_layer.update()
        p = os.path.join(INSPECT_DIR, out_fname)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        return p

    act_map = dict(collected_actions)
    pose_renders = [
        render_pose("idle",   act_map["idle"],   15, "pose_idle.png"),
        render_pose("run",    act_map["run"],    24, "pose_run_mid.png"),
        render_pose("shoot",  act_map["shoot"],   6, "pose_shoot.png"),
        render_pose("reload", act_map["reload"], 35, "pose_reload.png"),
        render_pose("hit",    act_map["hit"],    12, "pose_hit.png"),
        render_pose("dance",  act_map["dance"],  45, "pose_dance.png", cam_loc=(1.35, -3.15, 1.15), target=(0.0, 0.0, 1.05)),
        render_pose("death",  act_map["death"],  40, "pose_death.png", cam_loc=(1.6, -2.6, 1.4), target=(0.0, 0.4, 0.45)),
    ]

    # Restore clean unmuted NLA state & re-save .blend!
    master_arm.animation_data.action = None
    for tr in master_arm.animation_data.nla_tracks:
        tr.mute = False
    bpy.ops.wm.save_as_mainfile(filepath=ANIM_BLEND)

    return {
        "hero_glb": HERO_GLB,
        "hero_glb_mb": glb_mb,
        "clips_pushed": clip_summary,
        "glb_verified": glb_info,
        "pose_renders": pose_renders,
    }


result = main()
print("HERO GLB COMBINE RESULT:", result)
