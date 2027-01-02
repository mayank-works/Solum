import json
import os
import random
from dataclasses import asdict

from simulation import terrain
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
        self.tiles = terrain.generate(seed)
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
    houses = property(lambda self: sum(row.count(terrain.HOUSE) for row in self.tiles))

    def set_tile(self, x: int, y: int, tile: str) -> None:
        row = self.tiles[y]
        self.tiles[y] = row[:x] + tile + row[x + 1:]

    def find(self, tile: str) -> list[tuple[int, int]]:
        """Open tiles of one kind, nearest to the village first."""
        found = [(x, y) for y, row in enumerate(self.tiles) for x, t in enumerate(row)
                 if t == tile and terrain.is_open(x, y, self.unlocked)]
        return sorted(found, key=lambda p: (abs(p[0] - 10) + abs(p[1] - 10), p))

    def workplace(self, npc: NPC, tile: str | None):
        """Where this villager works, or None if every spot is taken."""
        if tile is None:
            return (50, 52)
        peers = [n.id for n in self.npcs if n.occupation == npc.occupation]
        spots = self.find(tile)
        slot = peers.index(npc.id)
        if slot >= len(spots) * 2:     # two workers per tile
            return None
        x, y = spots[slot % len(spots)]
        return (x * 5 + 2.5, y * 5 + 2.5)

    def place(self, x: int, y: int, kind: str) -> bool:
        """Sandbox edit: pay the cost and change one tile."""
        if kind not in terrain.BUILDS or not (0 <= x < terrain.SIZE and 0 <= y < terrain.SIZE):
            return False
        tile, cost, allowed = terrain.BUILDS[kind]
        if self.tiles[y][x] not in allowed or not terrain.is_open(x, y, self.unlocked):
            return False
        if any(self.resources[k] < v for k, v in cost.items()):
            return False
        for k, v in cost.items():
            self.resources[k] -= v
        self.set_tile(x, y, tile)
        return True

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
            spots = self.find(terrain.GRASS)
            if spots:
                self.set_tile(*spots[0], terrain.HOUSE)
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
            "tiles": list(self.tiles),
            "build_costs": {k: v[1] for k, v in terrain.BUILDS.items()},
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