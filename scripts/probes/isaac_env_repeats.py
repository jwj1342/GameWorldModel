"""Isaac Sim 自带的医院、办公室、仓库场景里，同一个资产被引用了几次。只读场景文件本身的引用，不组合、不联网。
在 Isaac 容器的 Python 里跑（要 pxr）。这些场景是人搭的、资产是复用的，重复是搭场景的人造出来的，只能当「这类场所里同款东西有多常见」的粗参照。

  python scripts/probes/isaac_env_repeats.py work/data/isaac-envs/*.usd
"""
import sys
from collections import Counter
from pathlib import PurePosixPath

from pxr import Sdf

for path in sys.argv[1:]:
    layer = Sdf.Layer.FindOrOpen(path)
    uses = Counter()

    def visit(spec_path):
        spec = layer.GetPrimAtPath(spec_path)
        if spec is None:
            return
        for listing in (spec.referenceList, spec.payloadList):
            for item in listing.GetAddedOrExplicitItems():
                if item.assetPath:
                    uses[PurePosixPath(item.assetPath).stem] += 1

    layer.Traverse(Sdf.Path.absoluteRootPath, visit)
    total = sum(uses.values())
    repeated = sum(n for n in uses.values() if n > 1)
    print(f'\n== {PurePosixPath(path).name}: {total} referenced instances of {len(uses)} assets; '
          f'{repeated} ({100 * repeated / total:.1f}%) are instances of an asset used more than once')
    print('most used:', ', '.join(f'{name} x{n}' for name, n in uses.most_common(15)))
