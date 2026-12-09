# isaac_probe_runtime_edit.py — Isaac Sim 里不停机改场景结构，物理还认不认，别的物体的状态会不会被打断。
#
#   isaac_python scripts/probes/isaac_probe_runtime_edit.py
#
# 只用最底层的接口（USD 的 UsdPhysics 加时间轴），不经过 Isaac 的张量视图：论坛上说运行中增删物体会让张量视图失效，
# 这里要量的是 PhysX 自己对 USD 的现场改动认到哪一步。几次改动都在时间轴播放中做，不停、不重置：
#   加一个新刚体；把一个刚体的一块碰撞体拆出来成为独立刚体；再把它并回去；删掉一个刚体。
# 第一版里还试了运行中加固定关节：加完关节再给桌子写速度，进程就停在那一步不往下走了（2026-11-29，6.2.0），
# 所以合并改成不用关节的做法，关节那一段去掉了。
# 见证者是一个从 200 米落下的方块：它全程在自由落体，任何一次改动如果重置或打断了仿真，它的位置二阶差分就不再是 -g·dt²。
import json
import time

t_begin = time.time()
from isaacsim import SimulationApp

app = SimulationApp({"headless": True})
t_started = time.time()

import carb
import omni.timeline
import omni.usd
from pxr import Gf, Sdf, Usd, UsdGeom, UsdPhysics

DT = 1.0 / 60.0


def out(**kw):
    print("PROBE " + json.dumps(kw), flush=True)


settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)          # 物理结果写回 USD，下面直接从 USD 读位姿
settings.set("/physics/updateVelocitiesToUsd", True)
settings.set("/physics/fabricEnabled", False)

omni.usd.get_context().new_stage()
app.update()
stage = omni.usd.get_context().get_stage()
UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.z)
UsdGeom.SetStageMetersPerUnit(stage, 1.0)
scene = UsdPhysics.Scene.Define(stage, "/World/physics")
scene.CreateGravityDirectionAttr(Gf.Vec3f(0, 0, -1))
scene.CreateGravityMagnitudeAttr(9.81)


def part(path, size, offset):
    cube = UsdGeom.Cube.Define(stage, path)
    cube.CreateSizeAttr(1.0)
    cube.AddTranslateOp().Set(Gf.Vec3d(*offset))
    cube.AddScaleOp().Set(Gf.Vec3f(*size))
    UsdPhysics.CollisionAPI.Apply(cube.GetPrim())


def body(path, parts, pos, dynamic=True):
    """刚体的根是不带缩放的 Xform，几何挂在下面；这样关节的局部坐标好算。"""
    root = UsdGeom.Xform.Define(stage, path)
    root.AddTranslateOp().Set(Gf.Vec3d(*pos))
    root.AddOrientOp().Set(Gf.Quatf(1, 0, 0, 0))
    if dynamic:
        UsdPhysics.RigidBodyAPI.Apply(root.GetPrim())
    for name, size, offset in parts:
        part(f"{path}/{name}", size, offset)


def world(path):
    return UsdGeom.Xformable(stage.GetPrimAtPath(path)).ComputeLocalToWorldTransform(Usd.TimeCode.Default())


def pos(path):
    return [round(v, 4) for v in world(path).ExtractTranslation()]


witness_z = []


def step(n):
    for _ in range(n):
        app.update()
        witness_z.append(world("/World/witness").ExtractTranslation()[2])


def continuity(label):
    """最近三帧见证者高度的二阶差分，除以 -g·dt²；没被打断时应当是 1。"""
    a, b, c = witness_z[-3:]
    out(edit=label, frame=len(witness_z), witness_second_difference_ratio=round((c - 2 * b + a) / (-9.81 * DT * DT), 3))


