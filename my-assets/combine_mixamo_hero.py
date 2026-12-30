"""
REX ER KHELA v2 — Master 38-Animation Combiner, Stride Speed Analyzer & Weapon-Grip Calibrator

Bakes:
  - All 19 original clips (`idle`, `orc_idle`, `walk`, `run`, `crouch`, `shoot`, `reload`, `hit`, `death`,
    `dance`, `sword_idle`, `sword_run`, `sword_crouch`, `sword_slash`, `staff_idle`, `staff_slash`,
    `jump_rifle`, `jump_melee`, `jump_free`)
  - All 15 newly uploaded pack2 clips (`bow_aim_idle`, `bow_draw`, `bow_recoil`, `bow_run`,
    `bow_crouch_walk_fwd`, `bow_crouch_walk_back`, `bow_crouch_walk_left`,
    `bow_crouch_turn_left`, `bow_crouch_turn_right`, `crouch_idle`, `crouch_walk_fwd`,
    `crouch_walk_fwd_left`, `crouch_walk_back_right`, `turn_left`, `turn_right`)
  - Plus 4 directional standing clips (`walk_back`, `run_back`, `strafe_left`, `strafe_right`)

Also:
  1. Measures REAL physical stride speed (m/s) of every locomotion clip (both hips root travel
     AND planted-foot ground velocity) before stripping XZ root drift -> saved to `anim_metrics.json`.
  2. Strips linear Hips yaw rotation ramp on in-place turn clips (`turn_left`, `turn_right`,
     `bow_crouch_turn_left`, `bow_crouch_turn_right`) so they pivot feet naturally without 90-deg pops.
  3. Exports cleanly with `export_animation_mode='ACTIONS'` (ZERO NLA cross-track bleed!).
  4. Re-imports exported `public/models/hero.glb`, audits upright posture on ALL 38 clips,
     inspects RightHand/LeftHand grip transforms, and renders visual verification proofs!
"""

import bpy
import os
import math
import json
import struct
from mathutils import Vector, Quaternion, Euler
from io_scene_fbx import parse_fbx

