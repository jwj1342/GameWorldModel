"""BEHAVIOR-1K 的资产包有 31 GB。先不整包下载：按字节范围读包尾的目录，列出所有文件，再只取场景 JSON、元数据目录和每个物体的 misc/metadata.json，
用来看场景里同款物体重复多少、物理属性是按型号给还是按实例给。要联网（走计算节点的代理）。

  python scripts/probes/behavior1k_zip_index.py <输出目录>
"""
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

URL = 'https://huggingface.co/datasets/behavior-1k/zipped-datasets/resolve/main/behavior-1k-assets-3.9.0.zip'


class HttpFile(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        self.pos = 0
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': 'bytes=0-0'})) as r:
            self.size = int(r.headers['Content-Range'].split('/')[1])

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = {0: offset, 1: self.pos + offset, 2: self.size + offset}[whence]
        return self.pos

    def readinto(self, buffer):
        if self.pos >= self.size:
            return 0
        end = min(self.pos + len(buffer), self.size) - 1
        with urllib.request.urlopen(urllib.request.Request(self.url, headers={'Range': f'bytes={self.pos}-{end}'})) as r:
            data = r.read()
        buffer[:len(data)] = data
        self.pos += len(data)
        return len(data)


out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
archive = zipfile.ZipFile(io.BufferedReader(HttpFile(URL), buffer_size=1 << 16))
names = archive.namelist()
(out / 'names.txt').write_text('\n'.join(names))
print(len(names), 'entries')

wanted = [n for n in names if not n.endswith('/') and (n.startswith('metadata/') or (n.startswith('scenes/') and '/json/' in n) or n.endswith('/misc/metadata.json'))]
print(len(wanted), 'scene json, metadata and per-object misc/metadata.json files to fetch')
for name in wanted:
    target = out / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(archive.read(name))
print('done')
