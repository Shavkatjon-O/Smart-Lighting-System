from light_adapters import govee, robobloq
from light_adapters.models import Capabilities


def describe(model: str) -> tuple[str, Capabilities]:
    return robobloq.MODELS.get(model.upper()) or govee.describe(model)
