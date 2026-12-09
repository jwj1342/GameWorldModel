# isaac_probe_velocity_frame.py — 写进 USD 的 physics:velocity 是按世界坐标算，还是按刚体自己转过之后的坐标算。
#
#   isaac_python scripts/probes/isaac_probe_velocity_frame.py
#
# scripts/isaac/world.py 的 _drive 每一帧把「朝目标去」的速度按世界坐标写进 physics:velocity。文档对这个属性用哪个坐标系
# 说法不一。这里放两个不受重力的方块，一个不转，一个绕竖直轴转了 90 度，都写速度 (1, 0, 0) 走 30 帧，看它们在世界里往哪走，
# 再读回属性里的速度。转过的那个如果往 x 走，属性就是世界坐标；如果往 z 的方向走，就是刚体自己的坐标。
import json
import math

from isaacsim import SimulationApp

app = SimulationApp({"headless": True})

import carb
import omni.timeline
import omni.usd
from pxr import Gf, Sdf, UsdGeom, UsdPhysics

settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)
settings.set("/physics/updateVelocitiesToUsd", True)
settings.set("/physics/fabricEnabled", False)
print("PROBE " + json.dumps({"outputVelocitiesLocalSpace": settings.get("/physics/outputVelocitiesLocalSpace")}), flush=True)

omni.usd.get_context().new_stage()
app.update()
stage = omni.usd.get_context().get_stage()
UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
UsdGeom.SetStageMetersPerUnit(stage, 1.0)
scene = UsdPhysics.Scene.Define(stage, "/World/physics")
scene.CreateGravityDirectionAttr(Gf.Vec3f(0, -1, 0))
scene.CreateGravityMagnitudeAttr(9.81)


def box(path, pos, yaw_deg):
    root = UsdGeom.Xform.Define(stage, path)
    root.AddTranslateOp().Set(Gf.Vec3d(*pos))
    half = math.radians(yaw_deg) / 2
    root.AddOrientOp().Set(Gf.Quatf(math.cos(half), Gf.Vec3f(0, math.sin(half), 0)))
    prim = root.GetPrim()
    UsdPhysics.RigidBodyAPI.Apply(prim).CreateRigidBodyEnabledAttr(True)
    prim.AddAppliedSchema("PhysxRigidBodyAPI")
    prim.CreateAttribute("physxRigidBody:disableGravity", Sdf.ValueTypeNames.Bool).Set(True)
    cube = UsdGeom.Cube.Define(stage, path + "/col")
    cube.CreateSizeAttr(0.2)
    UsdPhysics.CollisionAPI.Apply(cube.GetPrim())
    return prim


boxes = {"straight": box("/World/straight", (0, 5, 0), 0), "turned": box("/World/turned", (0, 5, 3), 90)}
omni.timeline.get_timeline_interface().play()
for _ in range(5):
    app.update()
place = lambda prim: UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0).ExtractTranslation()
start = {name: place(prim) for name, prim in boxes.items()}
for _ in range(30):
    for prim in boxes.values():
        UsdPhysics.RigidBodyAPI(prim).CreateVelocityAttr().Set(Gf.Vec3f(1, 0, 0))
    app.update()
for name, prim in boxes.items():
    moved = place(prim) - start[name]
    read = UsdPhysics.RigidBodyAPI(prim).GetVelocityAttr().Get()
    print("PROBE " + json.dumps({"box": name, "moved": [round(v, 3) for v in moved], "velocity_read_back": [round(v, 3) for v in read]}), flush=True)
app.close()
