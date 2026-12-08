import json

import pytest

from screen_agent.protocol import (
    CaptureOrder,
    Frame,
    ProtocolError,
    average_color,
    decode_header,
    encode_header,
    frame_payload,
    frame_size,
    hello_message,
    hex_color,
    pack_rows,
    parse_server_message,
    source_url,
)


def test_header_is_width_and_height_big_endian():
    assert encode_header(64, 27) == b"\x00\x40\x00\x1b"
    assert decode_header(b"\x00\x80\x00\x40rest") == (128, 64)


@pytest.mark.parametrize("width,height", [(0, 10), (10, 0), (129, 10), (10, 129)])
def test_header_rejects_sizes_outside_the_contract(width, height):
    with pytest.raises(ProtocolError):
        encode_header(width, height)


def test_frame_payload_is_header_then_rgb():
    rgb = bytes(range(2 * 3 * 3))
    payload = frame_payload(3, 2, rgb)
    assert payload[:4] == b"\x00\x03\x00\x02"
    assert payload[4:] == rgb
    assert Frame(3, 2, rgb).payload() == payload


def test_frame_payload_checks_the_length():
    with pytest.raises(ProtocolError):
        frame_payload(3, 2, b"\x00" * 17)


def test_capture_on_message_is_parsed():
    order = parse_server_message(json.dumps({"type": "capture", "on": True, "width": 64, "fps": 30}))
    assert order == CaptureOrder(on=True, width=64, fps=30)


def test_capture_off_message_is_parsed():
    assert parse_server_message('{"type": "capture", "on": false}') == CaptureOrder(on=False)


def test_capture_on_without_size_uses_defaults():
    assert parse_server_message('{"type": "capture", "on": true}') == CaptureOrder(on=True, width=64, fps=30)


def test_capture_values_are_clamped():
    order = parse_server_message('{"type": "capture", "on": true, "width": 500, "fps": 0}')
    assert order == CaptureOrder(on=True, width=128, fps=1)


def test_capture_values_of_the_wrong_type_fall_back_to_defaults():
    order = parse_server_message('{"type": "capture", "on": true, "width": "wide", "fps": true}')
    assert order == CaptureOrder(on=True, width=64, fps=30)


def test_other_messages_are_ignored():
    assert parse_server_message('{"type": "sync", "enabled": true}') is None
    assert parse_server_message("[1, 2]") is None


def test_malformed_messages_raise():
    with pytest.raises(ProtocolError):
        parse_server_message("not json")


def test_hello_message_carries_the_screen():
    assert json.loads(hello_message(3440, 1440)) == {"type": "hello", "screen": {"width": 3440, "height": 1440}}


@pytest.mark.parametrize(
    "requested,screen,expected",
    [
        (64, (3440, 1440), (64, 27)),
        (64, (1920, 1080), (64, 36)),
        (128, (3840, 2160), (128, 64)),
        (64, (1080, 1920), (64, 64)),
        (1, (3440, 1440), (1, 1)),
        (128, (100, 50), (100, 50)),
    ],
)
def test_frame_size_follows_the_aspect_ratio(requested, screen, expected):
    assert frame_size(requested, *screen) == expected


def test_pack_rows_drops_row_padding():
    width, height, stride = 3, 2, 12
    row_one = bytes(range(9)) + b"\xee\xee\xee"
    row_two = bytes(range(9, 18)) + b"\xee\xee\xee"
    assert pack_rows(row_one + row_two, width, height, stride) == bytes(range(18))


def test_pack_rows_honours_the_offset():
    data = b"\xff" * 5 + bytes(range(12))
    assert pack_rows(data, 2, 2, 6, offset=5) == bytes(range(12))


def test_pack_rows_without_padding_returns_the_image():
    data = bytes(range(12)) + b"\xff\xff"
    assert pack_rows(data, 2, 2, 6) == bytes(range(12))


def test_pack_rows_rejects_short_buffers():
    with pytest.raises(ProtocolError):
        pack_rows(b"\x00" * 10, 2, 2, 6)
    with pytest.raises(ProtocolError):
        pack_rows(b"\x00" * 100, 4, 2, 6)


def test_average_color_and_hex():
    rgb = bytes([255, 0, 0, 0, 0, 255])
    assert average_color(rgb) == (128, 0, 128)
    assert hex_color((255, 136, 0)) == "#ff8800"
    assert average_color(b"") == (0, 0, 0)


def test_source_url_uses_websocket_schemes():
    assert (
        source_url("http://192.168.1.10:8760", "Desk screen")
        == "ws://192.168.1.10:8760/api/sync/source?name=Desk+screen&kind=agent"
    )
    assert source_url("https://lights.example.com/home/", "pc").startswith(
        "wss://lights.example.com/home/api/sync/source?"
    )
