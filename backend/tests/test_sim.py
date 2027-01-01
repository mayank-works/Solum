import tempfile
import unittest
from pathlib import Path

from simulation.world import World


def run(world, ticks):
    for _ in range(ticks):
        world.tick()
    return world


class SimTest(unittest.TestCase):
    def test_save_load_continues_identically(self):
        with tempfile.TemporaryDirectory() as folder:
            first = run(World(3), 200)
            first.save(Path(folder) / "world.json")
            second = World.load(Path(folder) / "world.json")
            self.assertEqual(run(first, 500).to_dict(), run(second, 500).to_dict())

    def test_unlock_spends_resources_once(self):
        world = World(1)
        self.assertTrue(world.unlock("highlands"))
        self.assertEqual(world.resources["wood"], 140)
        self.assertFalse(world.unlock("highlands"))

    def test_village_survives_a_year(self):
        world = run(World(1), 96 * 28)
        self.assertEqual(len(world.npcs), 20)
        self.assertGreater(world.houses, 0)