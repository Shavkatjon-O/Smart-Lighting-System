RESUME_DELAY_SECONDS = 3


class Pauses:
    def __init__(self) -> None:
        self.locked = False
        self.sleeping = False

    @property
    def paused(self) -> bool:
        return self.locked or self.sleeping

    def lock_changed(self, locked: bool) -> bool:
        before = self.paused
        self.locked = locked
        return before != self.paused

    def sleep_changed(self, sleeping: bool) -> bool:
        before = self.paused
        self.sleeping = sleeping
        return before != self.paused

    def reason(self) -> str:
        if self.sleeping:
            return "the computer is going to sleep"
        if self.locked:
            return "the screen is locked"
        return "the screen is in use"
