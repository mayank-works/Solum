"""Run without a server: python -m simulation.main --ticks 960"""
import argparse

from simulation.world import World

parser = argparse.ArgumentParser()
parser.add_argument("--ticks", type=int, default=96)
parser.add_argument("--seed", type=int, default=1)
args = parser.parse_args()

world = World(args.seed)
for _ in range(args.ticks):
    world.tick()

print(f"Day {world.day} ({world.season}), {len(world.npcs)} alive, {world.houses} houses")
print({k: round(v) for k, v in world.resources.items()})
print("\n".join(world.events))