import logging
import os
import threading
import time
from collections.abc import Callable
from dataclasses import replace

from screen_agent import pipelines
from screen_agent.bindings import GLib, Gst, GstApp, GstVideo
from screen_agent.pacing import FrameGate
from screen_agent.portal import PortalCancelled, ScreenCastPortal, Stream
from screen_agent.protocol import Frame, ProtocolError, frame_size, pack_rows

log = logging.getLogger("screen_agent")

FrameHandler = Callable[[Frame], None]
SizeHandler = Callable[[int, int], None]
EndHandler = Callable[[str, bool], None]


def init() -> None:
    if not Gst.is_initialized():
        Gst.init(None)


class Pipeline:
    def __init__(
        self,
        spec: pipelines.SourceSpec,
        width: int,
        fps: int,
        on_frame: FrameHandler,
        on_size: SizeHandler,
        on_error: Callable[[str], None],
    ) -> None:
        init()
        self.spec = spec
        self.width = width
        self.fps = fps
        self.on_frame = on_frame
        self.on_size = on_size
        self.on_error = on_error
        self.gate = FrameGate(fps)
        self.lock = threading.Lock()
        self.latest: Frame | None = None
        self.pending = False
        self.running = False
        self.screen: tuple[int, int] | None = None
        self.pipeline = Gst.parse_launch(pipelines.describe(spec, fps))
        self.source = self.pipeline.get_by_name("source")
        self.middle_filter = self.pipeline.get_by_name("middle")
        self.size_filter = self.pipeline.get_by_name("size")
        self.gpu_filters = [self.pipeline.get_by_name(f"gpu{index}") for index in range(1, pipelines.GPU_STAGES + 1)]
        self.delivered = 0
        self.sink = self.pipeline.get_by_name("sink")
        self.source.get_static_pad("src").add_probe(
            Gst.PadProbeType.BUFFER | Gst.PadProbeType.EVENT_DOWNSTREAM, self.probe
        )
        self.sink.connect("new-sample", self.sample_ready)
        self.bus = self.pipeline.get_bus()
        self.bus.add_signal_watch()
        self.bus_handler = self.bus.connect("message", self.bus_message)

    def start(self) -> None:
        self.running = True
        if self.pipeline.set_state(Gst.State.PLAYING) == Gst.StateChangeReturn.FAILURE:
            self.running = False
            self.on_error("the capture pipeline did not start")

    def configure(self, width: int, fps: int) -> None:
        self.width = width
        if fps != self.fps:
            self.fps = fps
            self.gate.set_fps(fps)
        if self.screen is not None:
            self.resize(*self.screen)

    def stop(self) -> None:
        self.running = False
        self.pipeline.set_state(Gst.State.NULL)
        self.bus.disconnect(self.bus_handler)
        self.bus.remove_signal_watch()
        with self.lock:
            self.latest = None

    def probe(self, pad: Gst.Pad, info: Gst.PadProbeInfo) -> Gst.PadProbeReturn:
        if info.type & Gst.PadProbeType.BUFFER:
            return Gst.PadProbeReturn.OK if self.gate.admit(time.monotonic()) else Gst.PadProbeReturn.DROP
        event = info.get_event()
        if event is not None and event.type == Gst.EventType.CAPS:
            structure = event.parse_caps().get_structure(0)
            found_width, screen_width = structure.get_int("width")
            found_height, screen_height = structure.get_int("height")
            if found_width and found_height and screen_width > 0 and screen_height > 0:
                self.screen = (screen_width, screen_height)
                self.resize(screen_width, screen_height)
                GLib.idle_add(self.report_size, screen_width, screen_height)
        return Gst.PadProbeReturn.OK

    def resize(self, screen_width: int, screen_height: int) -> None:
        width, height = frame_size(self.width, screen_width, screen_height)
        base = (screen_width, screen_height)
        if self.spec.gpu:
            for capsfilter, size in zip(self.gpu_filters, pipelines.gpu_plan(screen_width, screen_height)):
                capsfilter.set_property("caps", Gst.Caps.from_string(pipelines.gpu_caps(*size)))
                base = size
        middle = pipelines.scale_plan(*base, width, height)
        self.middle_filter.set_property("caps", Gst.Caps.from_string(pipelines.size_caps(*middle)))
        self.size_filter.set_property("caps", Gst.Caps.from_string(pipelines.size_caps(width, height)))

    def report_size(self, width: int, height: int) -> bool:
        if self.running:
            self.on_size(width, height)
        return False

    def sample_ready(self, sink: GstApp.AppSink) -> Gst.FlowReturn:
        sample = sink.emit("pull-sample")
        if sample is None:
            return Gst.FlowReturn.OK
        info = GstVideo.VideoInfo.new_from_caps(sample.get_caps())
        buffer = sample.get_buffer()
        meta = GstVideo.buffer_get_video_meta(buffer)
        stride = meta.stride[0] if meta is not None else info.stride[0]
        offset = meta.offset[0] if meta is not None else info.offset[0]
        mapped, mapping = buffer.map(Gst.MapFlags.READ)
        if not mapped:
            return Gst.FlowReturn.OK
        try:
            rgb = pack_rows(mapping.data, info.width, info.height, stride, offset)
        except ProtocolError as error:
            log.warning("skipped a frame: %s", error)
            return Gst.FlowReturn.OK
        finally:
            buffer.unmap(mapping)
        with self.lock:
            self.latest = Frame(info.width, info.height, rgb)
            if self.pending:
                return Gst.FlowReturn.OK
            self.pending = True
        GLib.idle_add(self.deliver)
        return Gst.FlowReturn.OK

    def deliver(self) -> bool:
        with self.lock:
            frame, self.latest = self.latest, None
            self.pending = False
        if frame is not None and self.running:
            self.delivered += 1
            self.on_frame(frame)
        return False

    def bus_message(self, bus: Gst.Bus, message: Gst.Message) -> None:
        if not self.running:
            return
        if message.type == Gst.MessageType.ERROR:
            error, debug = message.parse_error()
            self.on_error(f"{message.src.get_name()}: {error.message}")
        elif message.type == Gst.MessageType.EOS:
            self.on_error("the screen stream ended")


