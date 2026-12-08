from light_adapters.models import Capabilities

MODEL = "SYNCLIGHT"

LIGHT_BAR = Capabilities(kelvin_min=2000, kelvin_max=9000, segments=15, realtime=True)

MODELS: dict[str, tuple[str, Capabilities]] = {
    MODEL: ("SyncLight USB Light Bar", LIGHT_BAR),
}
