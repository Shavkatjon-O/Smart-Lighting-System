import argparse
import getpass
import logging
import sys
from pathlib import Path

from screen_agent import config as config_store
from screen_agent import pairing
from screen_agent.pipelines import SYNTHETIC, SourceSpec
from screen_agent.protocol import DEFAULT_FPS, DEFAULT_WIDTH, MAX_FPS, MAX_WIDTH


def bounded(low: float, high: float, kind=int):
    def parse(text: str):
        try:
            value = kind(text)
        except ValueError as error:
            raise argparse.ArgumentTypeError(f"{text} is not a number") from error
        if not low <= value <= high:
            raise argparse.ArgumentTypeError(f"{text} is outside {low:g} to {high:g}")
        return value

    return parse


def screen_size(text: str) -> tuple[int, int]:
    try:
        width, height = (int(part) for part in text.lower().split("x"))
    except ValueError as error:
        raise argparse.ArgumentTypeError(f"{text} is not a size such as 3440x1440") from error
    if width < 1 or height < 1:
        raise argparse.ArgumentTypeError(f"{text} is not a size such as 3440x1440")
    return width, height


def add_synthetic(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--synthetic", action="store_true", help="capture a generated test pattern, not the screen")
    parser.add_argument("--synthetic-size", type=screen_size, default=(3440, 1440), help="size of the test pattern")
    parser.add_argument("--synthetic-fps", type=bounded(1, 240), default=30, help="frame rate of the test pattern")


def synthetic_spec(args: argparse.Namespace) -> SourceSpec | None:
    if not args.synthetic:
        return None
    width, height = args.synthetic_size
    return SourceSpec(kind=SYNTHETIC, width=width, height=height, rate=args.synthetic_fps)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="screen_agent", description="Smart Lighting System screen agent")
    parser.add_argument("--config", type=Path, help="config file, by default in the user config folder")
    commands = parser.add_subparsers(dest="command", required=True)
    pair = commands.add_parser("pair", help="sign in to the service and store a long-lived token")
    pair.add_argument("--server", required=True, help="address of the service, such as http://192.168.1.10:8760")
    pair.add_argument("--name", help="name of this source in the console, by default the host name and screen")
    run = commands.add_parser("run", help="stay connected and capture while the service asks for it")
    add_synthetic(run)
    test = commands.add_parser("test", help="capture for a while without a server and print what was seen")
    test.add_argument("--seconds", type=bounded(1, 3600, float), default=10, help="how long to capture")
    test.add_argument("--width", type=bounded(1, MAX_WIDTH), default=DEFAULT_WIDTH, help="width of the image")
    test.add_argument("--fps", type=bounded(1, MAX_FPS), default=DEFAULT_FPS, help="frames per second")
    add_synthetic(test)
    return parser


def pair_command(args: argparse.Namespace, path: Path) -> int:
    try:
        server = pairing.normalize_server(args.server)
    except pairing.PairingError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    password = getpass.getpass("Console password: ")
    try:
        token = pairing.pair(server, password)
    except pairing.PairingError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    restore_token = None
    try:
        restore_token = config_store.load(path).restore_token
    except config_store.ConfigError:
        pass
    name = args.name or config_store.default_name()
    config_store.save(
        path, config_store.AgentConfig(server=server, token=token, name=name, restore_token=restore_token)
    )
    print(f"paired with {server} as {name}, settings saved to {path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stderr)
    args = build_parser().parse_args(argv)
    path = args.config or config_store.config_path()
    if args.command == "pair":
        return pair_command(args, path)
    if args.command == "run":
        from screen_agent import agent

        return agent.run(path, synthetic_spec(args))
    from screen_agent import diagnose

    return diagnose.run(path, args.seconds, args.width, args.fps, synthetic_spec(args))
