import { useEffect, useRef, useState } from "react";
import type { WorldState } from "../types/world";

const SIZE = 700;
const S = SIZE / 100; // world units to pixels
const COLORS: Record<string, string> = {
  Farmer: "#f4c95d", Fisher: "#5ec8e5", Lumberjack: "#c98b55", Miner: "#b9bec6",
  Builder: "#f28c52", Craftsman: "#c792ea", Merchant: "#7ee08a",
};
const OTHER = "#f5f1e8";
const GRASS: Record<string, string> = {
  spring: "#3f7d46", summer: "#5c7f38", autumn: "#87693a", winter: "#a9bcc0",
};
const CROP: Record<string, string> = {
  spring: "#8fd16a", summer: "#d6d45a", autumn: "#e6a93c", winter: "#8d8173",
};

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

function circle(g: Ctx, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function triangle(g: Ctx, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.lineTo(x, y - h);
  g.lineTo(x + w / 2, y);
  g.fill();
}

function island(g: Ctx, grow: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (let a = 0; a <= Math.PI * 2; a += 0.05) {
    const r = 315 + grow + Math.sin(a * 5) * 10 + Math.sin(a * 3 + 1) * 8;
    g.lineTo(350 + Math.cos(a) * r, 350 + Math.sin(a) * r);
  }
  g.fill();
}

function scenery(g: Ctx, world: WorldState, t: number) {
  g.fillStyle = "#123f52";
  g.fillRect(0, 0, SIZE, SIZE);
  island(g, 16 + Math.sin(t / 700) * 3, "#2b6c7d"); // surf
  island(g, 7, "#d8c48f"); // beach
  island(g, -10, GRASS[world.season] ?? GRASS.spring);

  for (let i = 0; i < 38; i++) { // forest
    const a = i * 2.4, r = Math.sqrt(i) * 11;
    const x = 175 + Math.cos(a) * r, y = 189 + Math.sin(a) * r;
    triangle(g, x, y + 8, 18, 26, world.season === "winter" ? "#4d6b62" : "#1f4f2e");
  }
  for (const [x, y, w] of [[490, 195, 90], [550, 200, 100], [520, 170, 80]]) {
    triangle(g, x, y, w, w * 0.7, "#6f747c");
    triangle(g, x, y - w * 0.48, w * 0.31, w * 0.22, "#e8eef0");
  }
  for (let row = 0; row < 6; row++) { // farm
    g.fillStyle = "#6b4a2f";
    g.fillRect(146, 418 + row * 16, 100, 11);
    for (let i = 0; i < 10; i++) {
      circle(g, 151 + i * 10, 423 + row * 16, 3, CROP[world.season] ?? CROP.spring);
    }
  }
  g.fillStyle = "#8a6440"; // dock
  g.fillRect(590, 512, 85, 14);
  g.fillRect(660, 500, 14, 38);

  circle(g, 350, 364, 55, "#b59a6a"); // village square
  circle(g, 350, 364, 8 + Math.sin(t / 120) * 2, "#ff9d3b"); // campfire
  for (let i = 0; i < world.houses; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = 350 + Math.cos(a) * 82, y = 364 + Math.sin(a) * 82;
    g.fillStyle = "#e3d3b3";
    g.fillRect(x - 10, y - 6, 20, 15);
    triangle(g, x, y - 6, 26, 13, "#a4483a");
  }
}

function sky(g: Ctx, world: WorldState, t: number) {
  const hour = world.hour + world.minute / 60;
  const dark = Math.min(1, Math.max(0, hour < 12 ? (7 - hour) / 2 : (hour - 18) / 2));
  g.fillStyle = `rgba(5, 10, 40, ${dark * 0.55})`;
  g.fillRect(0, 0, SIZE, SIZE);
  if (dark > 0) {
    g.globalAlpha = dark * 0.35;
    circle(g, 350, 364, 45, "#ffb347");
    g.globalAlpha = 1;
  }
  if (world.weather === "fog") {
    g.fillStyle = "rgba(220, 230, 235, 0.3)";
    g.fillRect(0, 0, SIZE, SIZE);
  }
  if (world.weather === "rain" || world.weather === "storm") {
    g.strokeStyle = "rgba(180, 215, 255, 0.5)";
    g.beginPath();
    for (let i = 0; i < (world.weather === "storm" ? 260 : 120); i++) {
      const x = (i * 97) % SIZE, y = (i * 53 + t * 0.5) % SIZE;
      g.moveTo(x, y);
      g.lineTo(x - 3, y + 10);
    }
    g.stroke();
  }
}

export default function WorldCanvas({ world }: { world: WorldState | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(world);
  const shown = useRef(new Map<number, Point>());
  const [selected, setSelected] = useState<number | null>(null);
  latest.current = world;

  // one animation loop; villagers glide between server updates
  useEffect(() => {
    const g = canvasRef.current?.getContext("2d");
    if (!g) return;
    let frame = 0;
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      const w = latest.current;
      if (!w) return;
      scenery(g, w, t);
      for (const npc of w.npcs) {
        const p = shown.current.get(npc.id) ?? { x: npc.x, y: npc.y };
        p.x += (npc.x - p.x) * 0.08;
        p.y += (npc.y - p.y) * 0.08;
        shown.current.set(npc.id, p);
        const x = p.x * S, y = p.y * S;
        circle(g, x, y + 7, 6, "rgba(0,0,0,0.25)");
        if (npc.id === selected) circle(g, x, y, 12, "#ffffff");
        circle(g, x, y, 7, COLORS[npc.occupation] ?? OTHER);
      }
      sky(g, w, t);
      g.font = "bold 13px system-ui";
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      for (const [name, x, y] of [["Forest", 175, 116], ["Hills", 518, 92], ["Farm", 196, 535],
        ["Coast", 570, 565], ["Village", 350, 262]] as const) {
        g.fillText(name, x, y);
      }
      const chosen = w.npcs.find((n) => n.id === selected);
      const at = chosen && shown.current.get(chosen.id);
      if (chosen && at) g.fillText(chosen.name, at.x * S, at.y * S - 16);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 100;
    const y = ((e.clientY - box.top) / box.height) * 100;
    const near = world?.npcs
      .map((n) => ({ id: n.id, d: Math.hypot(n.x - x, n.y - y) }))
      .sort((a, b) => a.d - b.d)[0];
    setSelected(near && near.d < 3 ? near.id : null);
  }

  const npc = world?.npcs.find((n) => n.id === selected);

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
      <div className="stage-wrap">
        <canvas ref={canvasRef} width={SIZE} height={SIZE} onClick={handleClick}
          style={{ width: "min(700px, 95vw)", cursor: "pointer" }} />
        {world && (
          <div className="hud">
            Day {world.day}, {String(world.hour).padStart(2, "0")}:{String(world.minute).padStart(2, "0")}
            <br />{world.season}, {world.weather}
            <br />People {world.population} · Houses {world.houses}
            <br />Food {world.resources.food.toFixed(0)} · Wood {world.resources.wood.toFixed(0)} · Stone {world.resources.stone.toFixed(0)}
          </div>
        )}
      </div>

      <aside style={{ width: 240, fontSize: 13, lineHeight: 1.7 }}>
        {npc ? (
          <div>
            <strong>{npc.name}</strong>, {npc.age}, {npc.occupation}
            <div>{npc.action}</div>
            {(["health", "hunger", "energy"] as const).map((key) => (
              <label key={key} style={{ display: "flex", justifyContent: "space-between" }}>
                {key} <progress max={100} value={npc[key]} />
              </label>
            ))}
          </div>
        ) : (
          <p>Click a villager to inspect.</p>
        )}
        <p style={{ display: "flex", flexWrap: "wrap" }}>
          {[...Object.entries(COLORS), ["Other", OTHER]].map(([job, color]) => (
            <span key={job} style={{ marginRight: 10, whiteSpace: "nowrap" }}>
              <span style={{ color }}>●</span> {job}
            </span>
          ))}
        </p>
        <strong>Events</strong>
        {world?.events.slice(-6).reverse().map((event, i) => <div key={i}>{event}</div>)}
      </aside>
    </div>
  );
}