# isaac_probe_hot_reload.py — 世界代码改了以后，Isaac Sim 里正在跑的世界能不能不重启就跟上，没被改到的物体状态接不接得上。
#
#   PROBE_MODE=模式 isaac_python scripts/probes/isaac_probe_hot_reload.py
#
# 世界代码是一段 Python 源码，里面一个 describe() 说这个世界里有什么（物体、能不能动、关节）。热重载就是：
# 源码换成新的一版 → 重新执行得到新的描述 → 和正在跑的那一版逐项比 → 只把变了的部分改到 USD 上（reconcile）。
# 描述没变的物体一个属性都不碰，所以它们的位置和速度原样往下走。界面框架的热重载是同一个做法。
# 三版代码：第一版是起点；第二版把一个固定的箱子改成能动、删一样东西、加一样东西；第三版加关节。
# 模式决定第三版加什么关节、怎么加：
#   live_prismatic         播放中加一个滑动关节（抽屉），属性逐个写
#   live_prismatic_staged  同上，但关节先写成禁用，写完整了隔一帧再启用
#   live_fixed             播放中加一个固定关节（杯子焊在桌上），属性逐个写。2026-11-29 就是这一步之后给桌子写速度时进程停住
#   live_fixed_staged      同上，先禁用后启用
#   pause                  两个关节都加；打补丁前暂停时间轴，打完继续
#   restart                两个关节都加；打补丁前记下所有刚体的位姿和速度、停掉时间轴，把状态写回去、打补丁、再播放
# 见证者是一个从 200 米落下的方块，全程自由落体。每次重载都打出它在补丁前两帧、后三帧的高度：
# 跨过补丁的那个二阶差分除以 -g·dt² 是 1，说明仿真没被重置、没丢帧、速度接上了。
import json
import os
mode = os.environ["PROBE_MODE"]
from isaacsim import SimulationApp
app = SimulationApp({"headless": True})
import carb
import omni.timeline
import omni.usd
from pxr import Gf, Sdf, Usd, UsdGeom, UsdPhysics
DT = 1.0 / 60.0
def out(**kw):
    print("PROBE " + json.dumps(kw), flush=True)

# ---- 三版世界代码。后两版是在前一版的源码上做文本替换得到的，和智能体改代码是一回事 ----
V1 = '''
def describe():
    bodies = {
        "ground":  dict(pos=(0, 0, 0), dynamic=False, parts=[("slab", (8, 8, 0.2), (0, 0, -0.1))]),
        "table":   dict(pos=(0, 0, 0.25), dynamic=True, parts=[("top", (1.0, 0.6, 0.5), (0, 0, 0))]),
        "cup":     dict(pos=(-0.3, 0, 0.56), dynamic=True, parts=[("box", (0.12, 0.12, 0.12), (0, 0, 0))]),
        "shelf":   dict(pos=(0, 2, 0.2), dynamic=False, parts=[("block", (1.2, 0.6, 0.4), (0, 0, 0))]),
        "drawer":  dict(pos=(-0.3, 2, 0.45), dynamic=True, parts=[("box", (0.3, 0.3, 0.1), (0, 0, 0))]),
        "crate":   dict(pos=(0, -2, 1.0), dynamic=False, parts=[("box", (0.4, 0.4, 0.4), (0, 0, 0))]),
        "junk":    dict(pos=(2, -2, 0.1), dynamic=True, parts=[("box", (0.2, 0.2, 0.2), (0, 0, 0))]),
        "witness": dict(pos=(3, 0, 200.0), dynamic=True, parts=[("box", (0.2, 0.2, 0.2), (0, 0, 0))]),
    }
    joints = {}
    return dict(bodies=bodies, joints=joints)
'''
V2 = (V1.replace('"crate":   dict(pos=(0, -2, 1.0), dynamic=False', '"crate":   dict(pos=(0, -2, 1.0), dynamic=True')
        .replace('"junk":    dict(pos=(2, -2, 0.1), dynamic=True, parts=[("box", (0.2, 0.2, 0.2), (0, 0, 0))]),',
                 '"lamp":    dict(pos=(-2, -2, 0.5), dynamic=True, parts=[("box", (0.2, 0.2, 0.6), (0, 0, 0))]),'))