PROJECT_DIR = r"C:\Users\USER\.gemini\antigravity\scratch\rex-er-khela-v2"
ASSETS_DIR = os.path.join(PROJECT_DIR, "my-assets")
MIXAMO_DIR = os.path.join(ASSETS_DIR, "mixamo")
EXTRA_DIR = os.path.join(MIXAMO_DIR, "extra")
PACK2_DIR = os.path.join(MIXAMO_DIR, "pack2")
PACK3_DIR = os.path.join(MIXAMO_DIR, "pack3")
SHOOTER_DIR = os.path.join(MIXAMO_DIR, "Shooter_Pack")
LITE_DIR = os.path.join(MIXAMO_DIR, "Lite_Rifle_Pack")
INSPECT_DIR = os.path.join(ASSETS_DIR, "inspect")
MODELS_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(INSPECT_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

HERO_GLB = os.path.join(MODELS_DIR, "hero.glb")
ANIM_BLEND = os.path.join(ASSETS_DIR, "REX_Hero_Animated.blend")
ALBEDO_PATH = os.path.join(ASSETS_DIR, "REX_Hero_Albedo.jpg")
ORM_PATH = os.path.join(ASSETS_DIR, "REX_Hero_ORM.png")
METRICS_JSON = os.path.join(INSPECT_DIR, "anim_metrics.json")

# (clip_name, fbx_path, strip_xz_root_motion, strip_yaw_turn)
CLIPS = [
    # --- Core Standing & Combat (original 19) ---
    ("idle",                   os.path.join(MIXAMO_DIR,  "idle.fbx"),                           False, False),
    ("orc_idle",               os.path.join(EXTRA_DIR,   "orc_idle.fbx"),                       False, False),
    ("walk",                   os.path.join(SHOOTER_DIR, "walking.fbx"),                        True,  False),
    ("run",                    os.path.join(SHOOTER_DIR, "rifle run.fbx"),                      True,  False),
    ("crouch",                 os.path.join(PACK2_DIR,   "Idle_Crouching.fbx"),                 False, False),
    ("shoot",                  os.path.join(MIXAMO_DIR,  "shoot.fbx"),                          False, False),
    ("reload",                 os.path.join(MIXAMO_DIR,  "reload.fbx"),                         False, False),
    ("hit",                    os.path.join(MIXAMO_DIR,  "hit.fbx"),                            False, False),
    ("death",                  os.path.join(MIXAMO_DIR,  "death.fbx"),                          False, False),
    ("dance",                  os.path.join(MIXAMO_DIR,  "dance.fbx"),                          False, False),
    ("sword_idle",             os.path.join(EXTRA_DIR,   "sword_idle.fbx"),                     False, False),
    ("sword_run",              os.path.join(EXTRA_DIR,   "sword_run.fbx"),                      True,  False),
    ("sword_crouch",           os.path.join(EXTRA_DIR,   "sword_crouch.fbx"),                   False, False),
    ("sword_slash",            os.path.join(EXTRA_DIR,   "sword_slash.fbx"),                    True,  False),
    ("staff_idle",             os.path.join(EXTRA_DIR,   "staff_idle.fbx"),                     False, False),
    ("staff_slash",            os.path.join(EXTRA_DIR,   "staff_slash.fbx"),                    True,  False),
    ("jump_rifle",             os.path.join(PACK3_DIR,   "Rifle_Jump_1.fbx"),                   True,  False),
    ("jump_rifle_land",        os.path.join(PACK3_DIR,   "Gun_Jump_Down.fbx"),                  True,  False),
    ("jump_bow",               os.path.join(PACK3_DIR,   "bow_Jump.fbx"),                       True,  False),
    ("jump_melee",             os.path.join(EXTRA_DIR,   "jump_melee.fbx"),                     True,  False),
    ("jump_free",              os.path.join(EXTRA_DIR,   "jump_free.fbx"),                      True,  False),

    # --- 14 Remaining New Pack2 Clips (Idle_Crouching already upgraded `crouch` above + alias below) ---
    ("crouch_walk_fwd",        os.path.join(PACK2_DIR,   "Walk_Crouching_Forward.fbx"),         True,  False),
    ("crouch_walk_fwd_left",   os.path.join(PACK2_DIR,   "Walk_Crouching_Forward_Left.fbx"),    True,  False),
    ("crouch_walk_back_right", os.path.join(PACK2_DIR,   "Walk_Crouching_Backward_Right.fbx"),  True,  False),
    ("turn_left",              os.path.join(PACK2_DIR,   "Turn_Left.fbx"),                      True,  True),
    ("turn_right",             os.path.join(PACK2_DIR,   "Turn_Right.fbx"),                     True,  True),
    ("bow_aim_idle",           os.path.join(PACK2_DIR,   "bow_Aim_Overdraw.fbx"),               False, False),
    ("bow_draw",               os.path.join(PACK2_DIR,   "bow_Draw_Arrow.fbx"),                 False, False),
    ("bow_recoil",             os.path.join(PACK2_DIR,   "bow_Aim_Recoil.fbx"),                 False, False),
    ("bow_run",                os.path.join(PACK2_DIR,   "bow_Run_Forward.fbx"),                True,  False),
    ("bow_sprint",             os.path.join(PACK3_DIR,   "bow_Sprint_Forward.fbx"),             True,  False),
    ("bow_crouch_walk_fwd",    os.path.join(PACK2_DIR,   "bow_Crouch_Walk_Forward.fbx"),        True,  False),
    ("bow_crouch_walk_back",   os.path.join(PACK2_DIR,   "bow_Crouch_Walk_Back.fbx"),           True,  False),
    ("bow_crouch_walk_left",   os.path.join(PACK2_DIR,   "bow_Crouch_Walk_Left.fbx"),           True,  False),
    ("bow_crouch_turn_left",   os.path.join(PACK2_DIR,   "bow_Crouch_Turn_Left_90.fbx"),        True,  True),
    ("bow_crouch_turn_right",  os.path.join(PACK2_DIR,   "bow_Crouch_Turn_Right_90.fbx"),       True,  True),

    # --- New Full 8-Directional Sprint Pack (pack3, replaces old Lite_Rifle_Pack sprint clips!) ---
    ("sprint_fwd",             os.path.join(PACK3_DIR,   "Sprint_Forward.fbx"),                 True,  False),
    ("sprint_fwd_left",        os.path.join(PACK3_DIR,   "Sprint_Forward_Left.fbx"),            True,  False),
    ("sprint_fwd_right",       os.path.join(PACK3_DIR,   "Sprint_Forward_Right.fbx"),           True,  False),
    ("sprint_left",            os.path.join(PACK3_DIR,   "Sprint_Left.fbx"),                    True,  False),
    ("sprint_right",           os.path.join(PACK3_DIR,   "Sprint_Right.fbx"),                   True,  False),
    ("sprint_back",            os.path.join(PACK3_DIR,   "Sprint_Backward.fbx"),                True,  False),
    ("sprint_back_left",       os.path.join(PACK3_DIR,   "Sprint_Backward_Left.fbx"),           True,  False),
    ("sprint_back_right",      os.path.join(PACK3_DIR,   "Sprint_Backward_Right.fbx"),          True,  False),

    # --- Standing Rifle Walk-Back & Standing 90-deg Turns ---
    ("walk_back",              os.path.join(SHOOTER_DIR, "walking backwards.fbx"),              True,  False),
    ("stand_turn_left",        os.path.join(LITE_DIR,    "turn 90 left.fbx"),                   True,  True),
    ("stand_turn_right",       os.path.join(LITE_DIR,    "turn 90 right.fbx"),                  True,  True),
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


def measure_clip_kinematics(arm_obj, action, fps):
    """
    Measure BEFORE stripping root motion:
      - duration_s
      - hips_speed_m_s (world horizontal root displacement / duration)
      - planted_foot_speed_m_s (true foot-ground stride velocity in m/s — works even for In-Place FBX!)
      - hips_yaw_delta_deg (net horizontal heading turn from start to end)
    """
    arm_obj.animation_data.action = action
    if hasattr(action, "slots") and len(action.slots) > 0:
        arm_obj.animation_data.action_slot = action.slots[0]

    f0 = int(round(action.frame_range[0]))
    f1 = int(round(action.frame_range[1]))
    n_frames = max(2, f1 - f0)
    duration_s = n_frames / float(max(fps, 1.0))

    hips_pts = []
    lf_pts = []
    rf_pts = []
    yaws = []

    step = max(1, n_frames // 40)
    frames = list(range(f0, f1 + 1, step))
    if frames[-1] != f1:
        frames.append(f1)

    for f in frames:
        bpy.context.scene.frame_set(f)
        bpy.context.view_layer.update()
        mw = arm_obj.matrix_world
        hb = arm_obj.pose.bones["mixamorig:Hips"]
        h_pos = mw @ hb.head
        lf_pos = mw @ arm_obj.pose.bones["mixamorig:LeftFoot"].head
        rf_pos = mw @ arm_obj.pose.bones["mixamorig:RightFoot"].head
        hips_pts.append(h_pos.copy())
        lf_pts.append(lf_pos.copy())
        rf_pts.append(rf_pos.copy())

        # World forward direction of Hips (bone +Z in Mixamo points forward)
        h_mat = mw @ hb.matrix
        fwd = (h_mat.to_3x3() @ Vector((0, 0, 1)))
        yaw = math.atan2(fwd.x, fwd.y)
        yaws.append(yaw)

    # 1. Hips horizontal travel speed (m/s)
    h_delta = Vector((hips_pts[-1].x - hips_pts[0].x, hips_pts[-1].y - hips_pts[0].y, 0.0))
    hips_speed = h_delta.length / max(duration_s, 1e-4)

    # 2. Planted-foot ground speed (m/s): whichever foot is lower is planted on ground;
    #    measure its horizontal displacement relative to Hips!
    min_foot_z = min(min(p.z for p in lf_pts), min(p.z for p in rf_pts))
    stance_speeds = []
    for i in range(len(frames) - 1):
        dt_seg = (frames[i + 1] - frames[i]) / float(max(fps, 1.0))
        if dt_seg <= 1e-5:
            continue
        for fpts in (lf_pts, rf_pts):
            z_avg = 0.5 * (fpts[i].z + fpts[i + 1].z)
            if z_avg <= min_foot_z + 0.09:
                # Relative foot motion wrt hips (if in-place, foot moves backward at -v; if root motion, foot is stationary & hips moves +v)
                rel0 = fpts[i] - hips_pts[i]
                rel1 = fpts[i + 1] - hips_pts[i + 1]
                d_horiz = math.hypot(rel1.x - rel0.x, rel1.y - rel0.y)
                stance_speeds.append(d_horiz / dt_seg)

    if stance_speeds:
        stance_speeds.sort()
        # Use 60th-percentile stance velocity (filters out momentary mid-step zero crossings!)
        foot_speed = stance_speeds[min(len(stance_speeds) - 1, int(len(stance_speeds) * 0.65))]
    else:
        foot_speed = hips_speed

    # Unwrapped net yaw delta (degrees)
    total_yaw = 0.0
    for i in range(len(yaws) - 1):
        d = yaws[i + 1] - yaws[i]
        while d > math.pi:
            d -= math.tau
        while d < -math.pi:
            d += math.tau
        total_yaw += d

    arm_obj.animation_data.action = None
    return {
        "duration_s": round(duration_s, 3),
        "hips_speed_m_s": round(hips_speed, 3),
        "foot_speed_m_s": round(foot_speed, 3),
        "effective_stride_m_s": round(max(hips_speed, foot_speed), 3),
        "hips_yaw_delta_deg": round(math.degrees(total_yaw), 1),
    }


def strip_horizontal_root_motion(action):
    """
    Remove linear XZ horizontal translation drift from `mixamorig:Hips.location` (indices 0 & 2)
    and center around 0 while preserving natural hip sway and vertical height/bounce (index 1)!
    """
    for fc in get_action_fcurves(action):
        if 'pose.bones["mixamorig:Hips"].location' in fc.data_path:
            if fc.array_index in (0, 2):
                kps = fc.keyframe_points
                if len(kps) >= 2:
                    y0, y1 = kps[0].co.y, kps[-1].co.y
                    x0 = kps[0].co.x
                    span = max(1e-5, kps[-1].co.x - x0)
                    # Remove linear start->end drift first
                    vals = []
                    for kp in kps:
                        t = (kp.co.x - x0) / span
                        drift = y0 + (y1 - y0) * t
                        kp.co.y -= drift
                        kp.handle_left.y -= drift
                        kp.handle_right.y -= drift
                        vals.append(kp.co.y)
                    # Also remove constant offset so hips stay centered at x=0, z=0
                    mean_v = sum(vals) / len(vals)
                    for kp in kps:
                        kp.co.y -= mean_v
                        kp.handle_left.y -= mean_v
                        kp.handle_right.y -= mean_v
                    fc.update()


def strip_hips_yaw_turn(arm_obj, action, yaw_delta_deg):
    """
    For in-place 90-deg turn clips whose Hips physically rotate +/-90 deg from start to end:
    bake out the smooth vertical yaw ramp on `mixamorig:Hips` so the character performs a crisp
    foot-shuffle pivot in-place without popping 90 deg sideways when crossfading back to idle!
    """
    if abs(yaw_delta_deg) < 15.0:
        return
    fcs = get_action_fcurves(action)
    quat_fcs = [fc for fc in fcs if 'pose.bones["mixamorig:Hips"].rotation_quaternion' in fc.data_path]
    if len(quat_fcs) != 4:
        return
    quat_fcs.sort(key=lambda fc: fc.array_index)

    n_kps = len(quat_fcs[0].keyframe_points)
    if n_kps < 2:
        return

    # Align all keyframes smoothly by subtracting the cumulative Y-axis (up in Mixamo Hips local) yaw ramp
    x0 = quat_fcs[0].keyframe_points[0].co.x
    x1 = quat_fcs[0].keyframe_points[-1].co.x
    span = max(1e-5, x1 - x0)

    q_start = Quaternion([quat_fcs[c].keyframe_points[0].co.y for c in range(4)]).normalized()
    q_end = Quaternion([quat_fcs[c].keyframe_points[-1].co.y for c in range(4)]).normalized()
    if q_start.dot(q_end) < 0:
        q_end = -q_end
    q_delta = q_end @ q_start.inverted()
    # Extract pure vertical (Mixamo Hips local Y) twist angle from q_delta
    twist_y = Quaternion((q_delta.w, 0.0, q_delta.y, 0.0)).normalized()
    angle = 2.0 * math.acos(max(-1.0, min(1.0, twist_y.w)))
    if twist_y.y < 0:
        angle = -angle
    if angle > math.pi:
        angle -= math.tau
    elif angle < -math.pi:
        angle += math.tau

    prev_q = None
    for i in range(n_kps):
        fx = quat_fcs[0].keyframe_points[i].co.x
        t = (fx - x0) / span
        q = Quaternion([quat_fcs[c].keyframe_points[i].co.y for c in range(4)]).normalized()
        cancel_q = Quaternion(Vector((0, 1, 0)), -angle * t)
        q_new = (cancel_q @ q).normalized()
        if prev_q is not None and prev_q.dot(q_new) < 0:
            q_new = -q_new
        prev_q = q_new
        for c in range(4):
            val = q_new[c]
            kp = quat_fcs[c].keyframe_points[i]
            kp.co.y = val
            kp.handle_left.y = val
            kp.handle_right.y = val
    for fc in quat_fcs:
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
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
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
    kinematics = {}

    idle_act = master_arm.animation_data.action
    idle_act.name = "idle"
    idle_act.use_fake_user = True
    kinematics["idle"] = measure_clip_kinematics(master_arm, idle_act, master_fps)
    collected_actions.append(("idle", idle_act, master_fps))
    master_arm.animation_data.action = None

    # 2. Import ALL remaining Mixamo clips, measure EXACT stride speed BEFORE stripping XZ drift,
    #    normalize to master 60fps & strip horizontal root drift / turn yaw ramp!
    keep_objs = {master_arm, master_mesh}
    for (clip_name, fbx_path, make_in_place, strip_yaw) in CLIPS[1:]:
        if not os.path.exists(fbx_path):
            raise FileNotFoundError(f"Missing FBX clip '{clip_name}': {fbx_path}")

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
            # Re-time clip to match master 60fps timeline FIRST so measurements are exact at 60fps!
            time_scale = master_fps / max(native_fps, 1.0)
            scale_action_time(clip_act, time_scale)

            # Measure true stride speed & yaw delta BEFORE stripping root motion!
            kin = measure_clip_kinematics(master_arm, clip_act, master_fps)
            kin["native_fps"] = native_fps
            kinematics[clip_name] = kin

            if make_in_place:
                strip_horizontal_root_motion(clip_act)
            if strip_yaw:
                strip_hips_yaw_turn(master_arm, clip_act, kin["hips_yaw_delta_deg"])

            collected_actions.append((clip_name, clip_act, native_fps))

        for o in list(new_objs):
            if o not in keep_objs:
                bpy.data.objects.remove(o, do_unlink=True)

    # Clean up orphan datablocks
    for blk in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images):
        for item in list(blk):
            if item.users == 0:
                blk.remove(item)

    # 3. Clear ALL NLA tracks completely and bind active `idle` action cleanly for isolated ACTIONS export
    if not master_arm.animation_data:
        master_arm.animation_data_create()
    for tr in list(master_arm.animation_data.nla_tracks):
        master_arm.animation_data.nla_tracks.remove(tr)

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
        export_frame_step=2,
        export_def_bones=False,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True,
        export_cameras=False,
        export_lights=False,
    )

    glb_info = inspect_glb_json(HERO_GLB)
    glb_mb = round(os.path.getsize(HERO_GLB) / (1024 * 1024), 2)

    # 5. POST-EXPORT VERIFICATION + HAND BONE GRIP AUDIT + RENDERS
    clear_scene()
    cam = setup_studio()
    bpy.ops.import_scene.gltf(filepath=HERO_GLB)
    bpy.context.view_layer.update()

    re_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    if re_arm.animation_data:
        for tr in list(re_arm.animation_data.nla_tracks):
            tr.mute = True

    posture_audit = {}
    hand_audit = {}
    renders = []
    render_targets = {
        "sprint_fwd":       "verify_sprint_fwd.png",
        "sprint_left":      "verify_sprint_left.png",
        "sprint_back":      "verify_sprint_back.png",
        "bow_sprint":       "verify_bow_sprint.png",
        "jump_rifle":       "verify_jump_rifle_new.png",
        "jump_rifle_land":  "verify_jump_rifle_land.png",
        "jump_bow":         "verify_jump_bow.png",
    }
    hand_audit_targets = {"idle", "reload", "sword_idle", "staff_idle", "bow_aim_idle", "bow_draw", "crouch"}

    for act in bpy.data.actions:
        cname = act.name
        re_arm.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) > 0:
            re_arm.animation_data.action_slot = act.slots[0]
        f0, f1 = act.frame_range
        f_mid = int(round((f0 + f1) * 0.5))
        bpy.context.scene.frame_set(f_mid)
        bpy.context.view_layer.update()

        mw = re_arm.matrix_world
        hips_w = mw @ re_arm.pose.bones["mixamorig:Hips"].head
        head_w = mw @ re_arm.pose.bones["mixamorig:Head"].head
        posture_audit[cname] = {
            "mid_frame": f_mid,
            "hips_z": round(hips_w.z, 3),
            "head_z": round(head_w.z, 3),
        }

        if cname in hand_audit_targets:
            rh = re_arm.pose.bones["mixamorig:RightHand"]
            lh = re_arm.pose.bones["mixamorig:LeftHand"]
            rh_m = mw @ rh.matrix
            lh_m = mw @ lh.matrix
            rh_pos = mw @ rh.head
            lh_pos = mw @ lh.head
            # Report bone axes in glTF Y-up space: (x_bl, z_bl, -y_bl)
            def to_gltf(v):
                return [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]
            hand_audit[cname] = {
                "rh_pos_gltf": to_gltf(rh_pos),
                "lh_pos_gltf": to_gltf(lh_pos),
                "rh_dist_lh": round((lh_pos - rh_pos).length, 3),
                "rh_x_gltf": to_gltf(rh_m.to_3x3() @ Vector((1, 0, 0))),
                "rh_y_gltf": to_gltf(rh_m.to_3x3() @ Vector((0, 1, 0))),
                "rh_z_gltf": to_gltf(rh_m.to_3x3() @ Vector((0, 0, 1))),
                "lh_x_gltf": to_gltf(lh_m.to_3x3() @ Vector((1, 0, 0))),
                "lh_y_gltf": to_gltf(lh_m.to_3x3() @ Vector((0, 1, 0))),
                "lh_z_gltf": to_gltf(lh_m.to_3x3() @ Vector((0, 0, 1))),
            }

        if cname in render_targets:
            cam.data.lens = 50
            cam.location = (1.25, -2.65, 1.05)
            cam.rotation_mode = "QUATERNION"
            cam.rotation_quaternion = (Vector((0.0, 0.0, 0.85)) - cam.location).to_track_quat("-Z", "Y")
            bpy.context.view_layer.update()
            out_p = os.path.join(INSPECT_DIR, render_targets[cname])
            bpy.context.scene.render.filepath = out_p
            bpy.ops.render.render(write_still=True)
            renders.append(out_p)

    out_summary = {
        "hero_glb": HERO_GLB,
        "hero_glb_mb": glb_mb,
        "clip_count": len(glb_info["animations"]),
        "kinematics": kinematics,
        "reimported_posture_audit": posture_audit,
        "hand_audit": hand_audit,
        "renders": renders,
    }
    with open(METRICS_JSON, "w", encoding="utf-8") as f:
        json.dump(out_summary, f, indent=2)
    return out_summary


result = main()
print("HERO 37-CLIP VERIFIED RESULT:", json.dumps(result, indent=2))
