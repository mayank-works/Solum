"""Run from backend/: uvicorn api.server:app --port 8000"""
import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from api.connection_manager import ConnectionManager
from simulation.world import World

SAVE = os.getenv("SOLUM_SAVE", "world.json")
INTERVAL = float(os.getenv("SOLUM_TICK", "1.0"))

world = World.load(SAVE) if os.path.exists(SAVE) else World(int(os.getenv("SOLUM_SEED", "1")))
manager = ConnectionManager()


async def run() -> None:
    while True:
        await asyncio.sleep(INTERVAL)
        world.tick()
        await manager.broadcast(world.to_dict())
        if world.ticks % 20 == 0:
            world.save(SAVE)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(run())
    yield
    task.cancel()
    world.save(SAVE)


app = FastAPI(title="Solum", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/world")
async def get_world() -> dict:
    return world.to_dict()


@app.post("/regions/{region}/unlock")
async def unlock_region(region: str) -> dict:
    if not world.unlock(region):
        raise HTTPException(409, "Region can't be unlocked")
    world.save(SAVE)
    await manager.broadcast(world.to_dict())
    return {"unlocked": world.unlocked}


@app.post("/build/{x}/{y}/{kind}")
async def build(x: int, y: int, kind: str) -> dict:
    if not world.place(x, y, kind):
        raise HTTPException(409, "Can't build that here")
    await manager.broadcast(world.to_dict())
    return {"ok": True}


@app.websocket("/ws")
async def stream(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        await websocket.send_json(world.to_dict())
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(websocket)