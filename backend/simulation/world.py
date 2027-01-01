import json
import os
import random
from dataclasses import asdict

from simulation.npc import NPC

TICKS_PER_DAY = 96      # 15 simulated minutes each
SEASONS = ["spring", "summer", "autumn", "winter"]      # 7 days each
FARM_YIELD = {"spring": 1.0, "summer": 0.8, "autumn": 1.2, "winter": 0.2}
FOUNDERS = """Nikos:Farmer Alex:Builder Leo:Fisher Theo:Farmer Dina:Lumberjack
Anna:Farmer Milo:Craftsman Lena:Healer Gio:Farmer Kris:Merchant Mia:Farmer Eli:Fisher
Nia:Builder Iris:Explorer Ema:Cook Tia:Farmer Niko:Craftsman Lia:Lumberjack
Aris:Miner Zoe:Worker"""
REGION_COSTS = {"highlands": {"wood": 60}, "harbor": {"wood": 80, "stone": 30}}


class World:
    def __init__(self, seed: int = 1):
        self.rng = random.Random(seed)
        self.ticks = 24     # day 0, 06:00
        self.weather = "clear"
        self.resources = {"food": 100.0, "wood": 200.0, "stone": 100.0, "tools": 0.0}
        self.houses = 0
        self.progress = 0
        self.events: list[str] = []
        self.unlocked = ["forest"]
        self.npcs = []
        for i, pair in enumerate(FOUNDERS.split(), 1):
            name, occupation = pair.split(":")
            self.npcs.append(NPC(
                i, name, occupation,
                50 + self.rng.uniform(-6, 6), 52 + self.rng.uniform(-6, 6),
                age=self.rng.randint(18, 55), hunger=self.rng.uniform(0, 40)))

    day = property(lambda self: self.ticks // TICKS_PER_DAY)
    hour = property(lambda self: self.ticks % TICKS_PER_DAY // 4)
    minute = property(lambda self: self.ticks % 4 * 15)
    season = property(lambda self: SEASONS[self.day // 7 % 4])
    farm_yield = property(lambda self: FARM_YIELD[self.season])

    def log(self, text: str) -> None:
        self.events = (self.events + [f"Day {self.day}: {text}"])[-30:]

    def build(self, npc: NPC) -> None:
        res = self.resources
        if self.houses * 2 >= len(self.npcs):
            npc.action = "resting"
            return
        if self.progress == 0:
            if res["wood"] < 30 or res["stone"] < 15:
                npc.action = "waiting for materials"
                return
            res["wood"] -= 30
            res["stone"] -= 15
        self.progress += 1
        if self.progress >= 60:
            self.progress = 0
            self.houses += 1
            self.log(f"house #{self.houses} completed")

    def unlock(self, region: str) -> bool:
        """Spend the cost and open a region. False if that isn't possible."""
        cost = REGION_COSTS.get(region)
        if cost is None or region in self.unlocked:
            return False
        if any(self.resources[k] < v for k, v in cost.items()):
            return False
        for k, v in cost.items():
            self.resources[k] -= v
        self.unlocked.append(region)
        self.log(f"the {region} opened")
        return True

    def tick(self) -> None:
        self.ticks += 1
        if self.ticks % TICKS_PER_DAY == 0 and self.rng.random() < 0.3:
            self.weather = self.rng.choice(["clear", "rain", "storm", "fog"])
        for npc in self.npcs:
            npc.step(self)
        for npc in [n for n in self.npcs if n.health <= 0]:
            self.npcs.remove(npc)
            self.log(f"{npc.name} died of starvation")

    def to_dict(self) -> dict:
        return {
            "day": self.day, "hour": self.hour, "minute": self.minute,
            "season": self.season, "weather": self.weather, "houses": self.houses,
            "resources": dict(self.resources), "population": len(self.npcs),
            "npcs": [n.to_dict() for n in self.npcs], "events": self.events[-20:],
            "unlocked": list(self.unlocked), "region_costs": REGION_COSTS,
        }

    def save(self, path) -> None:
        state = dict(self.__dict__, rng=self.rng.getstate(),
                     npcs=[asdict(n) for n in self.npcs])
        with open(f"{path}.tmp", "w") as f:
            json.dump(state, f)
        os.replace(f"{path}.tmp", path)

    @classmethod
    def load(cls, path) -> "World":
        with open(path) as f:
            state = json.load(f)
        world = cls()
        version, internal, gauss = state.pop("rng")
        world.rng.setstate((version, tuple(internal), gauss))
        world.npcs = [NPC(**n) for n in state.pop("npcs")]
        world.__dict__.update(state)
        return world