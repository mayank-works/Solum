"""The island as a 20x20 tile map. One character per tile."""
import math
import random

SIZE = 20
WATER, SAND, GRASS, FOREST, FARM, ROCK, ROAD, HOUSE = "~sgfar=h"

# name -> (tile it creates, cost, tiles it may replace)
BUILDS = {
    "land": (GRASS, {"stone": 3}, WATER + SAND),
    "clear": (GRASS, {}, FOREST + FARM + ROAD + HOUSE),
    "forest": (FOREST, {"food": 2}, GRASS),
    "farm": (FARM, {"wood": 5}, GRASS),
    "road": (ROAD, {"stone": 1}, GRASS + SAND),
    "house": (HOUSE, {"wood": 30, "stone": 15}, GRASS),
}
REGION_BOUNDS = {"forest": (2, 2, 8, 7), "highlands": (13, 3, 19, 9),
                 "harbor": (13, 13, 19, 19)}


def generate(seed: int) -> list[str]:
    rng = random.Random(seed)
    rows = []
    for y in range(SIZE):
        row = ""
        for x in range(SIZE):
            edge = 8.6 + rng.uniform(-0.6, 0.6) - math.hypot(x - 9.5, y - 9.5)
            if edge < 0:
                tile = WATER
            elif edge < 1.2:
                tile = SAND
            elif math.hypot(x - 5, y - 5) < 2.6:
                tile = FOREST
            elif math.hypot(x - 15, y - 6) < 2.4:
                tile = ROCK
            elif 4 <= x <= 6 and 12 <= y <= 14:
                tile = FARM
            else:
                tile = GRASS
            row += tile
        rows.append(row)
    return rows


def is_open(x: int, y: int, unlocked: list[str]) -> bool:
    return all(name in unlocked or not (x0 <= x < x1 and y0 <= y < y1)
               for name, (x0, y0, x1, y1) in REGION_BOUNDS.items())