SLIDE = '"drawer_slide": dict(type="prismatic", body="drawer", axis="X", lower=0.0, upper=0.3),'
WELD = '"cup_on_table": dict(type="fixed", parent="table", body="cup"),'
JOINTS = {"live_prismatic": SLIDE, "live_prismatic_staged": SLIDE, "live_fixed": WELD, "live_fixed_staged": WELD,
          "pause": SLIDE + WELD, "restart": SLIDE + WELD}
V3 = V2.replace("joints = {}", "joints = {" + JOINTS[mode] + "}")
def load(source):
    scope = {}
    exec(source, scope)
    return scope["describe"]()

# ---- 舞台 ----
settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)          # 物理结果写回 USD，位姿和速度直接从 USD 读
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
timeline = omni.timeline.get_timeline_interface()
def world(path):
    return UsdGeom.Xformable(stage.GetPrimAtPath(path)).ComputeLocalToWorldTransform(Usd.TimeCode.Default())
def pos(name):
    return [round(v, 4) for v in world(f"/World/{name}").ExtractTranslation()]
witness_z = []
def step(n):
    for _ in range(n):
        app.update()
        witness_z.append(world("/World/witness").ExtractTranslation()[2])

# ---- 把描述落到 USD 上 ----
def build(name, b):
    """刚体的根是不带缩放的 Xform，几何挂在下面；这样关节的局部坐标好算。"""
    path = f"/World/{name}"
    root = UsdGeom.Xform.Define(stage, path)
    root.AddTranslateOp().Set(Gf.Vec3d(*b["pos"]))
    root.AddOrientOp().Set(Gf.Quatf(1, 0, 0, 0))
    if b["dynamic"]:
        UsdPhysics.RigidBodyAPI.Apply(root.GetPrim())
    for part, size, offset in b["parts"]:
        cube = UsdGeom.Cube.Define(stage, f"{path}/{part}")
        cube.CreateSizeAttr(1.0)
        cube.AddTranslateOp().Set(Gf.Vec3d(*offset))
        cube.AddScaleOp().Set(Gf.Vec3f(*size))
        UsdPhysics.CollisionAPI.Apply(cube.GetPrim())
def joint(name, j, staged):
    """关节坐标系取子物体现在的位姿，所以加上去的那一刻关节是满足的、读数是 0。没有 parent 就接在世界上。"""
    child, parent = f"/World/{j['body']}", j.get("parent")
    kind = UsdPhysics.PrismaticJoint if j["type"] == "prismatic" else UsdPhysics.FixedJoint
    jt = kind.Define(stage, f"/World/joints/{name}")
    if staged:
        jt.CreateJointEnabledAttr(False)
    frame = world(child)
    if parent:
        frame = frame * world(f"/World/{parent}").GetInverse()
        jt.CreateBody0Rel().SetTargets([Sdf.Path(f"/World/{parent}")])
    jt.CreateBody1Rel().SetTargets([Sdf.Path(child)])
    jt.CreateLocalPos0Attr(Gf.Vec3f(frame.ExtractTranslation()))
    jt.CreateLocalRot0Attr(Gf.Quatf(frame.ExtractRotationQuat()))
    jt.CreateLocalPos1Attr(Gf.Vec3f(0, 0, 0))
    jt.CreateLocalRot1Attr(Gf.Quatf(1, 0, 0, 0))
    if j["type"] == "prismatic":
        jt.CreateAxisAttr(j["axis"])
        jt.CreateLowerLimitAttr(j["lower"])
        jt.CreateUpperLimitAttr(j["upper"])
    if staged:
        step(1)
        jt.GetJointEnabledAttr().Set(True)
def reconcile(old, new, staged):
    """新旧两份描述逐项比，只动变了的。返回改了什么。"""
    changed = []
    for name in old["bodies"].keys() - new["bodies"].keys():
        stage.RemovePrim(f"/World/{name}")
        changed.append(f"-{name}")
    for name, b in new["bodies"].items():
        if name not in old["bodies"]:
            build(name, b)
            changed.append(f"+{name}")
        elif b != old["bodies"][name]:                 # 这个探针里已有的物体只会从固定变成能动
            UsdPhysics.RigidBodyAPI.Apply(stage.GetPrimAtPath(f"/World/{name}"))
            changed.append(f"~{name}")
    for name, j in new["joints"].items():
        if name not in old["joints"]:
            joint(name, j, staged)
            changed.append(f"+joint {name}")
    return changed
