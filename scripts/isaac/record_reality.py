# record_reality.py — 在 Isaac Sim（PhysX）里录一份「现实」。
#
#   isaac_python scripts/isaac/record_reality.py 世界.json 剧本.json 录像.json [出图目录]
#
# 世界描述由 harness/export_world.mjs 导出：场景代码加上剧本里隐藏的差别。这里照着它搭出同一个世界，
# 按剧本动手，记下每一步前后每个部件的位姿。录像的格式和内核自己录的一样，world_sync.mjs --reality 直接能读，
# 于是代码世界（Rapier）要去同步的是另一个物理引擎里跑出来的现实。
# 搭世界和动手都在 world.py 里。给了出图目录的话，每一步结束渲一帧。
import json
import os
import sys

from isaacsim import SimulationApp

app = SimulationApp({"headless": True, "width": 960, "height": 720})

import carb
import omni.timeline

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import PUSH_ACCEL, REST, SETTLE, IsaacWorld

world_file, scenario_file, out_file = sys.argv[1:4]
frames_dir = sys.argv[4] if len(sys.argv) > 4 else None
description = json.load(open(world_file))
scenario = json.load(open(scenario_file))

settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)          # 物理结果写回 USD，位姿直接从 USD 读
settings.set("/physics/updateVelocitiesToUsd", True)
settings.set("/physics/fabricEnabled", False)

world = IsaacWorld(app, description["bodies"])
if frames_dir:
    world.look(frames_dir)
omni.timeline.get_timeline_interface().play()
world.step(SETTLE)
recording = {"engine": "isaac-sim physx", "initial": world.observe(), "steps": [], "structure": description["structure"]}
if frames_dir:
    world.snapshot("initial")
actions = [dict(a, phase="plan") for a in scenario["plan"]] + [dict(a, phase="heldout") for a in scenario["heldout"]]
for k, item in enumerate(actions):
    action = {key: value for key, value in item.items() if key != "phase"}
    for move in [i for i in scenario["interventions"] if i["before_step"] == k]:      # 有人随手挪了东西
        world.nudge(move["target"], move["by"])
        world.step(REST)
        world.wait_for_rest()
    for change in [c for c in scenario["changes"] if c["before_step"] == k]:           # 结构悄悄变了
        world.apply(change["edit"])
        world.step(REST)
        world.wait_for_rest()
    before = world.observe()
    settled = world.act(action)
    recording["steps"].append({"phase": item["phase"], "action": action, "before": before, "after": world.observe(), "settled": settled})
    if frames_dir:
        world.snapshot(f"step_{k:02d}")
    print(f"RECORD step {k} {action['kind']} {action['part']}", flush=True)

recording["structure"] = world.structure()      # 录完时的刚体划分：中途变过的话和导出时的不一样
recording["push_accel"] = PUSH_ACCEL if PUSH_ACCEL != float("inf") else None      # 推力上限，没设是 None
json.dump(recording, open(out_file, "w"))
print(f"RECORD wrote {out_file}: {len(recording['steps'])} steps", flush=True)
app.close()
