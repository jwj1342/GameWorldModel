# panel_clip.py — 在 Isaac Sim（PhysX）里把一组家具的抽屉和门拉开再推回去，逐帧截图。
#
#   isaac_python scripts/isaac/panel_clip.py 布景.json 输出目录
#
# 布景由 scripts/probes/fix_propagation_clip.mjs 生成：柜体、每块面板关着时的位置和尺寸、每个版本里它的关节。
# 每块能动的面板是一个刚体，用一个关节挂在世界上，关节的限位就是它的行程（或者能开的角度）；
# 用关节的速度驱动往开的方向拉，拉到限位自己停下，再反过来推回去。面板之间、面板和柜体之间不算碰撞。
# 每个版本写一组 输出目录/<版本名>/f_000.png。
import json
import os
import sys

from isaacsim import SimulationApp

spec_file, out_dir = sys.argv[1:3]
spec = json.load(open(spec_file))
PATH_TRACED = os.environ.get("RENDER", "rt") == "pt"
app = SimulationApp({"headless": True, "width": spec["width"], "height": spec["height"], "renderer": "PathTracing" if PATH_TRACED else "RaytracedLighting"})

import carb
import omni.timeline
import omni.usd
from omni.kit.viewport.utility import capture_viewport_to_file, get_active_viewport
from pxr import Gf, UsdGeom, UsdLux, UsdPhysics

settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)          # 物理结果写回 USD，画面跟着 USD 走
settings.set("/physics/fabricEnabled", False)
if PATH_TRACED:                                     # 路径追踪：静止时逐帧累积采样，再降噪
    settings.set("/rtx/rendermode", "PathTracing")
    settings.set("/rtx/pathtracing/spp", 64)
    settings.set("/rtx/pathtracing/totalSpp", 512)
    settings.set("/rtx/pathtracing/optixDenoiser/enabled", True)
else:                                               # 实时光追。容器里降噪器起不来，所以把靠随机采样的几项都关掉：
    settings.set("/rtx/rendermode", "RaytracedLighting")              # 只留平行光的直接照明和硬阴影，再加一点不带噪声的环境光
    settings.set("/rtx/directLighting/sampledLighting/enabled", False)
    settings.set("/rtx/indirectDiffuse/enabled", False)
    settings.set("/rtx/reflections/enabled", False)
    settings.set("/rtx/ambientOcclusion/enabled", False)
    settings.set("/rtx/sceneDb/ambientLightIntensity", 0.6)

PHYSICS_PER_FRAME, SETTLE_RENDER, FLUSH = 4, 8, 5   # 每帧走 4 个物理步（1/15 秒）；截图前停住时间轴等画面收敛，截完再等它写完
SLIDE_SPEED, SWING_SPEED = 0.3, 90.0                # 米每秒、度每秒
HANDLE, RIM = (0.18, 0.18, 0.18), (0.90, 0.49, 0.13)
BODY, FLOOR, WALL = (0.50, 0.42, 0.32), (0.58, 0.56, 0.53), (0.80, 0.82, 0.84)
IDENTITY = Gf.Quatf(1, 0, 0, 0)


def orient(right, inward):
    """局部坐标 x 往右、y 往柜子里、z 往上，对应到房间坐标的朝向。"""
    q = Gf.Matrix3d(*right, *inward, 0, 0, 1).ExtractRotation().GetQuat()
    return Gf.Quatf(q.GetReal(), Gf.Vec3f(*q.GetImaginary()))


def frame(stage, path, center, rot):
    x = UsdGeom.Xform.Define(stage, path)
    x.AddTranslateOp().Set(Gf.Vec3d(*center))
    x.AddOrientOp().Set(rot)
    return x


def cube(stage, path, size, offset, colour):
    c = UsdGeom.Cube.Define(stage, path)
    c.CreateSizeAttr(1.0)
    c.AddTranslateOp().Set(Gf.Vec3d(*offset))
    c.AddScaleOp().Set(Gf.Vec3f(*size))
    c.CreateDisplayColorAttr([Gf.Vec3f(*colour)])


