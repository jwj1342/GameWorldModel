# world.py — 在 Isaac Sim（PhysX）里搭出内核导出的世界，并且能在运行中改它的结构。
#
# 要在 SimulationApp 建好之后再导入。世界描述的格式见 harness/world_sync.mjs 的 describeWorld。
# 动作（act）和改动（apply）的定义照抄内核那边：harness/world_sync.mjs 的 act、kernel/live_edit.js 的 EDITS。
# 改动全部在时间轴播放中做，不停、不重置：靠的是 PhysX 会跟着 USD 的现场改动走
# （scripts/probes/isaac_probe_runtime_edit.py 验过加刚体、拆碰撞体、并碰撞体、删刚体）。
import math
import os

import carb
import omni.usd
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdPhysics, UsdShade

DT = 1.0 / 60.0
SETTLE, GLIDE, HOLD, REST, SHOVE = 150, 60, 20, 60, 15
CARRY_LIFT, MAX_SPEED = 0.3, 12.0
PUSH_ACCEL = float(os.environ.get("PUSH_ACCEL", "inf"))   # 推力上限，米每二次方秒；和 harness/world_sync.mjs 的 limitPush 是同一个量
REST_CHECK, REST_MOVE, REST_LIMIT = 10, 0.0017, 600      # 和内核一样：每 10 帧看一眼，所有部件挪了不到 1.7 毫米算停稳，最多等 600 帧
GRAB_DAMPING, FREE_DAMPING = 6.0, 0.05


def quatf(q):                                        # 内核的四元数是 [x, y, z, w]
    return Gf.Quatf(q[3], Gf.Vec3f(q[0], q[1], q[2]))