def snapshot():
    """所有刚体现在的位姿和速度。"""
    state = {}
    for name, b in running["bodies"].items():
        if b["dynamic"]:
            m, body = world(f"/World/{name}"), UsdPhysics.RigidBodyAPI(stage.GetPrimAtPath(f"/World/{name}"))
            state[name] = (m.ExtractTranslation(), m.ExtractRotationQuat(),
                           body.CreateVelocityAttr().Get() or Gf.Vec3f(0), body.CreateAngularVelocityAttr().Get() or Gf.Vec3f(0))
    return state
def restore(state):
    for name, (p, q, v, w) in state.items():
        prim = stage.GetPrimAtPath(f"/World/{name}")
        ops = {op.GetOpType(): op for op in UsdGeom.Xformable(prim).GetOrderedXformOps()}
        ops[UsdGeom.XformOp.TypeTranslate].Set(p)
        ops[UsdGeom.XformOp.TypeOrient].Set(Gf.Quatf(q))
        body = UsdPhysics.RigidBodyAPI(prim)
        body.GetVelocityAttr().Set(v)
        body.GetAngularVelocityAttr().Set(w)

# ---- 重载：换代码、比对、打补丁，报见证者跨过补丁时接没接上 ----
def reload(source, label, how="live", staged=False):
    global running
    new = load(source)
    at = len(witness_z)
    if how == "pause":
        timeline.pause()
        app.update()
    if how == "restart":
        state = snapshot()
        timeline.stop()
        app.update()
        restore(state)                                 # 停掉时间轴会把位姿退回播放前；先放回现场，关节坐标系才是按现在的位姿算的
    changed = reconcile(running, new, staged)
    if how != "live":
        timeline.play()
    running = new
    step(3)
    z = witness_z[at - 2:at + 3]
    out(reload=label, how=how, staged=staged, changed=changed, witness_z=[round(v, 4) for v in z],
        across_patch_ratio=round((z[2] - 2 * z[1] + z[0]) / (-9.81 * DT * DT), 3),
        after_patch_ratio=round((z[4] - 2 * z[3] + z[2]) / (-9.81 * DT * DT), 3))
def push_table(label):
    before = {"table": pos("table"), "cup": pos("cup")}
    UsdPhysics.RigidBodyAPI(stage.GetPrimAtPath("/World/table")).CreateVelocityAttr().Set(Gf.Vec3f(1.5, 0, 0))
    step(30)
    table, cup = pos("table"), pos("cup")
    out(test=label, table_dx=round(table[0] - before["table"][0], 4), cup_dx=round(cup[0] - before["cup"][0], 4),
        note="焊住的话两个位移相同；没焊住的话杯子靠摩擦跟着，位移不同")
def pull_drawer():
    before = pos("drawer")
    UsdPhysics.RigidBodyAPI(stage.GetPrimAtPath("/World/drawer")).CreateVelocityAttr().Set(Gf.Vec3f(3.0, 1.0, 0))
    step(60)
    after = pos("drawer")
    out(test="pull_drawer", dx=round(after[0] - before[0], 4), dy=round(after[1] - before[1], 4), dz=round(after[2] - before[2], 4),
        note="滑动关节管用的话 x 最多走 0.3、y 和 z 不动；不管用的话会斜着滑出去一米上下、从架子上掉下去")

running = load(V1)
for name, b in running["bodies"].items():
    build(name, b)
timeline.play()
step(30)
out(stage="start", mode=mode)
push_table("push_table_before_any_joint")
step(30)
reload(V2, "v2: 箱子改成能动、删一样、加一样")
step(60)
out(stage="after_v2", crate=pos("crate"), expect_crate_z=0.2, lamp=pos("lamp"), expect_lamp_z=0.3,
    junk_still_there=stage.GetPrimAtPath("/World/junk").IsValid())
reload(V3, "v3: 加关节", how=mode if mode in ("pause", "restart") else "live", staged=mode.endswith("_staged"))
if "drawer_slide" in running["joints"]:
    pull_drawer()
if "cup_on_table" in running["joints"]:
    push_table("push_table_after_weld")
out(stage="done", mode=mode, frames=len(witness_z), witness_z=round(witness_z[-1], 3))
app.close()
