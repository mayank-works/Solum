import math
from dataclasses import asdict, dataclass, field

from simulation.jobs import PLACES, get_job


@dataclass
class NPC:
    id: int
    name: str
    occupation: str
    x: float
    y: float
    age: int
    hunger: float = 20.0    # 0 = full, 100 = starving
    energy: float = 100.0
    health: float = 100.0
    money: float = 0.0
    action: str = "idle"
    skills: dict = field(default_factory=dict)

    def choose(self, world) -> str:
        night = world.hour >= 22 or world.hour < 6
        if self.action == "sleeping" and (night or self.energy < 90):
            return "sleep"
        if self.hunger > 55 and world.resources["food"] >= 1:
            return "eat"
        if night or self.energy < 15:
            return "sleep"
        return "work" if 7 <= world.hour < 18 else "rest"

    def walk(self, place: str) -> bool:
        """Step toward a place; True once there."""
        px, py = PLACES[place]
        angle = self.id * 2.4
        tx, ty = px + math.cos(angle) * 5, py + math.sin(angle) * 5
        distance = math.hypot(tx - self.x, ty - self.y)
        if distance <= 6:
            self.x, self.y = tx, ty
            return True
        self.x += (tx - self.x) / distance * 6
        self.y += (ty - self.y) / distance * 6
        self.action = f"walking to {place}"
        return False

    def step(self, world) -> None:
        choice = self.choose(world)
        job = get_job(self.occupation)
        if self.walk(job.workplace if choice == "work" else "village"):
            if choice == "eat":
                world.resources["food"] -= 1
                self.hunger = max(0.0, self.hunger - 50)
                self.action = "eating"
            elif choice == "sleep":
                rate = 3.5 if self.id <= world.houses * 2 else 2.5
                self.energy = min(100.0, self.energy + rate)
                self.action = "sleeping"
            elif choice == "work":
                self.work(world, job)
            else:
                self.action = "resting"
        self.hunger = min(100.0, self.hunger + 0.6)
        self.energy = max(0.0, self.energy - 0.1)
        if self.hunger >= 90:
            self.health -= 0.3
        else:
            self.health = min(100.0, self.health + 0.1)

    def work(self, world, job) -> None:
        if self.occupation == "Miner" and "highlands" not in world.unlocked:
            self.action = "waiting for the highlands"
            return
        self.action = "working"
        self.energy = max(0.0, self.energy - 0.8)
        level = self.skills.get(job.skill, 0.0) + 0.02
        self.skills[job.skill] = level
        amount = job.output * (1 + level / 100)
        if self.occupation == "Farmer":
            amount *= world.farm_yield
        if self.occupation == "Fisher" and "harbor" in world.unlocked:
            amount *= 2
        if job.produces == "money":
            self.money += amount
        elif job.produces:
            world.resources[job.produces] += amount
        elif self.occupation == "Builder":
            world.build(self)

    def to_dict(self) -> dict:
        data = asdict(self)
        for key in ("x", "y", "health", "hunger", "energy", "money"):
            data[key] = round(data[key], 1)
        data["skills"] = {k: round(v, 1) for k, v in self.skills.items()}
        return data