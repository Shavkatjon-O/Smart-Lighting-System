SCHEDULE = (1, 2, 5, 10, 30)
STABLE_SECONDS = 10.0


class Backoff:
    def __init__(self, schedule: tuple[int, ...] = SCHEDULE) -> None:
        self.schedule = schedule
        self.attempt = 0

    def next_delay(self) -> int:
        delay = self.schedule[min(self.attempt, len(self.schedule) - 1)]
        self.attempt += 1
        return delay

    def reset(self) -> None:
        self.attempt = 0

    def connection_ended(self, open_seconds: float | None) -> int:
        if open_seconds is not None and open_seconds >= STABLE_SECONDS:
            self.reset()
        return self.next_delay()
