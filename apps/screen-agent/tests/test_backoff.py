from screen_agent.backoff import STABLE_SECONDS, Backoff


def test_schedule_grows_then_stays_at_thirty_seconds():
    backoff = Backoff()
    assert [backoff.next_delay() for _ in range(8)] == [1, 2, 5, 10, 30, 30, 30, 30]


def test_reset_starts_over():
    backoff = Backoff()
    backoff.next_delay()
    backoff.next_delay()
    backoff.reset()
    assert backoff.next_delay() == 1


def test_a_stable_connection_resets_the_schedule():
    backoff = Backoff()
    for _ in range(4):
        backoff.next_delay()
    assert backoff.connection_ended(STABLE_SECONDS + 1) == 1


def test_a_short_connection_keeps_backing_off():
    backoff = Backoff()
    assert backoff.connection_ended(None) == 1
    assert backoff.connection_ended(0.5) == 2
    assert backoff.connection_ended(None) == 5
