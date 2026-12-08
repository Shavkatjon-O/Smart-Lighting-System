import pytest

from app.modules.sync import imaging
from app.modules.sync.schemas import FrameSides, LightSync


def solid(width, height, rgb):
    return imaging.Image(width, height, bytes(rgb) * (width * height))


def letterboxed(width, height, bar, rgb):
    rows = []
    for y in range(height):
        inside = bar <= y < height - bar
        rows.append(bytes(rgb if inside else (0, 0, 0)) * width)
    return imaging.Image(width, height, b"".join(rows))


def test_parse_checks_the_header_and_length():
    payload = imaging.encode_frame(2, 1, bytes([1, 2, 3, 4, 5, 6]))
    image = imaging.Image.parse(payload)
    assert (image.width, image.height, image.data) == (2, 1, bytes([1, 2, 3, 4, 5, 6]))
    with pytest.raises(ValueError):
        imaging.Image.parse(payload[:-1])
    with pytest.raises(ValueError):
        imaging.Image.parse(imaging.encode_frame(0, 1, b""))
    with pytest.raises(ValueError):
        imaging.Image.parse(b"\x00")


def test_columns_cover_the_width_in_order():
    regions = imaging.regions(LightSync(light_id=1), 15, (0, 0, 64, 27))
    assert len(regions) == 15
    assert regions[0][0] == 0 and regions[-1][2] == 64
    assert all(region[1] == 0 and region[3] == 27 for region in regions)
    assert all(current[2] == following[0] for current, following in zip(regions, regions[1:]))
    reverse = imaging.regions(LightSync(light_id=1, reverse=True), 15, (0, 0, 64, 27))
    assert reverse == list(reversed(regions))


def test_columns_sample_a_band_at_the_bottom():
    regions = imaging.regions(LightSync(light_id=1, edge="bottom", depth=0.25), 4, (0, 0, 64, 28))
    assert all(region[1] == 21 and region[3] == 28 for region in regions)


def test_frame_runs_up_the_left_across_the_top_and_down_the_right():
    setup = LightSync(light_id=1, layout="frame", depth=0.2, frame=FrameSides(left=2, top=3, right=2))
    regions = imaging.regions(setup, 7, (0, 0, 60, 20))
    left, top, right = regions[:2], regions[2:5], regions[5:]
    assert left[0][1] > left[1][1]
    assert all(region[0] == 0 for region in left)
    assert [region[0] for region in top] == sorted(region[0] for region in top)
    assert all(region[1] == 0 for region in top)
    assert right[0][1] < right[1][1] and all(region[2] == 60 for region in right)


def test_frame_counts_fall_back_to_the_screen_shape():
    regions = imaging.regions(LightSync(light_id=1, layout="frame"), 15, (0, 0, 64, 27))
    assert len(regions) == 15
    sides = imaging.sides(15, (0, 0, 64, 27))
    assert sides.total() == 15 and sides.left == sides.right and sides.top > sides.left


def test_letterbox_bars_are_found_and_tracked_with_a_delay():
    image = letterboxed(64, 27, 4, (200, 50, 50))
    assert imaging.bars(image) == (0, 4, 64, 23)
    tracker = imaging.BarTracker(appear=1.0, vanish=0.25)
    assert tracker.update(image, 0.0) == (0, 0, 64, 27)
    assert tracker.update(image, 0.5) == (0, 0, 64, 27)
    assert tracker.update(image, 1.1) == (0, 4, 64, 23)
    full = solid(64, 27, (200, 50, 50))
    assert tracker.update(full, 2.0) == (0, 4, 64, 23)
    assert tracker.update(full, 2.3) == (0, 0, 64, 27)


def test_dark_frames_and_uneven_bars_are_not_bars():
    assert imaging.bars(solid(64, 27, (0, 0, 0))) is None
    rows = [bytes((0, 0, 0)) * 64] * 6 + [bytes((90, 90, 90)) * 64] * 21
    assert imaging.bars(imaging.Image(64, 27, b"".join(rows))) is None


def test_average_works_in_linear_light():
    rows = bytes((255, 255, 255)) * 1 + bytes((0, 0, 0)) * 1
    image = imaging.Image(2, 1, rows)
    mean = imaging.average(imaging.linearize(image), 2, (0, 0, 2, 1))
    assert mean == pytest.approx((0.5, 0.5, 0.5))
    assert imaging.encode(mean[0]) == 188


def test_adjust_boosts_saturation_and_blacks_out_near_black():
    boosted = imaging.adjust((0.4, 0.2, 0.2), 1.5)
    assert boosted[0] > 0.4 and boosted[1] < 0.2
    assert imaging.adjust((0.0005, 0.0005, 0.0005), 1.0) == (0.0, 0.0, 0.0)
    assert max(imaging.adjust((1.0, 0.1, 0.1), 2.0)) == pytest.approx(1.0)


def test_blur_mixes_neighbours_and_keeps_the_ends_fair():
    colors = [(0.0, 0.0, 0.0), (1.0, 1.0, 1.0), (0.0, 0.0, 0.0)]
    blurred = imaging.blur(colors)
    assert blurred[1] == pytest.approx((0.5, 0.5, 0.5))
    assert blurred[0] == pytest.approx((1 / 3, 1 / 3, 1 / 3))
    assert imaging.blur(colors[:2]) == colors[:2]


def test_steady_ignores_sub_step_changes():
    first = imaging.steady((0.5, 0.5, 0.5), None)
    assert first == (188, 188, 188)
    assert imaging.steady((0.5012, 0.5, 0.4991), first) == first
    assert imaging.steady((0.52, 0.5, 0.5), first) != first


def test_moved_counts_segments_that_jump():
    dark = [(0.0, 0.0, 0.0)] * 4
    lit = [(0.5, 0.5, 0.5)] * 2 + [(0.0, 0.0, 0.0)] * 2
    assert imaging.moved(dark, lit) == 0.5
    assert imaging.moved([], lit) == 0.0