def look_from(stage, path, schema, eye, target):
    """相机和灯都沿自己的 -z 看出去；放在 eye、对准 target，房间的 z 朝上。"""
    prim = schema.Define(stage, path)
    prim.AddTransformOp().Set(Gf.Matrix4d().SetLookAt(Gf.Vec3d(*eye), Gf.Vec3d(*target), Gf.Vec3d(0, 0, 1)).GetInverse())
    return prim


def joint_for(stage, path, body_path, panel, rot):
    """照着这块面板的关节建一个限位关节，返回（驱动，开的方向上的速度）。"""
    j, (w, h), c, right = panel["joint"], panel["size"], panel["center"], panel["right"]
    if j["kind"] == "sliding":
        axis, sign = {"out": ("Y", -1), "left": ("X", -1), "right": ("X", 1), "up": ("Z", 1), "down": ("Z", -1)}[j["direction"]]
        joint, pivot, reach, kind, speed = UsdPhysics.PrismaticJoint.Define(stage, path), (0.0, 0.0, 0.0), j["travel"], "linear", SLIDE_SPEED
    else:
        axis, sign, pivot = {"left": ("Z", -1, (-w / 2, 0.0, 0.0)), "right": ("Z", 1, (w / 2, 0.0, 0.0)),
                             "bottom": ("X", 1, (0.0, 0.0, -h / 2)), "top": ("X", -1, (0.0, 0.0, h / 2))}[j["edge"]]
        joint, reach, kind, speed = UsdPhysics.RevoluteJoint.Define(stage, path), j["maxAngle"], "angular", SWING_SPEED
    joint.CreateAxisAttr(axis)
    joint.CreateLowerLimitAttr(min(0.0, sign * reach))
    joint.CreateUpperLimitAttr(max(0.0, sign * reach))
    joint.CreateBody1Rel().SetTargets([body_path])
    joint.CreateLocalPos0Attr(Gf.Vec3f(c[0] + right[0] * pivot[0], c[1] + right[1] * pivot[0], c[2] + pivot[2]))
    joint.CreateLocalRot0Attr(rot)
    joint.CreateLocalPos1Attr(Gf.Vec3f(*pivot))
    joint.CreateLocalRot1Attr(IDENTITY)
    drive = UsdPhysics.DriveAPI.Apply(joint.GetPrim(), kind)
    drive.CreateTypeAttr("force")
    drive.CreateStiffnessAttr(0.0)
    drive.CreateDampingAttr(2000.0 if kind == "linear" else 50.0)
    drive.CreateTargetVelocityAttr(0.0)
    return drive, sign * speed


