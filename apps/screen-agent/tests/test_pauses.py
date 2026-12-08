from screen_agent.pauses import Pauses


def test_lock_pauses_and_unlock_resumes():
    pauses = Pauses()
    assert not pauses.paused
    assert pauses.lock_changed(True)
    assert pauses.paused
    assert pauses.reason() == "the screen is locked"
    assert not pauses.lock_changed(True)
    assert pauses.lock_changed(False)
    assert not pauses.paused


def test_sleep_and_lock_overlap():
    pauses = Pauses()
    assert pauses.lock_changed(True)
    assert not pauses.sleep_changed(True)
    assert pauses.reason() == "the computer is going to sleep"
    assert not pauses.sleep_changed(False)
    assert pauses.paused
    assert pauses.lock_changed(False)
    assert not pauses.paused
