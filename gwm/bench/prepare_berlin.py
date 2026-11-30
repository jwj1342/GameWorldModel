"""Prepare a selected subset of Zip-NeRF Berlin for GameWorldModel pack."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import struct
import subprocess

import numpy as np
from PIL import Image


BASE = "https://huggingface.co/datasets/nvs-bench/zipnerf/resolve/c861627c482f241a4e5547e200b926a6bcba128b/berlin"
COUNT = struct.Struct("<Q")
POSE = struct.Struct("<i7di")
POINT = struct.Struct("<Q3d3BdQ")
OBSERVATION = np.dtype([("x", "<f8"), ("y", "<f8"), ("point_id", "<i8")])
TRACK = np.dtype([("image_id", "<i4"), ("index", "<i4")])


def download(url, path):
    if path.is_file():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".part")
    subprocess.run([
        "curl.exe" if shutil.which("curl.exe") else "curl",
        "--fail", "--location", "--silent", "--show-error", "--retry", "2",
        "--max-time", "180", url, "--output", str(temporary),
    ], check=True)
    temporary.replace(path)


def image_records(path):
    with path.open("rb") as file:
        for _ in range(COUNT.unpack(file.read(COUNT.size))[0]):
            header = file.read(POSE.size)
            name = bytearray()
            while (char := file.read(1)) != b"\0":
                if not char:
                    raise ValueError("Unterminated COLMAP image name")
                name.extend(char)
            count = COUNT.unpack(file.read(COUNT.size))[0]
            offset = file.tell()
            file.seek(count * OBSERVATION.itemsize, 1)
            yield name.decode(), header, offset, count


def subset_points(source, target, image_ids):
    retained = set()
    with source.open("rb") as original, target.open("wb") as filtered:
        point_count = COUNT.unpack(original.read(COUNT.size))[0]
        filtered.write(COUNT.pack(0))
        for _ in range(point_count):
            fields = POINT.unpack(original.read(POINT.size))
            track = np.frombuffer(original.read(fields[-1] * TRACK.itemsize), dtype=TRACK)
            track = track[[int(image_id) in image_ids for image_id in track["image_id"]]]
            if len(track) >= 2:
                filtered.write(POINT.pack(*fields[:-1], len(track)))
                filtered.write(track.tobytes())
                retained.add(fields[0])
        filtered.seek(0)
        filtered.write(COUNT.pack(len(retained)))
    return retained


def subset_images(source, target, records, retained):
    with source.open("rb") as original, target.open("wb") as filtered:
        filtered.write(COUNT.pack(len(records)))
        for name, header, offset, count in records:
            original.seek(offset)
            size = count * OBSERVATION.itemsize
            raw = original.read(size)
            if len(raw) != size:
                raise ValueError(f"Truncated COLMAP observations for {name}")
            observations = np.frombuffer(raw, dtype=OBSERVATION).copy()
            point_ids = observations["point_id"]
            point_ids[[point_id not in retained for point_id in point_ids]] = -1
            filtered.write(header + name.encode() + b"\0" + COUNT.pack(count))
            filtered.write(observations.tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--frames", type=Path, required=True, help="One original image name per line")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--poses", type=Path, help="Use an existing images.bin or a prefix containing all selected records")
    args = parser.parse_args()
    names = set(args.frames.read_text(encoding="utf-8-sig").split())
    if not names or any(Path(name).name != name or not name.endswith(".JPG") for name in names):
        parser.error("Expected a nonempty list of flat, original JPG filenames")

    metadata = ["cameras.bin", "points3D.bin"]
    if args.poses is None:
        metadata.append("images.bin")
    poses = args.poses or args.cache / "images.bin"
    files = [(f"sparse/0/{name}", args.cache / name) for name in metadata]
    files.extend((f"images/{name}", args.cache / "images" / name) for name in sorted(names))
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda item: download(f"{BASE}/{item[0]}", item[1]), files))

    records = []
    missing = names.copy()
    for record in image_records(poses):
        if record[0] in missing:
            records.append(record)
            missing.remove(record[0])
            if not missing:
                break
    if missing:
        raise ValueError(f"Missing COLMAP poses: {sorted(missing)}")
    sparse = args.output / "sparse" / "0"
    sparse.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(args.cache / "cameras.bin", sparse / "cameras.bin")
    image_ids = {POSE.unpack(record[1])[0] for record in records}
    retained = subset_points(args.cache / "points3D.bin", sparse / "points3D.bin", image_ids)
    subset_images(poses, sparse / "images.bin", records, retained)

    image_dir = args.output / "images_4"
    image_dir.mkdir(parents=True, exist_ok=True)
    for name in sorted(names):
        with Image.open(args.cache / "images" / name) as source:
            resized = source.convert("RGB").resize((source.width // 4, source.height // 4), Image.Resampling.LANCZOS)
            resized.save(image_dir / name, quality=95)
    print(f"Prepared {len(records)} camera poses and resized images, {len(retained)} tracked points")


if __name__ == "__main__":
    main()
