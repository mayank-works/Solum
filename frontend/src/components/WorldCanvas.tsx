import { useEffect, useRef, useState } from "react";
import type { WorldState } from "../types/world";

const SIZE = 760;
const GRID = 20;
const TILE_W = 32;
const TILE_H = 18;

type Point = { x: number; y: number };
type Camera = { x: number; y: number; zoom: number };
type Region = {
  id: string;
  name: string;
  cost: { wood: number; stone: number };
  bounds: [number, number, number, number];
};

const REGIONS: Region[] = [
  { id: "forest", name: "North forest", cost: { wood: 0, stone: 0 }, bounds: [2, 2, 8, 7] },
  { id: "highlands", name: "Eastern highlands", cost: { wood: 35, stone: 20 }, bounds: [13, 3, 19, 9] },
  { id: "harbor", name: "Southern harbor", cost: { wood: 50, stone: 30 }, bounds: [13, 13, 19, 19] },
];

const JOB_COLORS: Record<string, string> = {
  Farmer: "#e8c56b",
  Fisher: "#72d5de",
  Lumberjack: "#c98d62",
  Miner: "#bfc6d0",
  Builder: "#f28c52",
  Craftsman: "#c792ea",
  Merchant: "#7ee08a",
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function project(x: number, y: number, camera: Camera): Point {
  return {
    x: camera.x + (x - y) * TILE_W * 0.5 * camera.zoom,
    y: camera.y + (x + y) * TILE_H * 0.5 * camera.zoom,
  };
}

function diamond(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - height / 2);
  g.lineTo(x + width / 2, y);
  g.lineTo(x, y + height / 2);
  g.lineTo(x - width / 2, y);
  g.closePath();
  g.fill();
}

function tileColor(x: number, y: number, season: string) {
  const distance = Math.hypot((x - 10) / 9.6, (y - 10) / 8.4);
  if (distance > 1) return "#175568";
  if (distance > 0.9) return "#d5c28d";

  if (x >= 2 && x <= 8 && y >= 2 && y <= 7) {
    return (x + y) % 2 ? "#315d3b" : "#376742";
  }

  if (x >= 13 && y >= 3 && y <= 9) return "#777b79";
  if (y >= 13 && x >= 13) return "#c9b887";

  if (season === "winter") return (x + y) % 2 ? "#9aaf9e" : "#a4b8a2";
  if (season === "autumn") return (x + y) % 2 ? "#718345" : "#788a49";
  return (x + y) % 2 ? "#65904e" : "#6e9954";
}

function findPath(start: Point, goal: Point): Point[] {
  const key = (point: Point) => `${point.x},${point.y}`;
  const open: Point[] = [start];
  const cameFrom = new Map<string, Point>();
  const cost = new Map<string, number>([[key(start), 0]]);
  const heuristic = (point: Point) =>
    Math.abs(point.x - goal.x) + Math.abs(point.y - goal.y);

  while (open.length > 0) {
    open.sort((a, b) => {
      const scoreA = (cost.get(key(a)) ?? Infinity) + heuristic(a);
      const scoreB = (cost.get(key(b)) ?? Infinity) + heuristic(b);
      return scoreA - scoreB;
    });

    const current = open.shift()!;
    if (current.x === goal.x && current.y === goal.y) {
      const path = [current];
      let cursor = current;

      while (cameFrom.has(key(cursor))) {
        cursor = cameFrom.get(key(cursor))!;
        path.unshift(cursor);
      }

      return path;
    }

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { x: current.x + dx, y: current.y + dy };
      if (next.x < 0 || next.y < 0 || next.x >= GRID || next.y >= GRID) continue;

      const distance = Math.hypot((next.x - 10) / 9.6, (next.y - 10) / 8.4);
      if (distance > 0.94) continue;

      const nextCost = (cost.get(key(current)) ?? 0) + 1;
      if (nextCost >= (cost.get(key(next)) ?? Infinity)) continue;

      cameFrom.set(key(next), current);
      cost.set(key(next), nextCost);
      open.push(next);
    }
  }

  return [];
}

