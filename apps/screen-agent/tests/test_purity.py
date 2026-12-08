import subprocess
import sys
from pathlib import Path

PURE = [
    "screen_agent.backoff",
    "screen_agent.cli",
    "screen_agent.config",
    "screen_agent.pacing",
    "screen_agent.pairing",
    "screen_agent.pauses",
    "screen_agent.pipelines",
    "screen_agent.protocol",
]


def test_pure_modules_do_not_load_gi():
    code = "import sys\n" + "".join(f"import {name}\n" for name in PURE) + "print('gi' in sys.modules)\n"
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=Path(__file__).resolve().parents[1],
        capture_output=True,
        text=True,
        check=True,
    )
    assert result.stdout.strip() == "False"