body("/World/ground", [("slab", (6, 6, 0.2), (0, 0, -0.1))], (0, 0, 0), dynamic=False)
# 桌子和碗一开始写成一个刚体：桌身一块、碗一块
body("/World/table", [("top", (1.0, 0.6, 0.5), (0, 0, 0)), ("bowl_part", (0.2, 0.2, 0.1), (0.2, 0, 0.3))], (0, 0, 0.25))
body("/World/witness", [("box", (0.2, 0.2, 0.2), (0, 0, 0))], (2.5, 0, 200.0))

omni.timeline.get_timeline_interface().play()
step(30)
out(stage="before_edits", table=pos("/World/table"), witness_z=round(witness_z[-1], 3))
continuity("none")

# 改动一：加一个新刚体，悬在桌面上方 0.5 米，应当落到桌面上（桌面高 0.5，杯子半高 0.06）
body("/World/cup", [("box", (0.12, 0.12, 0.12), (0, 0, 0))], (-0.3, 0, 1.06))
step(3)
continuity("add_body")
step(60)
out(stage="after_add_body", cup=pos("/World/cup"), expect_cup_z=0.56)

# 改动二：把碗从桌子里拆出来，位姿接上
bowl_world = world("/World/table/bowl_part").ExtractTranslation()
stage.RemovePrim("/World/table/bowl_part")
body("/World/bowl", [("box", (0.2, 0.2, 0.1), (0, 0, 0))], tuple(bowl_world))
step(3)
continuity("split_part_into_body")
step(30)
before = {"table": pos("/World/table"), "bowl": pos("/World/bowl")}
UsdPhysics.RigidBodyAPI(stage.GetPrimAtPath("/World/bowl")).CreateVelocityAttr().Set(Gf.Vec3f(0, 1.5, 0))   # 只推碗
step(30)
out(stage="after_split_push_bowl", before=before, table=pos("/World/table"), bowl=pos("/World/bowl"),
    note="碗动了而桌子没动，说明拆出来的碗是独立刚体，而且运行中写速度属性是生效的")

# 改动三：把碗并回桌子里（不用关节：把碰撞体挪回桌子这个刚体下面，删掉碗这个刚体），再推桌子，碗那一块应当原样跟着走
rel = world("/World/bowl") * world("/World/table").GetInverse()      # 碗在桌子坐标系里的位姿
stage.RemovePrim("/World/bowl")
part("/World/table/bowl_part", (0.2, 0.2, 0.1), tuple(rel.ExtractTranslation()))
step(3)
continuity("merge_body_into_body")
before = {"table": pos("/World/table"), "bowl_part": pos("/World/table/bowl_part")}
UsdPhysics.RigidBodyAPI(stage.GetPrimAtPath("/World/table")).CreateVelocityAttr().Set(Gf.Vec3f(1.5, 0, 0))
step(30)
out(stage="after_merge_push_table", before=before, table=pos("/World/table"), bowl_part=pos("/World/table/bowl_part"),
    note="两者位移相同，说明并回去的那一块跟着桌子这个刚体走")

# 改动四：删掉一个刚体
stage.RemovePrim("/World/cup")
step(3)
continuity("remove_body")
step(30)
out(stage="after_remove_body", table=pos("/World/table"), bowl_part=pos("/World/table/bowl_part"), witness_z=round(witness_z[-1], 3),
    expect_witness_z=round(200.0 - 0.5 * 9.81 * (len(witness_z) * DT) ** 2, 3))

# 一次推演要多久：带着视口渲染走 300 帧，再关掉视口刷新走 300 帧
t = time.time()
for _ in range(300):
    app.update()
with_render = time.time() - t
from omni.kit.viewport.utility import get_active_viewport

get_active_viewport().updates_enabled = False
t = time.time()
for _ in range(300):
    app.update()
out(stage="timing", startup_s=round(t_started - t_begin, 1), ms_per_frame_with_viewport=round(with_render / 300 * 1000, 2),
    ms_per_frame_without_viewport=round((time.time() - t) / 300 * 1000, 2))
app.close()