function drawTree(g: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  g.fillStyle = "#624b37";
  g.fillRect(x - 2 * scale, y - 4 * scale, 4 * scale, 13 * scale);

  g.fillStyle = "#214c34";
  g.beginPath();
  g.arc(x, y - 13 * scale, 11 * scale, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#2c613e";
  g.beginPath();
  g.arc(x - 6 * scale, y - 9 * scale, 8 * scale, 0, Math.PI * 2);
  g.arc(x + 6 * scale, y - 8 * scale, 8 * scale, 0, Math.PI * 2);
  g.fill();
}

function drawHouse(g: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  g.fillStyle = "rgba(20, 31, 24, .25)";
  g.beginPath();
  g.ellipse(x + 2 * scale, y + 3 * scale, 17 * scale, 7 * scale, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#d7c9a7";
  g.fillRect(x - 11 * scale, y - 18 * scale, 22 * scale, 18 * scale);

  g.fillStyle = "#984f42";
  g.beginPath();
  g.moveTo(x - 15 * scale, y - 17 * scale);
  g.lineTo(x, y - 30 * scale);
  g.lineTo(x + 15 * scale, y - 17 * scale);
  g.closePath();
  g.fill();

  g.fillStyle = "#503b31";
  g.fillRect(x - 3 * scale, y - 9 * scale, 6 * scale, 9 * scale);
}

function drawVillager(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  selected: boolean,
  time: number,
) {
  const walk = Math.sin(time / 110 + x) * scale * 1.2;

  // Blurred-looking ground shadow, drawn with a soft gradient.
  const groundShadow = g.createRadialGradient(
    x,
    y + 1 * scale,
    1 * scale,
    x,
    y + 1 * scale,
    11 * scale,
  );
  groundShadow.addColorStop(0, "rgba(7, 18, 13, .3)");
  groundShadow.addColorStop(1, "rgba(7, 18, 13, 0)");
  g.fillStyle = groundShadow;
  g.beginPath();
  g.ellipse(x, y + 1 * scale, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
  g.fill();

  if (selected) {
    g.strokeStyle = "rgba(255, 237, 175, .92)";
    g.lineWidth = 1.6 * scale;
    g.beginPath();
    g.ellipse(x, y + 1 * scale, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
    g.stroke();
  }

  // Legs.
  g.lineCap = "round";
  g.strokeStyle = "#49392e";
  g.lineWidth = 2.4 * scale;
  g.beginPath();
  g.moveTo(x - 2 * scale, y - 4 * scale);
  g.lineTo(x - 3 * scale + walk, y);
  g.moveTo(x + 2 * scale, y - 4 * scale);
  g.lineTo(x + 3 * scale - walk, y);
  g.stroke();

  // Shaded body.
  const body = g.createLinearGradient(
    x - 5 * scale,
    y - 17 * scale,
    x + 5 * scale,
    y - 5 * scale,
  );
  body.addColorStop(0, "#fff0c6");
  body.addColorStop(0.15, color);
  body.addColorStop(0.72, color);
  body.addColorStop(1, "#493e37");

  g.fillStyle = body;
  g.beginPath();
  g.roundRect(x - 4.2 * scale, y - 16 * scale, 8.4 * scale, 11 * scale, 3.5 * scale);
  g.fill();

  // Arm.
  g.strokeStyle = "#d6b38b";
  g.lineWidth = 1.8 * scale;
  g.beginPath();
  g.moveTo(x + 3.5 * scale, y - 13 * scale);
  g.lineTo(x + 5 * scale, y - 8 * scale + walk * 0.4);
  g.stroke();

  // Face and hair.
  const skin = g.createRadialGradient(
    x - 1.5 * scale,
    y - 20 * scale,
    0.5 * scale,
    x,
    y - 19 * scale,
    5 * scale,
  );
  skin.addColorStop(0, "#f6d8ae");
  skin.addColorStop(1, "#ad7958");

  g.fillStyle = skin;
  g.beginPath();
  g.arc(x, y - 19 * scale, 4 * scale, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = "#574438";
  g.beginPath();
  g.arc(x, y - 21 * scale, 4 * scale, Math.PI, Math.PI * 2);
  g.fill();

  // Rim light.
  g.strokeStyle = "rgba(255, 239, 198, .55)";
  g.lineWidth = 0.8 * scale;
  g.beginPath();
  g.moveTo(x - 3 * scale, y - 14 * scale);
  g.lineTo(x - 3 * scale, y - 8 * scale);
  g.stroke();
}

function drawCloud(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha: number,
) {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = "#e9f0e8";

  g.beginPath();
  g.ellipse(x, y, 26 * scale, 7 * scale, 0, 0, Math.PI * 2);
  g.ellipse(x - 12 * scale, y - 3 * scale, 12 * scale, 9 * scale, 0, 0, Math.PI * 2);
  g.ellipse(x + 2 * scale, y - 5 * scale, 15 * scale, 11 * scale, 0, 0, Math.PI * 2);
  g.ellipse(x + 16 * scale, y - 2 * scale, 12 * scale, 8 * scale, 0, 0, Math.PI * 2);
  g.fill();

  g.restore();
}

function drawParticles(g: CanvasRenderingContext2D, time: number) {
  for (let i = 0; i < 34; i++) {
    const x = (i * 137 + time * (0.008 + (i % 3) * 0.003)) % SIZE;
    const y = (i * 71 + Math.sin(time / 700 + i) * 9) % SIZE;
    const alpha = 0.12 + ((Math.sin(time / 400 + i) + 1) / 2) * 0.24;

    g.fillStyle = `rgba(244, 229, 174, ${alpha})`;
    g.beginPath();
    g.arc(x, y, i % 4 === 0 ? 1.5 : 0.8, 0, Math.PI * 2);
    g.fill();
  }
}

function drawBoat(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const bob = Math.sin(time / 500) * 2;

  g.save();
  g.translate(x, y + bob);
  g.fillStyle = "#714c35";
  g.beginPath();
  g.moveTo(-19, 0);
  g.lineTo(18, 0);
  g.lineTo(10, 8);
  g.lineTo(-12, 8);
  g.closePath();
  g.fill();

  g.strokeStyle = "#eee0bd";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -2);
  g.lineTo(0, -25);
  g.lineTo(13, -5);
  g.closePath();
  g.stroke();
  g.restore();
}

export default function WorldCanvas({ world }: { world: WorldState | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latestWorld = useRef(world);
  const camera = useRef<Camera>({ x: SIZE / 2, y: 150, zoom: 1.2 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const [selected, setSelected] = useState<number | null>(null);
  const [route, setRoute] = useState<Point[]>([]);
  const [unlocked, setUnlocked] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("solum-unlocked-regions") ?? '["forest"]');
    } catch {
      return ["forest"];
    }
  });

  latestWorld.current = world;

  useEffect(() => {
    localStorage.setItem("solum-unlocked-regions", JSON.stringify(unlocked));
  }, [unlocked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !g) return;

    let frame = 0;

    const render = (time: number) => {
      frame = requestAnimationFrame(render);
      const w = latestWorld.current;
      if (!w) return;

      g.clearRect(0, 0, SIZE, SIZE);
      g.fillStyle = "#123f52";
      g.fillRect(0, 0, SIZE, SIZE);

      // Water glints.
      g.globalAlpha = 0.2;
      g.fillStyle = "#74c8ce";
      for (let i = 0; i < 26; i++) {
        const x = (i * 113 + time * 0.018) % SIZE;
        const y = (i * 67) % SIZE;
        g.fillRect(x, y, 13, 2);
      }
      g.globalAlpha = 1;

      const cam = camera.current;

      // Isometric tile island.
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          const p = project(x, y, cam);
          const outside = Math.hypot((x - 10) / 9.6, (y - 10) / 8.4) > 1;

          diamond(
            g,
            p.x,
            p.y,
            TILE_W * cam.zoom + 1,
            TILE_H * cam.zoom + 1,
            outside ? "#1a5264" : tileColor(x, y, w.season),
          );

          if (!outside) {
            g.strokeStyle = "rgba(24, 48, 37, .13)";
            g.lineWidth = 0.6;
            g.beginPath();
            g.moveTo(p.x, p.y - TILE_H * cam.zoom / 2);
            g.lineTo(p.x + TILE_W * cam.zoom / 2, p.y);
            g.lineTo(p.x, p.y + TILE_H * cam.zoom / 2);
            g.lineTo(p.x - TILE_W * cam.zoom / 2, p.y);
            g.closePath();
            g.stroke();
          }
        }
      }

      // Locked regions.
      for (const region of REGIONS) {
        if (unlocked.includes(region.id)) continue;
        const [x1, y1, x2, y2] = region.bounds;
        const center = project((x1 + x2) / 2, (y1 + y2) / 2, cam);

        g.fillStyle = "rgba(16, 24, 32, .48)";
        g.beginPath();
        g.ellipse(center.x, center.y, 54 * cam.zoom, 25 * cam.zoom, 0, 0, Math.PI * 2);
        g.fill();

        g.font = `${18 * cam.zoom}px system-ui`;
        g.textAlign = "center";
        g.fillText("🔒", center.x, center.y + 6);
      }

      // Forest.
      if (unlocked.includes("forest")) {
        for (let i = 0; i < 14; i++) {
          const x = 3 + (i * 3) % 6;
          const y = 3 + Math.floor(i / 5) * 2 + (i % 2);
          const p = project(x, y, cam);
          drawTree(g, p.x, p.y, cam.zoom);
        }
      }

      // Highland rocks.
      if (unlocked.includes("highlands")) {
        for (let i = 0; i < 7; i++) {
          const p = project(14 + (i % 3), 4 + Math.floor(i / 3) * 2, cam);
          g.fillStyle = i % 2 ? "#7e8582" : "#98958a";
          g.beginPath();
          g.ellipse(p.x, p.y - 7 * cam.zoom, 12 * cam.zoom, 8 * cam.zoom, -0.3, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Farm rows.
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          const p = project(5 + col * 0.45, 13 + row * 0.45, cam);
          diamond(g, p.x, p.y, 14 * cam.zoom, 7 * cam.zoom, "#795735");

          g.fillStyle = w.season === "winter" ? "#9f9b81" : "#a8b959";
          g.beginPath();
          g.arc(p.x, p.y - 3 * cam.zoom, 2.2 * cam.zoom, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Paths, square, and village buildings.
      for (let i = 0; i < 8; i++) {
        const p = project(8 + i * 0.45, 10, cam);
        diamond(g, p.x, p.y, 12 * cam.zoom, 6 * cam.zoom, "#c8b17b");
      }

      const square = project(10, 10, cam);
      diamond(g, square.x, square.y, 72 * cam.zoom, 38 * cam.zoom, "#b49a6e");

      for (let i = 0; i < Math.max(2, w.houses); i++) {
        const p = project(8.5 + (i % 3) * 1.5, 8.5 + Math.floor(i / 3) * 1.2, cam);
        drawHouse(g, p.x, p.y, cam.zoom);
      }

      // Harbor dock and boat.
      if (unlocked.includes("harbor")) {
        const dock = project(16, 15, cam);
        g.fillStyle = "#836342";
        g.fillRect(dock.x - 27 * cam.zoom, dock.y - 2 * cam.zoom, 54 * cam.zoom, 7 * cam.zoom);
        drawBoat(g, dock.x + 38 * cam.zoom, dock.y + 9 * cam.zoom, time);
      }

      // A* route preview.
      if (route.length > 1) {
        g.strokeStyle = "#f7e69a";
        g.lineWidth = 3 * cam.zoom;
        g.setLineDash([5 * cam.zoom, 4 * cam.zoom]);
        g.beginPath();

        route.forEach((tile, index) => {
          const p = project(tile.x, tile.y, cam);
          if (index === 0) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        });

        g.stroke();
        g.setLineDash([]);
      }

      // Draw villagers back-to-front to suggest depth.
      const orderedVillagers = [...w.npcs].sort(
        (a, b) => a.x + a.y - (b.x + b.y),
      );

      for (const npc of orderedVillagers) {
        const gx = clamp(Math.round(npc.x / 5), 0, GRID - 1);
        const gy = clamp(Math.round(npc.y / 5), 0, GRID - 1);
        const p = project(gx, gy, cam);

        drawVillager(
          g,
          p.x,
          p.y,
          cam.zoom,
          JOB_COLORS[npc.occupation] ?? "#f4f1e8",
          selected === npc.id,
          time,
        );
      }

      // Slowly drifting clouds and floating particles.
      for (let i = 0; i < 5; i++) {
        const x = (i * 190 + time * 0.012) % (SIZE + 100) - 50;
        const y = 82 + (i % 3) * 55;
        drawCloud(g, x, y, 0.75 + (i % 2) * 0.2, 0.12);
      }
      drawParticles(g, time);

      // Day/night tint.
      const hour = w.hour + w.minute / 60;
      const night = hour < 6 || hour >= 20;

      if (night) {
        const strength = hour < 6 ? 0.4 : Math.min(0.48, ((hour - 19) / 5) * 0.48);
        g.fillStyle = `rgba(12, 20, 53, ${strength})`;
        g.fillRect(0, 0, SIZE, SIZE);
      }

      // Rain.
      if (w.weather === "rain" || w.weather === "storm") {
        g.strokeStyle = "rgba(196, 224, 255, .45)";
        g.lineWidth = 1;

        for (let i = 0; i < 90; i++) {
          const x = (i * 79 + time * 0.12) % SIZE;
          const y = (i * 47 + time * 0.45) % SIZE;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - 3, y + 8);
          g.stroke();
        }
      }
    };

    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [route, selected, unlocked]);

  function canvasPoint(event: React.MouseEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();

    return {
      x: ((event.clientX - rect.left) / rect.width) * SIZE,
      y: ((event.clientY - rect.top) / rect.height) * SIZE,
    };
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return;

    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;

    if (Math.abs(dx) + Math.abs(dy) > 2) drag.current.moved = true;

    camera.current.x += dx * (SIZE / event.currentTarget.clientWidth);
    camera.current.y += dy * (SIZE / event.currentTarget.clientHeight);

    drag.current.x = event.clientX;
    drag.current.y = event.clientY;
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const wasDrag = drag.current?.moved ?? false;
    drag.current = null;

    if (wasDrag || !world) return;

    const point = canvasPoint(event);
    const cam = camera.current;

    const npc = world.npcs.find((person) => {
      const p = project(
        clamp(Math.round(person.x / 5), 0, GRID - 1),
        clamp(Math.round(person.y / 5), 0, GRID - 1),
        cam,
      );

      return Math.hypot(point.x - p.x, point.y - (p.y - 5 * cam.zoom)) < 18 * cam.zoom;
    });

    if (npc) {
      setSelected(npc.id);
      return;
    }

    const worldX = (point.x - cam.x) / (TILE_W * 0.5 * cam.zoom);
    const worldY = (point.y - cam.y) / (TILE_H * 0.5 * cam.zoom);
    const tileX = clamp(Math.round((worldX + worldY) / 2), 0, GRID - 1);
    const tileY = clamp(Math.round((worldY - worldX) / 2), 0, GRID - 1);

    setRoute(findPath({ x: 10, y: 10 }, { x: tileX, y: tileY }));
    setSelected(null);
  }

  function handleWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    camera.current.zoom = clamp(
      camera.current.zoom * (event.deltaY < 0 ? 1.08 : 0.92),
      0.65,
      2.1,
    );
  }

  function unlock(region: Region) {
    if (!world || unlocked.includes(region.id)) return;

    if (
      world.resources.wood < region.cost.wood ||
      world.resources.stone < region.cost.stone
    ) {
      return;
    }

    setUnlocked((current) => [...current, region.id]);
  }

  const npc = world?.npcs.find((person) => person.id === selected);

  return (
    <div className="world-layout">
      <section className="world-stage">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          aria-label="Island map. Drag to pan, scroll to zoom, click a tile to preview a route."
        />

        {world && (
          <div className="world-hud">
            <strong>Day {world.day}</strong>
            <span>
              {String(world.hour).padStart(2, "0")}:
              {String(world.minute).padStart(2, "0")}
            </span>
            <span>{world.season} · {world.weather}</span>
            <span>Villagers {world.population} · Homes {world.houses}</span>
            <span>
              Wood {Math.floor(world.resources.wood)} · Stone{" "}
              {Math.floor(world.resources.stone)}
            </span>
          </div>
        )}

        <div className="map-tip">Drag to pan · Scroll to zoom · Click a tile for a route</div>
      </section>

      <aside className="world-sidebar">
        <section className="world-card">
          <h2>Regions</h2>

          {REGIONS.map((region) => {
            const isUnlocked = unlocked.includes(region.id);
            const canAfford =
              !!world &&
              world.resources.wood >= region.cost.wood &&
              world.resources.stone >= region.cost.stone;

            return (
              <div className="region-row" key={region.id}>
                <div>
                  <strong>{region.name}</strong>
                  <small>
                    {isUnlocked
                      ? "Open"
                      : `Unlock · ${region.cost.wood} wood · ${region.cost.stone} stone`}
                  </small>
                </div>

                <button
                  disabled={isUnlocked || !canAfford}
                  onClick={() => unlock(region)}
                >
                  {isUnlocked ? "Open" : "Unlock"}
                </button>
              </div>
            );
          })}
        </section>

        <section className="world-card">
          <h2>{npc ? npc.name : "Villagers"}</h2>

          {npc ? (
            <>
              <p>{npc.occupation} · age {npc.age}</p>
              <p className="action-label">{npc.action}</p>

              {(["health", "hunger", "energy"] as const).map((key) => (
                <label className="stat-row" key={key}>
                  <span>{key}</span>
                  <progress max={100} value={npc[key]} />
                </label>
              ))}

              <button className="quiet-button" onClick={() => setSelected(null)}>
                Close villager
              </button>
            </>
          ) : (
            <p>Click a villager to see what they’re doing.</p>
          )}
        </section>

        <section className="world-card">
          <h2>Recent events</h2>
          {world?.events.slice(-5).reverse().map((event, index) => (
            <p className="event-line" key={`${event}-${index}`}>
              {event}
            </p>
          ))}
        </section>
      </aside>
    </div>
  );
}