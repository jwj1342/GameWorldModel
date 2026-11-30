from gwm.bench.prepare_berlin import COUNT, OBSERVATION, POINT, POSE, TRACK
from gwm.bench.prepare_berlin import image_records, subset_images, subset_points
import numpy as np


def test_berlin_subset_keeps_only_points_shared_by_selected_images(tmp_path):
    source_points = tmp_path / "points.input"
    filtered_points = tmp_path / "points.output"
    source_images = tmp_path / "images.input"
    filtered_images = tmp_path / "images.output"
    with source_points.open("wb") as f:
        f.write(COUNT.pack(2))
        for point_id, track in [(10, [(1, 0), (2, 0), (3, 0)]), (20, [(1, 1), (3, 1)])]:
            f.write(POINT.pack(point_id, 0, 0, 0, 10, 20, 30, 0.5, len(track)))
            f.write(np.array(track, dtype=TRACK).tobytes())
    with source_images.open("wb") as f:
        f.write(COUNT.pack(3))
        for image_id, ids in [(1, [10, 20]), (2, [10]), (3, [10, 20])]:
            f.write(POSE.pack(image_id, 1, 0, 0, 0, 0, 0, 0, 1))
            f.write(f"test_{image_id}.JPG".encode() + b"\0")
            f.write(COUNT.pack(len(ids)))
            f.write(np.array([(1, 2, point_id) for point_id in ids], dtype=OBSERVATION).tobytes())

    retained = subset_points(source_points, filtered_points, {1, 2})
    records = list(image_records(source_images))[:2]
    subset_images(source_images, filtered_images, records, retained)

    assert retained == {10}
    with filtered_points.open("rb") as f:
        assert COUNT.unpack(f.read(COUNT.size)) == (1,)
        fields = POINT.unpack(f.read(POINT.size))
        assert (fields[0], fields[-1]) == (10, 2)
        assert np.frombuffer(f.read(), dtype=TRACK).tolist() == [(1, 0), (2, 0)]
    filtered = list(image_records(filtered_images))
    assert [name for name, *_ in filtered] == ["test_1.JPG", "test_2.JPG"]
    raw = filtered_images.read_bytes()
    _, _, offset, count = filtered[0]
    observed = np.frombuffer(raw, dtype=OBSERVATION, offset=offset, count=count)
    assert observed["point_id"].tolist() == [10, -1]
