from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SKIP_DIRS = {
    ".git",
    "node_modules",
    ".next",
    "out",
    "dist",
    ".venv",
    "__pycache__",
    ".ruff_cache",
    ".pytest_cache",
    "data",
}
SKIP_FILES = {"uv.lock", "pnpm-lock.yaml"}
SUFFIXES = {".py", ".ts", ".tsx", ".js", ".mjs", ".css", ".md", ".json", ".yml", ".yaml", ".toml", ".sh", ".ini"}


def text_files():
    for path in ROOT.rglob("*"):
        if any(part in SKIP_DIRS for part in path.relative_to(ROOT).parts):
            continue
        if path.is_file() and path.suffix in SUFFIXES and path.name not in SKIP_FILES:
            yield path


def test_repository_text_is_plain_ascii():
    offenders = []
    for path in text_files():
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if any(ord(character) > 127 for character in line):
                offenders.append(f"{path.relative_to(ROOT)}:{number}")
    assert offenders == []
