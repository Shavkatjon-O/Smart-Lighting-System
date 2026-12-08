import pytest

from screen_agent.pacing import FrameGate, Heartbeat, RateMeter


def admitted(gate: FrameGate, start: float, seconds: float, rate: float) -> int:
    count = 0
    step = 1.0 / rate
    moments = int(seconds * rate)
    for index in range(moments):
        if gate.admit(start + index * step):
            count += 1
    return count


@pytest.mark.parametrize("source_rate", [60, 100, 144, 165, 240])
def test_gate_holds_fast_sources_to_the_requested_rate(source_rate):
    gate = FrameGate(30)
    assert abs(admitted(gate, 0.0, 10.0, source_rate) - 300) <= 2


def test_gate_passes_every_frame_of_a_slow_source():
    gate = FrameGate(30)
    assert admitted(gate, 0.0, 2.0, 20) == 40


def test_gate_does_not_burst_after_a_pause():
    gate = FrameGate(30)
    admitted(gate, 0.0, 2.0, 144)
    admitted(gate, 3.0, 1.0, 20)
    assert abs(admitted(gate, 4.5, 2.0, 60) - 60) <= 2


def test_gate_follows_a_new_rate():
    gate = FrameGate(30)
    gate.set_fps(10)
    assert abs(admitted(gate, 0.0, 3.0, 60) - 30) <= 1


def test_gate_tolerates_jitter():
    gate = FrameGate(30)
    moments = [index / 60 + (0.003 if index % 2 else -0.003) for index in range(600)]
    assert abs(sum(1 for moment in moments if gate.admit(moment)) - 300) <= 3


def test_rate_meter():
    meter = RateMeter()
    assert meter.rate() == 0.0
    for index in range(31):
        meter.tick(index / 30)
    assert meter.rate() == pytest.approx(30.0)


def test_heartbeat_is_due_after_a_quiet_second():
    heartbeat = Heartbeat()
    assert not heartbeat.due(100.0)
    heartbeat.sent(100.0)
    assert not heartbeat.due(100.5)
    assert heartbeat.due(101.0)
    heartbeat.reset()
    assert not heartbeat.due(200.0)
