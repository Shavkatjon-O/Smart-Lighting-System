import math
from collections.abc import Mapping
from dataclasses import dataclass

PORTAL = "portal"
X11 = "x11"
SYNTHETIC = "synthetic"

MAX_STAGE_FACTOR = 60

SCALE = (
    "videoscale name=reduce method=bilinear2 add-borders=false ! capsfilter name=middle caps=video/x-raw "
    "! videoscale name=scale method=bilinear2 add-borders=false ! capsfilter name=size caps=video/x-raw "
    "! videoconvert ! video/x-raw,format=RGB "
    "! appsink name=sink emit-signals=true drop=true max-buffers=1 sync=false"
)


@dataclass(frozen=True)
class SourceSpec:
    kind: str
    fd: int = -1
    node: int = 0
    width: int = 3440
    height: int = 1440
    rate: int = 30


def choose_backend(environ: Mapping[str, str]) -> str:
    session = environ.get("XDG_SESSION_TYPE", "").lower()
    if session == "x11":
        return X11
    if session == "wayland" or environ.get("WAYLAND_DISPLAY"):
        return PORTAL
    if environ.get("DISPLAY"):
        return X11
    return PORTAL


def source_description(spec: SourceSpec, fps: int) -> str:
    if spec.kind == PORTAL:
        return (
            f"pipewiresrc name=source fd={spec.fd} path={spec.node} do-timestamp=true "
            f"client-name=smart-lighting-screen-agent ! video/x-raw,max-framerate={fps}/1"
        )
    if spec.kind == X11:
        return f"ximagesrc name=source use-damage=false show-pointer=false ! video/x-raw,framerate={fps}/1"
    if spec.kind == SYNTHETIC:
        return (
            f"videotestsrc name=source is-live=true pattern=smpte "
            f"! video/x-raw,format=BGRx,width={spec.width},height={spec.height},framerate={spec.rate}/1"
        )
    raise ValueError(f"unknown capture source {spec.kind}")


def describe(spec: SourceSpec, fps: int) -> str:
    return f"{source_description(spec, fps)} ! {SCALE}"


def size_caps(width: int, height: int) -> str:
    return f"video/x-raw,width={width},height={height}"


def middle_length(source: int, target: int) -> int:
    if source <= target * MAX_STAGE_FACTOR:
        return source
    return min(source, max(math.ceil(math.sqrt(source * target)), math.ceil(source / MAX_STAGE_FACTOR)))


def scale_plan(screen_width: int, screen_height: int, width: int, height: int) -> tuple[int, int]:
    return middle_length(screen_width, width), middle_length(screen_height, height)


def follows_fps(spec: SourceSpec) -> bool:
    return spec.kind in (PORTAL, X11)