class ScreenCapture:
    def __init__(
        self,
        backend: str,
        restore_token: str | None,
        on_frame: FrameHandler,
        on_size: SizeHandler,
        on_restore_token: Callable[[str | None], None],
        on_end: EndHandler,
        synthetic: pipelines.SourceSpec | None = None,
    ) -> None:
        self.backend = backend
        self.restore_token = restore_token
        self.on_frame = on_frame
        self.on_size = on_size
        self.on_restore_token = on_restore_token
        self.on_end = on_end
        self.synthetic = synthetic
        self.portal: ScreenCastPortal | None = None
        self.pipeline: Pipeline | None = None
        self.descriptor: int | None = None
        self.spec: pipelines.SourceSpec | None = None
        self.width = 0
        self.fps = 0
        self.active = False

    def start(self, width: int, fps: int) -> None:
        self.width, self.fps = width, fps
        self.active = True
        if self.backend == pipelines.PORTAL:
            self.portal = ScreenCastPortal()
            self.portal.open(self.restore_token, self.portal_ready, self.portal_failed, self.portal_closed)
        elif self.backend == pipelines.X11:
            self.run(pipelines.SourceSpec(kind=pipelines.X11))
        else:
            self.run(self.synthetic or pipelines.SourceSpec(kind=pipelines.SYNTHETIC))

    def configure(self, width: int, fps: int) -> None:
        changed_fps = fps != self.fps
        self.width, self.fps = width, fps
        if self.pipeline is None or self.spec is None:
            return
        if changed_fps and pipelines.follows_fps(self.spec):
            self.pipeline.stop()
            self.run(self.spec)
        else:
            self.pipeline.configure(width, fps)

    def run(self, spec: pipelines.SourceSpec) -> None:
        self.spec = spec
        try:
            self.pipeline = Pipeline(spec, self.width, self.fps, self.frame, self.size, self.failed)
        except GLib.Error as error:
            self.pipeline = None
            self.failed(f"cannot build the capture pipeline: {error.message}")
            return
        self.pipeline.start()

    def portal_ready(self, stream: Stream) -> None:
        if not self.active:
            os.close(stream.fd)
            return
        self.descriptor = stream.fd
        if stream.restore_token != self.restore_token:
            self.restore_token = stream.restore_token
            self.on_restore_token(stream.restore_token)
        log.info("screen cast started on node %s, %sx%s", stream.node, stream.width, stream.height)
        self.run(pipelines.SourceSpec(kind=pipelines.PORTAL, fd=stream.fd, node=stream.node, gpu=True))

    def portal_failed(self, error: Exception) -> None:
        self.end(str(error), not isinstance(error, PortalCancelled))

    def portal_closed(self) -> None:
        self.end("the desktop ended the screen cast", False)

    def frame(self, frame: Frame) -> None:
        if self.active:
            self.on_frame(frame)

    def size(self, width: int, height: int) -> None:
        if self.active:
            self.on_size(width, height)

    def failed(self, reason: str) -> None:
        pipeline, spec = self.pipeline, self.spec
        if self.active and spec is not None and spec.gpu and (pipeline is None or not pipeline.delivered):
            log.warning("GPU capture failed (%s), using shared memory", reason)
            self.pipeline = None
            if pipeline is not None:
                pipeline.stop()
            self.run(replace(spec, gpu=False))
            return
        self.end(reason, True)

    def end(self, reason: str, retry: bool) -> None:
        if not self.active:
            return
        self.stop()
        self.on_end(reason, retry)

    def stop(self) -> None:
        self.active = False
        pipeline, self.pipeline = self.pipeline, None
        if pipeline is not None:
            pipeline.stop()
        descriptor, self.descriptor = self.descriptor, None
        if descriptor is not None:
            try:
                os.close(descriptor)
            except OSError:
                pass
        portal, self.portal = self.portal, None
        if portal is not None:
            portal.close()
        self.spec = None
