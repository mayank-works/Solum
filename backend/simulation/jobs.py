from dataclasses import dataclass


@dataclass(frozen=True)
class Job:
    workplace: str
    produces: str | None = None
    output: float = 0.0     # per 15-minute work tick
    skill: str = "general"


PLACES = {"village": (50, 52), "farm": (28, 66), "coast": (82, 72),
          "forest": (25, 27), "hills": (74, 25)}

JOBS = {
    "Farmer": Job("farm", "food", 0.2, "farming"),
    "Fisher": Job("coast", "food", 0.2, "fishing"),
    "Lumberjack": Job("forest", "wood", 0.15, "lumberjacking"),
    "Miner": Job("hills", "stone", 0.15, "mining"),
    "Builder": Job("village", skill="building"),
    "Craftsman": Job("village", "tools", 0.05, "crafting"),
    "Merchant": Job("village", "money", 0.1, "trading"),
}


def get_job(occupation: str) -> Job:
    return JOBS.get(occupation, Job("village"))