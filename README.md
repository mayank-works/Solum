# SOLUM

**One island. Twenty lives. Infinite outcomes.**

A persistent, deterministic village simulation. Twenty villagers work, eat, sleep and build on an island that runs on the server, while anyone watching in the browser can reshape the map in 3D.

![The island seen from above](docs/screenshots/overview.png)

![Close-up of the village](docs/screenshots/closeup.png)

## Features

- **Server-side simulation:** villagers follow their needs and jobs, through four seasons that change farm yields.
- **Sandbox map:** a 20×20 tile map where you can reclaim land, clear tiles and add forest, farms, roads and houses.
- **Layout matters:** farmers, fishers, lumberjacks and miners walk to matching tiles, two workers per tile. Roads speed them up.
- **Regions:** spend resources to open the highlands (mining) and the harbor (double fish catch).
- **Persistence:** the world is saved to disk and resumes after a restart.
- **3D view:** Three.js with a day and night cycle, soft shadows, fog, water reflections, ambient occlusion and bloom, plus a Low quality toggle.

## Getting started

Requires Python 3.10+ and Node.js 18+.

Backend:

```bash
cd backend
pip install -r requirements.txt
uvicorn api.server:app --port 8000
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

**Controls:** drag to move, scroll to zoom and tilt, right-drag to rotate. Pick a tool and click a tile to build, or use *inspect* and click a villager.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `SOLUM_TICK` | `1.0` | real seconds per 15 simulated minutes |
| `SOLUM_SEED` | `1` | seed for a new world |
| `SOLUM_SAVE` | `world.json` | save file |
| `VITE_WS_URL` | `ws://localhost:8000/ws` | frontend WebSocket address |
| `VITE_API_URL` | `http://localhost:8000` | frontend API address |

To start a new world, stop the server and delete the save file.

## API

| Endpoint | Description |
|---|---|
| `GET /world` | current world snapshot |
| `WS /ws` | full snapshot on connect and on every change |
| `POST /build/{x}/{y}/{kind}` | edit one tile (`land`, `clear`, `forest`, `farm`, `road`, `house`) |
| `POST /regions/{region}/unlock` | open `highlands` or `harbor` |

## Tests

```bash
cd backend
python -m unittest
```

To run the simulation without a server: `python -m simulation.main --ticks 960`.

## Project structure

```
backend/
  api/          FastAPI server and WebSocket manager
  simulation/   world, villagers, jobs and terrain (no web code)
  tests/
frontend/
  src/          React app
  three/        3D scene and generated textures
docs/
  DESIGN.md     long-term design (includes features not built yet)
  screenshots/
```

## Known limitations

- Villagers walk in straight lines and don't avoid water or obstacles.
- Food accumulates, so there is little scarcity yet.
- There is no authentication: anyone who can reach the server can edit the world. Run it locally.

## Roadmap

1. Pathfinding on the tile map
2. Scarcity: food spoilage and job switching
3. Event history, replay and branching experiments

## License

[MIT](LICENSE)