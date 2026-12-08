SLACK = 0.25

RESEND_SECONDS = 1.0


class FrameGate:
    def __init__(self, fps: int) -> None:
        self.interval = 1.0 / fps
        self.next_due: float | None = None

    def set_fps(self, fps: int) -> None:
        self.interval = 1.0 / fps
        self.next_due = None

    def admit(self, now: float) -> bool:
        if self.next_due is not None and now < self.next_due - self.interval * SLACK:
            return False
        on_schedule = self.next_due is not None and now - self.next_due < self.interval
        self.next_due = (self.next_due if on_schedule else now) + self.interval
        return True


class RateMeter:
    def __init__(self) -> None:
        self.first: float | None = None
        self.last: float | None = None
        self.count = 0

    def tick(self, now: float) -> None:
        if self.first is None:
            self.first = now
        self.last = now
        self.count += 1

    def rate(self) -> float:
        if self.first is None or self.last is None or self.count < 2 or self.last <= self.first:
            return 0.0
        return (self.count - 1) / (self.last - self.first)


class Heartbeat:
    def __init__(self, period: float = RESEND_SECONDS) -> None:
        self.period = period
        self.last: float | None = None

    def sent(self, now: float) -> None:
        self.last = now

    def due(self, now: float) -> bool:
        return self.last is not None and now - self.last >= self.period

    def reset(self) -> None:
        self.last = None
