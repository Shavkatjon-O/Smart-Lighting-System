import pytest

from screen_agent.pipelines import (
    GPU_LIMIT,
    MAX_STAGE_FACTOR,
    PORTAL,
    SYNTHETIC,
    X11,
    SourceSpec,
    choose_backend,
    describe,
    follows_fps,
    gpu_plan,
    scale_plan,
)
from screen_agent.protocol import frame_size


@pytest.mark.parametrize(
    "environ,expected",
    [
        ({"XDG_SESSION_TYPE": "wayland", "WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}, PORTAL),
        ({"XDG_SESSION_TYPE": "x11", "DISPLAY": ":0"}, X11),
        ({"WAYLAND_DISPLAY": "wayland-0"}, PORTAL),
        ({"DISPLAY": ":0"}, X11),
        ({}, PORTAL),
    ],
)
def test_choose_backend(environ, expected):
    assert choose_backend(environ) == expected


def test_portal_pipeline_reads_the_portal_stream_in_system_memory():
    description = describe(SourceSpec(kind=PORTAL, fd=7, node=42), 30)
    assert description.startswith("pipewiresrc name=source fd=7 path=42 do-timestamp=true ")
    assert "keepalive-time" not in description
    assert "! video/x-raw,max-framerate=30/1 !" in description
    assert "memory:DMABuf" not in description


def test_scaling_comes_before_conversion_and_averages():
    description = describe(SourceSpec(kind=X11), 25)
    assert "ximagesrc name=source use-damage=false show-pointer=false ! video/x-raw,framerate=25/1" in description
    assert description.index("videoscale") < description.index("videoconvert")
    assert description.count("method=bilinear2 add-borders=false") == 2
    assert "video/x-raw,format=RGB" in description
    assert "appsink name=sink emit-signals=true drop=true max-buffers=1 sync=false" in description


def test_synthetic_pipeline_uses_the_given_size():
    description = describe(SourceSpec(kind=SYNTHETIC, width=1920, height=1080, rate=60), 30)
    assert "width=1920,height=1080,framerate=60/1" in description


def test_unknown_sources_are_refused():
    with pytest.raises(ValueError):
        describe(SourceSpec(kind="camera"), 30)


def test_one_stage_is_enough_for_the_usual_width():
    width, height = frame_size(64, 3440, 1440)
    assert scale_plan(3440, 1440, width, height) == (3440, 1440)


@pytest.mark.parametrize("requested", [2, 8, 16, 32, 48, 64, 128])
@pytest.mark.parametrize("screen", [(3440, 1440), (1920, 1080), (3840, 2160), (1080, 1920)])
def test_each_stage_stays_within_the_filter_reach(requested, screen):
    width, height = frame_size(requested, *screen)
    middle = scale_plan(*screen, width, height)
    for source, step, target in ((screen[0], middle[0], width), (screen[1], middle[1], height)):
        assert target <= step <= source
        assert source / step <= MAX_STAGE_FACTOR
        assert step / target <= MAX_STAGE_FACTOR


def test_fixed_rate_sources_follow_the_frame_rate():
    assert follows_fps(SourceSpec(kind=PORTAL))
    assert follows_fps(SourceSpec(kind=X11))
    assert not follows_fps(SourceSpec(kind=SYNTHETIC))


def test_a_single_column_of_a_wide_screen_still_averages():
    middle = scale_plan(3440, 1440, 1, 1)
    assert 3440 / middle[0] <= MAX_STAGE_FACTOR and middle[0] <= MAX_STAGE_FACTOR
    assert 1440 / middle[1] <= MAX_STAGE_FACTOR and middle[1] <= MAX_STAGE_FACTOR


def test_the_gpu_pipeline_takes_gpu_buffers_and_shrinks_them_before_download():
    description = describe(SourceSpec(kind=PORTAL, fd=7, node=42, gpu=True), 25)
    assert 'caps="video/x-raw(memory:DMABuf),max-framerate=25/1;video/x-raw,max-framerate=25/1"' in description
    assert description.index("glupload") < description.index("glcolorscale") < description.index("gldownload")
    assert description.index("gldownload") < description.index("videoscale")
    assert "name=gpu1" in description and "name=gpu2" in description


@pytest.mark.parametrize("screen", [(3440, 1440), (1920, 1080), (3840, 2160), (1080, 1920), (800, 600)])
def test_each_gpu_stage_halves_exactly_until_the_limit(screen):
    previous = screen
    for width, height in gpu_plan(*screen):
        assert (width, height) in (previous, (previous[0] // 2, previous[1] // 2))
        previous = (width, height)
    assert previous[0] <= GPU_LIMIT or previous[0] == screen[0] // 4


@pytest.mark.parametrize("requested", [8, 32, 64, 128])
def test_the_cpu_stages_after_the_gpu_stay_within_reach(requested):
    base = gpu_plan(3440, 1440)[-1]
    assert base == (860, 360)
    width, height = frame_size(requested, 3440, 1440)
    middle = scale_plan(*base, width, height)
    assert base[0] / middle[0] <= MAX_STAGE_FACTOR and middle[0] / width <= MAX_STAGE_FACTOR
