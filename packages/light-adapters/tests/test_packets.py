import base64

import pytest

from light_adapters import Color
from light_adapters.govee import packets


def test_ble_packet_is_twenty_bytes_with_xor_checksum():
    packet = packets.power(True)
    assert len(packet) == 20
    assert packet[:3] == bytes([0x33, 0x01, 0x01])
    assert packet[19] == 0x33 ^ 0x01 ^ 0x01


def test_brightness_is_clamped_to_percent():
    assert packets.brightness(150)[2] == 100
    assert packets.brightness(-4)[2] == 0


def test_segment_mask_sets_one_bit_per_segment():
    assert packets.segment_mask([0]) == (0x01, 0x00)
    assert packets.segment_mask([8, 14]) == (0x00, 0x41)
    assert packets.segment_mask(range(15)) == (0xFF, 0x7F)
    with pytest.raises(ValueError):
        packets.segment_mask([16])


def test_segment_color_layout():
    packet = packets.segment_color(Color(255, 10, 0), [0, 1, 2])
    assert list(packet[:7]) == [0x33, 0x05, 0x15, 0x01, 255, 10, 0]
    assert list(packet[12:14]) == [0x07, 0x00]


def test_scene_code_is_little_endian():
    packet = packets.scene(16182)
    assert list(packet[:5]) == [0x33, 0x05, 0x04, 16182 & 0xFF, 16182 >> 8]


def test_realtime_enable_matches_the_known_packet():
    assert packets.encode(packets.realtime_mode(True)) == "uwABsQEK"
    assert packets.encode(packets.realtime_mode(False)) == "uwABsQAL"


def test_realtime_frame_layout_and_checksum():
    frame = packets.realtime_frame([Color(1, 2, 3), Color(4, 5, 6)])
    assert list(frame[:6]) == [0xBB, 0x00, 8, 0xB0, 0x00, 2]
    assert list(frame[6:12]) == [1, 2, 3, 4, 5, 6]
    assert frame[-1] == packets.checksum(frame[:-1])


def test_realtime_frame_limits():
    with pytest.raises(ValueError):
        packets.realtime_frame([])


def test_encode_is_base64():
    assert base64.b64decode(packets.encode(packets.power(False)))[:3] == bytes([0x33, 0x01, 0x00])


def test_kelvin_to_rgb_runs_warm_to_cool():
    warm = packets.kelvin_to_rgb(2000)
    cool = packets.kelvin_to_rgb(9000)
    assert warm.r == 255 and warm.b < 100
    assert cool.b == 255 and cool.r < 255


FOREST = (
    "AyYAAQAKAgH/GQG0CgoCyBQF//8AAP//////AP//lP8AFAGWAAAAACMAAg8FAgH/FAH7AAAB+goEBP8AtP8AR///4/8AAAAAAAAAABoA"
    "AAABAgH/BQHIFBQC7hQBAP8AAAAAAAAAAA=="
)
FOREST_FRAMES = """
a3 00 01 07 02 03 26 00 01 00 0a 02 01 ff 19 01 b4 0a 0a d9
a3 01 02 c8 14 05 ff ff 00 00 ff ff ff ff ff 00 ff ff 94 12
a3 02 ff 00 14 01 96 00 00 00 00 23 00 02 0f 05 02 01 ff 0a
a3 03 14 01 fb 00 00 01 fa 0a 04 04 ff 00 b4 ff 00 47 ff b3
a3 04 ff e3 ff 00 00 00 00 00 00 00 00 1a 00 00 00 01 02 5d
a3 05 01 ff 05 01 c8 14 14 02 ee 14 01 00 ff 00 00 00 00 92
a3 ff 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 5c
33 05 04 d4 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 e6
"""


def test_scene_parameters_frame_the_catalog_blob():
    frames = packets.scene_parameters(FOREST) + [packets.scene(212)]
    assert "\n".join(" ".join(f"{byte:02x}" for byte in frame) for frame in frames) == FOREST_FRAMES.strip()


def test_short_scene_parameters_fit_one_frame():
    frames = packets.scene_parameters(base64.b64encode(bytes([1, 2, 3])).decode())
    assert len(frames) == 1
    assert list(frames[0][:8]) == [0xA3, 0xFF, 0x01, 0x01, 0x02, 1, 2, 3]


def test_music_packet():
    packet = packets.music(0x05, 50)
    assert packets.encode(packet) == "MwUTBTIAAAAAAAAAAAAAAAAAABI="