def build(variant):
    omni.usd.get_context().new_stage()
    app.update()
    stage = omni.usd.get_context().get_stage()
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.z)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdPhysics.Scene.Define(stage, "/World/physics").CreateGravityMagnitudeAttr(0.0)     # 面板只受关节驱动，不需要重力

    eye, target = spec["camera"]["eye"], spec["camera"]["target"]
    if PATH_TRACED:
        UsdLux.DomeLight.Define(stage, "/World/dome").CreateIntensityAttr(250)
    sun = look_from(stage, "/World/sun", UsdLux.DistantLight, [eye[0], eye[1], eye[2] + 2.5], target)
    sun.CreateIntensityAttr(900)
    sun.CreateAngleAttr(0.0)                                                             # 角度为 0：硬阴影，不用采样
    side = [2 * target[0] - eye[0] + 2 * (eye[1] - target[1]), 2 * target[1] - eye[1] - 2 * (eye[0] - target[0]), eye[2] + 0.5]
    fill = look_from(stage, "/World/fill", UsdLux.DistantLight, side, target)            # 从另一侧补一点光，侧面不至于全黑
    fill.CreateIntensityAttr(350)
    fill.CreateAngleAttr(0.0)
    look_from(stage, "/World/cam", UsdGeom.Camera, eye, target).CreateFocalLengthAttr(26.0)

    cube(stage, "/World/floor", (12, 12, 0.02), (target[0], target[1], spec["floor"] - 0.01), FLOOR)
    wall = spec["wall"]
    frame(stage, "/World/wall", wall["center"], orient(wall["right"], wall["inward"]))
    cube(stage, "/World/wall/slab", wall["size"], (0, wall["size"][1] / 2, 0), WALL)
    for k, body in enumerate(spec["bodies"]):
        frame(stage, f"/World/body{k}", body["center"], orient(body["right"], body["inward"]))
        cube(stage, f"/World/body{k}/box", body["size"], (0, 0, 0), BODY)

    drives = []
    for k, panel in enumerate(variant["panels"]):
        path, rot, (w, h) = f"/World/panel{k}", orient(panel["right"], panel["inward"]), panel["size"]
        root = frame(stage, path, panel["center"], rot)
        cube(stage, f"{path}/face", (w - 0.008, 0.02, h - 0.008), (0, -0.01, 0), panel["colour"])
        if panel["joint"] and panel["joint"]["kind"] == "sliding":                       # 抽屉面后面带一个盒子，拉出来才像抽屉
            cube(stage, f"{path}/tray", (w - 0.05, panel["depth"], h - 0.03), (0, panel["depth"] / 2, 0), BODY)
        if panel["handle"]:
            cube(stage, f"{path}/handle", (min(0.14, 0.3 * w), 0.025, 0.02), (panel["handle"][0], -0.032, panel["handle"][1]), HANDLE)
        if panel["operated"]:                                                            # 被告知的那一块：四周一圈橙色
            cube(stage, f"{path}/rim", (w + 0.012, 0.012, h + 0.012), (0, -0.004, 0), RIM)
        if panel["joint"]:
            UsdPhysics.RigidBodyAPI.Apply(root.GetPrim())
            mass = UsdPhysics.MassAPI.Apply(root.GetPrim())
            mass.CreateMassAttr(2.0)
            mass.CreateDiagonalInertiaAttr(Gf.Vec3f(0.2, 0.2, 0.2))
            drives.append(joint_for(stage, f"/World/joint{k}", root.GetPath(), panel, rot))
    return drives


timeline = omni.timeline.get_timeline_interface()
phases = spec["phases"]
for variant in spec["variants"]:
    drives = build(variant)
    viewport = get_active_viewport()
    viewport.camera_path = "/World/cam"
    frames_dir = os.path.join(out_dir, variant["name"])
    os.makedirs(frames_dir, exist_ok=True)
    timeline.play()
    for _ in range(30):
        app.update()
    n = 0
    for phase, direction in (("start", 0), ("open", 1), ("hold", 1), ("close", -1)):
        for drive, speed in drives:
            drive.GetTargetVelocityAttr().Set(direction * speed)
        for _ in range(phases[phase]):
            for _ in range(PHYSICS_PER_FRAME):
                app.update()
            timeline.pause()
            for _ in range(SETTLE_RENDER):
                app.update()
            capture_viewport_to_file(viewport, os.path.join(frames_dir, f"f_{n:03d}.png"))
            for _ in range(FLUSH):
                app.update()
            timeline.play()
            n += 1
        moved = UsdGeom.Xformable(omni.usd.get_context().get_stage().GetPrimAtPath("/World/panel0")).ComputeLocalToWorldTransform(0).ExtractTranslation()
        print(f"CLIP {variant['name']} after {phase}: panel0 at {moved[0]:.3f} {moved[1]:.3f} {moved[2]:.3f}; rendermode {settings.get('/rtx/rendermode')}", flush=True)
    timeline.stop()
    print(f"CLIP {variant['name']}: {n} frames", flush=True)
app.close()