class IsaacWorld:
    def __init__(self, app, description):
        self.app = app
        omni.usd.get_context().new_stage()
        app.update()
        self.stage = omni.usd.get_context().get_stage()
        UsdGeom.SetStageUpAxis(self.stage, UsdGeom.Tokens.y)     # 和内核一样 y 朝上、单位米
        UsdGeom.SetStageMetersPerUnit(self.stage, 1.0)
        scene = UsdPhysics.Scene.Define(self.stage, "/World/physics")
        scene.CreateGravityDirectionAttr(Gf.Vec3f(0, -1, 0))
        scene.CreateGravityMagnitudeAttr(9.81)
        self.bodies = {}     # 物体 id -> { path, kind, material }
        self.parts = {}      # 部件名 -> { body（物体 id）, index, collider 的局部矩阵, 跟踪点的局部矩阵, color, material }
        self.count = 0
        for b in description:
            self._body(b["id"], b["kind"], Gf.Vec3d(*b["pos"]), quatf(b["quat"]), b["friction"])
            for p in b["parts"]:
                c = p["collider"]
                collider = Gf.Matrix4d().SetScale(Gf.Vec3d(*c["extent"])) * Gf.Matrix4d().SetRotate(quatf(c.get("rotation", [0, 0, 0, 1]))) * Gf.Matrix4d().SetTranslate(Gf.Vec3d(*c["offset"]))
                tag = Gf.Matrix4d().SetRotate(quatf(p["quat"])) * Gf.Matrix4d().SetTranslate(Gf.Vec3d(*p["pos"]))
                self._part(p["name"], b["id"], collider, tag, p["color"], self.bodies[b["id"]]["material"])

    # ---- 搭 ----
    def _body(self, id, kind, pos, quat, friction):
        path = f"/World/b{self.count}"
        self.count += 1
        root = UsdGeom.Xform.Define(self.stage, path)
        root.AddTranslateOp().Set(pos)
        root.AddOrientOp().Set(quat)
        material = UsdShade.Material.Define(self.stage, f"{path}_surface")
        surface = UsdPhysics.MaterialAPI.Apply(material.GetPrim())
        surface.CreateStaticFrictionAttr(friction)
        surface.CreateDynamicFrictionAttr(friction)
        surface.CreateRestitutionAttr(0.0)
        self.bodies[id] = {"path": path, "kind": "static", "material": material, "next": 0}
        if kind == "object":
            self._make_dynamic(id)

    def _make_dynamic(self, id):
        prim = self.stage.GetPrimAtPath(self.bodies[id]["path"])
        UsdPhysics.RigidBodyAPI.Apply(prim).CreateRigidBodyEnabledAttr(True)
        prim.AddAppliedSchema("PhysxRigidBodyAPI")
        prim.CreateAttribute("physxRigidBody:linearDamping", Sdf.ValueTypeNames.Float).Set(FREE_DAMPING)
        prim.CreateAttribute("physxRigidBody:angularDamping", Sdf.ValueTypeNames.Float).Set(FREE_DAMPING)
        prim.CreateAttribute("physxRigidBody:disableGravity", Sdf.ValueTypeNames.Bool).Set(False)
        prim.CreateAttribute("physxRigidBody:sleepThreshold", Sdf.ValueTypeNames.Float).Set(0.0)      # 不休眠，和内核那边一样：还在动的东西不许睡过去
        self.bodies[id]["kind"] = "object"

    def _part(self, name, body, collider, tag, color, material):
        record = self.bodies[body]
        index = record["next"]
        record["next"] += 1
        t = Gf.Transform(collider)
        cube = UsdGeom.Cube.Define(self.stage, f"{record['path']}/col{index}")
        cube.CreateSizeAttr(1.0)
        cube.AddTranslateOp().Set(t.GetTranslation())
        cube.AddOrientOp().Set(Gf.Quatf(t.GetRotation().GetQuat()))
        cube.AddScaleOp().Set(Gf.Vec3f(t.GetScale()))
        cube.CreateDisplayColorAttr([Gf.Vec3f(*color)])
        UsdPhysics.CollisionAPI.Apply(cube.GetPrim())
        UsdShade.MaterialBindingAPI.Apply(cube.GetPrim()).Bind(material, UsdShade.Tokens.weakerThanDescendants, "physics")
        k = Gf.Transform(tag)
        point = UsdGeom.Xform.Define(self.stage, f"{record['path']}/part{index}")
        point.AddTranslateOp().Set(k.GetTranslation())
        point.AddOrientOp().Set(Gf.Quatf(k.GetRotation().GetQuat()))
        self.parts[name] = {"body": body, "index": index, "collider": collider, "tag": tag, "color": color, "material": material}

    def _unpart(self, name):
        p = self.parts.pop(name)
        path = self.bodies[p["body"]]["path"]
        self.stage.RemovePrim(f"{path}/col{p['index']}")
        self.stage.RemovePrim(f"{path}/part{p['index']}")
        return p

    # ---- 读 ----
    def matrix(self, path):
        return UsdGeom.Xformable(self.stage.GetPrimAtPath(path)).ComputeLocalToWorldTransform(Usd.TimeCode.Default())

    def observe(self):
        out = {}
        for name, p in self.parts.items():
            m = self.matrix(f"{self.bodies[p['body']]['path']}/part{p['index']}")
            t, q = m.ExtractTranslation(), m.ExtractRotationQuat()
            im = q.GetImaginary()
            out[name] = {"pos": [t[0], t[1], t[2]], "quat": [im[0], im[1], im[2], q.GetReal()]}
        return out

    def structure(self):
        bodies = [{"kind": b["kind"], "parts": sorted(n for n, p in self.parts.items() if p["body"] == id)} for id, b in self.bodies.items()]
        return sorted(bodies, key=lambda b: b["parts"][0])

    # ---- 出图 ----
    def look(self, frames_dir, hide=("walls", "window", "bay_window")):
        """架一台从房间上方斜着往下看的相机。挡住视线的墙和天花板不画，碰撞还在。"""
        from omni.kit.viewport.utility import get_active_viewport

        os.makedirs(frames_dir, exist_ok=True)
        self.frames_dir = frames_dir
        UsdLux.DomeLight.Define(self.stage, "/World/dome").CreateIntensityAttr(700)
        sun = UsdLux.DistantLight.Define(self.stage, "/World/sun")
        sun.CreateIntensityAttr(2500)
        sun.AddRotateXYZOp().Set(Gf.Vec3f(-60, 25, 0))
        camera = UsdGeom.Camera.Define(self.stage, "/World/cam")
        camera.CreateFocalLengthAttr(20.0)           # 默认 50 毫米太窄，只看得到半个客厅；20 毫米大约是竖直 42 度
        camera.AddTransformOp().Set(Gf.Matrix4d().SetLookAt(Gf.Vec3d(3.4, 5.6, -0.4), Gf.Vec3d(-0.35, 0.2, -0.55), Gf.Vec3d(0, 1, 0)).GetInverse())
        for id in hide:
            for child in self.stage.GetPrimAtPath(self.bodies[id]["path"]).GetChildren():
                if child.IsA(UsdGeom.Cube):
                    UsdGeom.Imageable(child).MakeInvisible()
        self.viewport = get_active_viewport()
        self.viewport.camera_path = "/World/cam"

    def snapshot(self, name):
        from omni.kit.viewport.utility import capture_viewport_to_file

        # 平时每帧只采很少的光线样本，仿真才跑得动；出图的这几帧把样本数提上去，不然画面全是噪点
        settings = carb.settings.get_settings()
        settings.set("/rtx/pathtracing/spp", 64)
        settings.set("/rtx/pathtracing/totalSpp", 64)
        capture_viewport_to_file(self.viewport, os.path.join(self.frames_dir, f"{name}.png"))
        self.step(5)
        settings.set("/rtx/pathtracing/spp", 1)
        settings.set("/rtx/pathtracing/totalSpp", 1)

    # ---- 动手 ----
    def step(self, n):
        for _ in range(n):
            self.app.update()

    def wait_for_rest(self):
        """一直走到全场停稳，到上限还没停返回 False。定义照抄 harness/world_sync.mjs 的 waitForRest。"""
        last = self.observe()
        for _ in range(REST_LIMIT // REST_CHECK):
            self.step(REST_CHECK)
            now = self.observe()
            if all(math.dist(now[name]["pos"], last[name]["pos"]) < REST_MOVE for name in now):
                return True
            last = now
        return False

    def _drive(self, prim, path, goal, quat0):
        """一帧：线速度把刚体原点带向 goal，角速度把朝向拉回 quat0。"""
        m = self.matrix(path)
        v = (goal - m.ExtractTranslation()) / DT
        if v.GetLength() > MAX_SPEED:
            v = v.GetNormalized() * MAX_SPEED
        d = quat0 * m.ExtractRotationQuat().GetInverse()
        real, im = d.GetReal(), d.GetImaginary()
        if real < 0:
            real, im = -real, -im
        angle, s = 2 * math.acos(min(1.0, real)), math.sqrt(max(0.0, 1 - real * real))
        w = Gf.Vec3d(0, 0, 0) if s < 1e-9 else im * (angle / s / DT)
        body = UsdPhysics.RigidBodyAPI(prim)
        if PUSH_ACCEL != float("inf"):               # 推力有上限：这一帧速度最多改 PUSH_ACCEL * DT，被挡住就停在原地
            now = Gf.Vec3d(*(body.CreateVelocityAttr().Get() or (0, 0, 0)))
            change = v - now
            if change.GetLength() > PUSH_ACCEL * DT:
                change = change.GetNormalized() * (PUSH_ACCEL * DT)
            v = now + change
        body.CreateVelocityAttr().Set(Gf.Vec3f(v[0], v[1], v[2]))
        body.CreateAngularVelocityAttr().Set(Gf.Vec3f(*[math.degrees(x) for x in w]))   # USD 里角速度的单位是度每秒
        self.app.update()

    def _glide(self, prim, path, quat0, a, b):
        for i in range(1, GLIDE + 1):
            t = i / GLIDE
            self._drive(prim, path, a + (b - a) * (t * t * (3 - 2 * t)), quat0)   # 缓起缓停

    def _held(self, prim, grabbed):
        prim.GetAttribute("physxRigidBody:disableGravity").Set(grabbed)
        prim.GetAttribute("physxRigidBody:linearDamping").Set(GRAB_DAMPING if grabbed else FREE_DAMPING)
        prim.GetAttribute("physxRigidBody:angularDamping").Set(GRAB_DAMPING if grabbed else FREE_DAMPING)

    def act(self, action):
        body = self.bodies[self.parts[action["part"]]["body"]]
        kind = action["kind"]
        frames = {"push": GLIDE, "carry": 3 * GLIDE, "shove": SHOVE}[kind]
        if body["kind"] != "object":                 # 固定的东西抓不动，手白推一场
            self.step(frames + HOLD + REST)
            return self.wait_for_rest()
        path, prim = body["path"], self.stage.GetPrimAtPath(body["path"])
        m = self.matrix(path)
        start, quat0 = m.ExtractTranslation(), m.ExtractRotationQuat()
        to = start + Gf.Vec3d(action["by"][0], 0, action["by"][1])
        lift = Gf.Vec3d(0, CARRY_LIFT, 0)
        self._held(prim, True)
        if kind == "push":
            self._glide(prim, path, quat0, start, to)
            last = to
        elif kind == "carry":
            self._glide(prim, path, quat0, start, start + lift)
            self._glide(prim, path, quat0, start + lift, to + lift)
            last = to + Gf.Vec3d(0, 0.01, 0)
            self._glide(prim, path, quat0, to + lift, last)
        else:
            for i in range(1, SHOVE + 1):
                self._drive(prim, path, start + (to - start) * (i / SHOVE), quat0)
        if kind != "shove":
            for _ in range(HOLD):
                self._drive(prim, path, last, quat0)
        self._held(prim, False)
        self.step(REST + (HOLD if kind == "shove" else 0))
        return self.wait_for_rest()

    # ---- 运行中改结构 ----
    def _place(self, id, pos, quat):
        prim = self.stage.GetPrimAtPath(self.bodies[id]["path"])
        prim.GetAttribute("xformOp:translate").Set(pos)
        prim.GetAttribute("xformOp:orient").Set(quat)
        if self.bodies[id]["kind"] == "object":
            UsdPhysics.RigidBodyAPI(prim).CreateVelocityAttr().Set(Gf.Vec3f(0, 0, 0))
            UsdPhysics.RigidBodyAPI(prim).CreateAngularVelocityAttr().Set(Gf.Vec3f(0, 0, 0))

    def nudge(self, id, by):
        """有人随手挪了东西。"""
        self._place(id, self.matrix(self.bodies[id]["path"]).ExtractTranslation() + Gf.Vec3d(*by),
                    Gf.Quatf(self.matrix(self.bodies[id]["path"]).ExtractRotationQuat()))

    def apply(self, edit):
        op = edit["op"]
        if op == "set_pose":
            self._place(edit["target"], Gf.Vec3d(*edit["pos"]), quatf(edit["quat"]))
        elif op == "friction":
            surface = UsdPhysics.MaterialAPI(self.bodies[edit["target"]]["material"].GetPrim())
            surface.GetStaticFrictionAttr().Set(edit["value"])
            surface.GetDynamicFrictionAttr().Set(edit["value"])
        elif op == "to_static":
            prim = self.stage.GetPrimAtPath(self.bodies[edit["target"]]["path"])
            UsdPhysics.RigidBodyAPI(prim).GetRigidBodyEnabledAttr().Set(False)
            self.bodies[edit["target"]]["kind"] = "static"
        elif op == "to_movable":
            self._make_dynamic(edit["target"])
        elif op == "split":                           # 新刚体的原点和原来的重合，部件的局部位姿原样搬过去
            source = self.bodies[edit["target"]]
            m = self.matrix(source["path"])
            friction = UsdPhysics.MaterialAPI(source["material"].GetPrim()).GetDynamicFrictionAttr().Get()
            self._body(edit["id"], "object", m.ExtractTranslation(), Gf.Quatf(m.ExtractRotationQuat()), friction)
            for name in edit["parts"]:
                p = self._unpart(name)
                self._part(name, edit["id"], p["collider"], p["tag"], p["color"], self.bodies[edit["id"]]["material"])
        elif op == "merge":                           # 按当前的相对位姿并进去
            source, target = self.bodies[edit["target"]], self.bodies[edit["into"]]
            relative = self.matrix(source["path"]) * self.matrix(target["path"]).GetInverse()
            for name in [n for n, p in self.parts.items() if p["body"] == edit["target"]]:
                p = self._unpart(name)
                self._part(name, edit["into"], p["collider"] * relative, p["tag"] * relative, p["color"], p["material"])
            self.stage.RemovePrim(source["path"])
            del self.bodies[edit["target"]]
        elif op == "add":                             # 多了一样新东西：一个盒子，自己是一个能动的刚体，只有一个部件 id#0
            self._body(edit["id"], "object", Gf.Vec3d(*edit["pos"]), quatf(edit.get("quat", [0, 0, 0, 1])), 0.8)
            box = Gf.Matrix4d().SetScale(Gf.Vec3d(*edit["extent"]))
            self._part(edit["id"] + "#0", edit["id"], box, Gf.Matrix4d(1.0), [0.53, 0.6, 0.67], self.bodies[edit["id"]]["material"])
        else:
            raise ValueError(f"不认识的改动 {op}")
