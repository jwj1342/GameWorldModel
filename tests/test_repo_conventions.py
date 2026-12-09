"""CONTRIBUTING.md、AGENTS.md 和两份索引的 README 里写了、又能机械检查的几条约定。

只看 git 跟踪的文件，不碰网络，也不依赖集群上的路径。
"""
import csv
import posixpath
import re
import subprocess
from pathlib import PurePosixPath

from gwm.config import REPO

TRACKED = set(subprocess.run(["git", "ls-files", "-z"], cwd=REPO, check=True, capture_output=True,
                             text=True, encoding="utf-8").stdout.split("\0")) - {""}
TRACKED_DIRS = {str(parent) for path in TRACKED for parent in PurePosixPath(path).parents} - {"."}
TOP_DIRS = {path.split("/")[0] for path in TRACKED if "/" in path}


def read(path: str) -> str:
    return (REPO / path).read_text(encoding="utf-8")


def read_csv(path: str) -> list[list[str]]:
    with open(REPO / path, encoding="utf-8-sig", newline="") as handle:
        return list(csv.reader(handle))


def column_notes(readme: str) -> dict[str, str]:
    """README 里「- `列名`：说明」这种行，拆成 列名 -> 说明。一行可以写几个列名。"""
    notes = {}
    for line in read(readme).splitlines():
        if line.startswith("- `") and "：" in line:
            names, note = line.split("：", 1)
            for name in re.findall(r"`(\w+)`", names):
                notes[name] = note
    return notes


def test_relative_links_in_markdown_resolve():
    """文档里的相对链接要指得到跟踪着的文件或目录。prompts/ 是程序的输入，不算文档。"""
    broken = []
    for doc in sorted(TRACKED):
        if not doc.endswith(".md") or doc.startswith("prompts/"):
            continue
        for target in re.findall(r"\]\(([^)\s]+)[^)]*\)", read(doc)):
            path = target.split("#")[0]
            if not path or re.match(r"[a-z][a-z0-9+.-]*:", path):
                continue
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(doc), path))
            if resolved not in TRACKED and resolved not in TRACKED_DIRS:
                broken.append(f"{doc}: {target}")
    assert not broken, "这些链接指不到文件：\n" + "\n".join(broken)


def test_paths_named_in_root_docs_exist():
    """根目录四份文档里提到的仓库路径，要么跟踪着，要么是 .gitignore 里有意不进 git 的。"""
    unresolved = set()
    for doc in ("AGENTS.md", "CONTRIBUTING.md", "README.md", "RUNNING.md"):
        for token in re.findall(r"[A-Za-z0-9_./-]+", read(doc)):
            if "/" not in token or token.split("/")[0] not in TOP_DIRS:
                continue
            path = token.rstrip("./")
            if path not in TRACKED and path not in TRACKED_DIRS:
                unresolved.add(token)
    ignored = set(subprocess.run(["git", "check-ignore", *sorted(unresolved)], cwd=REPO, capture_output=True,
                                 text=True, encoding="utf-8").stdout.split())
    missing = sorted(unresolved - ignored)
    assert not missing, f"文档里写了、仓库里没有的路径：{missing}"


def test_layout_block_names_every_tracked_directory():
    """CONTRIBUTING「代码放在哪」写到包这一级：顶层目录和 gwm/ 下的子包都要在那段里出现。"""
    block = read("CONTRIBUTING.md").split("## 代码放在哪")[1].split("\n## ")[0]
    packages = {path.split("/")[1] for path in TRACKED if path.startswith("gwm/") and path.count("/") >= 2}
    missing = sorted(name for name in TOP_DIRS | packages if f"{name}/" not in block)
    assert not missing, f"CONTRIBUTING.md「代码放在哪」里没写这些目录：{missing}"


def test_experiment_index_matches_its_readme():
    """experiments/index.csv 的列、verdict 的取值和 results 列里的路径，按 experiments/README.md 写的来。"""
    notes = column_notes("experiments/README.md")
    header, *rows = read_csv("experiments/index.csv")
    assert header == list(notes)
    verdicts = set(re.findall(r"`([^`]+)`", notes["verdict"]))
    for number, row in enumerate(rows, start=2):
        assert len(row) == len(header), f"第 {number} 行有 {len(row)} 列，表头是 {len(header)} 列"
        record = dict(zip(header, row))
        assert record["verdict"] in verdicts, f"第 {number} 行的 verdict 是 {record['verdict']!r}"
        for result in filter(None, (part.strip().rstrip("/") for part in record["results"].split(";"))):
            assert result in TRACKED or result in TRACKED_DIRS, f"第 {number} 行的 results 指不到：{result}"


def test_related_work_index_matches_its_readme():
    """related-work/index.csv 的列就是 related-work/README.md 里解释的那些，每行列数一致。"""
    header, *rows = read_csv("related-work/index.csv")
    assert set(header) == set(column_notes("related-work/README.md"))
    for number, row in enumerate(rows, start=2):
        assert len(row) == len(header), f"第 {number} 行有 {len(row)} 列，表头是 {len(header)} 列"


def test_tests_do_not_name_cluster_paths():
    """CONTRIBUTING：测试不依赖集群路径。"""
    cluster_roots = [f"/{name}/" for name in ("scratch", "project")]
    offenders = sorted(path for path in TRACKED if path.startswith("tests/")
                       and any(root in read(path) for root in cluster_roots))
    assert not offenders, f"这些测试里写了集群路径：{offenders}"


def test_local_only_material_is_not_tracked():
    """CONTRIBUTING「新东西放哪」里写着不进 git 的目录，以及 API key、PDF 和视频，不能被跟踪。"""
    local_only = (".secrets", "work", "jobs", "notes", "paper", "reports", "related-work/pdf", "venv", "models", "deps")
    offenders = sorted(path for path in TRACKED
                       if any(path == root or path.startswith(root + "/") for root in local_only)
                       or path.endswith((".pdf", ".key", ".mp4", ".webm", ".mov", ".avi", ".mkv")) or posixpath.basename(path) == ".env")
    assert not offenders, f"这些文件不该进 git：{offenders}"
