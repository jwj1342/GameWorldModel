# replay_timeline.py — 把同步循环学出来的时间线在 Isaac Sim 里原样走一遍。
#
#   isaac_python scripts/isaac/replay_timeline.py 世界.json 时间线.json 输出目录
#
# 世界描述是代码世界一开始的样子（harness/export_world.mjs，不带隐藏差别）。时间线是 world_sync.mjs 写出来的：
# 每个动作和每处改动按顺序排着。这里在 PhysX 里做同样的动作，改动在时间轴播放中生效，不停、不重建。
# 每个动作之后记一次部件位姿，每个动作和每处结构改动之后渲一帧。
import json
import os
import sys

from isaacsim import SimulationApp

app = SimulationApp({"headless": True, "width": 960, "height": 720})

import carb
import omni.timeline

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from world import SETTLE, IsaacWorld

world_file, timeline_file, out_dir = sys.argv[1:4]
settings = carb.settings.get_settings()
settings.set("/physics/updateToUsd", True)          # 物理结果写回 USD，位姿直接从 USD 读
settings.set("/physics/updateVelocitiesToUsd", True)
settings.set("/physics/fabricEnabled", False)

world = IsaacWorld(app, json.load(open(world_file))["bodies"])
timeline = json.load(open(timeline_file))
world.look(os.path.join(out_dir, "frames"))
omni.timeline.get_timeline_interface().play()
world.step(SETTLE)
world.snapshot("00_settled")
states, actions, shots = [], 0, 1
for item in timeline:
    if "rest" in item:                               # 对齐之后先停稳再动手（见 harness/world_sync.mjs 的 runSync）
        world.wait_for_rest()
        continue
    if "action" in item:
        world.act(item["action"])
        states.append({"action": item["action"], "after": world.observe()})
        actions += 1
        label = f"action{actions - 1}_{item['action']['kind']}_{item['action']['part'].replace('#', '_')}"
    else:
        world.apply(item["edit"])
        if item["edit"]["op"] == "set_pose":
            continue
        world.step(2)
        label = f"edit_{item['edit']['op']}_{item['edit']['target']}"
        print(f"REPLAY applied {item['edit']['op']} {item['edit']['target']} live", flush=True)
    world.snapshot(f"{shots:02d}_{label}")
    shots += 1
json.dump({"states": states, "structure": world.structure()}, open(os.path.join(out_dir, "replay.json"), "w"))
print(f"REPLAY done: {actions} actions, {shots} frames", flush=True)
app.close()
