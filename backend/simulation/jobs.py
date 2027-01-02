from dataclasses import dataclass


@dataclass(frozen=True)
class Job:
    tile: str | None = None
    produces: str | None = None
    output: float = 0.0     # per 15-minute work tick
    skill: str = "general"


JOBS = {
    "Farmer": Job("a", "food", 0.2, "farming"),
    "Fisher": Job("s", "food", 0.2, "fishing"),
    "Lumberjack": Job("f", "wood", 0.15, "lumberjacking"),
    "Miner": Job("r", "stone", 0.15, "mining"),
    "Builder": Job(None, skill="building"),
    "Craftsman": Job(None, "tools", 0.05, "crafting"),
    "Merchant": Job(None, "money", 0.1, "trading"),
}


def get_job(occupation: str) -> Job:
    return JOBS.get(occupation, Job())