import { useEffect, useRef, useState } from "react";
import { createIsland, type Pick } from "../../three/island";
import type { WorldState } from "../types/world";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const post = (path: string) =>
  fetch(`${API}${path}`, { method: "POST" }).catch((e) => console.error(e));

export default function WorldCanvas({ world }: { world: WorldState | null }) {
  const host = useRef<HTMLDivElement>(null);
  const island = useRef<ReturnType<typeof createIsland> | null>(null);
  const [tool, setTool] = useState("inspect");
  const [selected, setSelected] = useState<number | null>(null);
  const [high, setHigh] = useState(true);
  const pick = useRef<(p: Pick) => void>(() => {});
  pick.current = ({ tile, npc }) => {
    if (tool === "inspect") setSelected(npc ?? null);
    else if (tile) post(`/build/${tile[0]}/${tile[1]}/${tool}`);
  };

  useEffect(() => {
    island.current = createIsland(host.current!, (p) => pick.current(p));
    return () => island.current?.dispose();
  }, []);
  useEffect(() => {
    if (world?.tiles) island.current?.update(world);
  }, [world]);
  useEffect(() => island.current?.setQuality(high), [high]);

  const npc = world?.npcs.find((n) => n.id === selected);
  const costText = (cost: Record<string, number>) =>
    Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(", ") || "free";

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
      <div className="stage-wrap" style={{ position: "relative" }}>
        <div ref={host} style={{ width: "min(900px, 95vw)", height: "70vh" }} />
        {world && (
          <div style={{ position: "absolute", top: 12, left: 12, padding: "8px 12px",
            borderRadius: 8, background: "rgba(0,0,0,0.55)", color: "#fff", fontSize: 13 }}>
            Day {world.day}, {String(world.hour).padStart(2, "0")}:{String(world.minute).padStart(2, "0")}
            <br />{world.season}, {world.weather}
            <br />People {world.population} · Houses {world.houses}
            <br />Food {world.resources.food.toFixed(0)} · Wood {world.resources.wood.toFixed(0)} · Stone {world.resources.stone.toFixed(0)}
          </div>
        )}
      </div>

      <aside style={{ width: 240, fontSize: 13, lineHeight: 1.7 }}>
        <button onClick={() => setHigh(!high)}>Quality: {high ? "High" : "Low"}</button>
        <p>Drag to move, scroll to zoom and tilt, right-drag to rotate.</p>
        <strong>Tools</strong>
        {["inspect", ...Object.keys(world?.build_costs ?? {})].map((name) => (
          <button key={name} onClick={() => setTool(name)}
            style={{ display: "block", width: "100%", fontWeight: tool === name ? 700 : 400 }}>
            {tool === name ? "▸ " : ""}{name}
            {name !== "inspect" && ` (${costText(world!.build_costs[name])})`}
          </button>
        ))}
        <strong>Regions</strong>
        {Object.entries(world?.region_costs ?? {}).map(([name, cost]) => (
          <button key={name} disabled={world!.unlocked.includes(name)}
            onClick={() => post(`/regions/${name}/unlock`)}
            style={{ display: "block", width: "100%" }}>
            {name}: {world!.unlocked.includes(name) ? "open" : costText(cost)}
          </button>
        ))}
        {npc && (
          <p><strong>{npc.name}</strong>, {npc.occupation}<br />{npc.action}<br />
            Hunger {npc.hunger.toFixed(0)} · Energy {npc.energy.toFixed(0)}</p>
        )}
        <strong>Events</strong>
        {world?.events.slice(-5).reverse().map((event, i) => <div key={i}>{event}</div>)}
      </aside>
    </div>
  );
}