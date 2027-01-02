export interface WorldNpc {
  id: number;
  name: string;
  occupation: string;
  age: number;
  x: number;
  y: number;
  health: number;
  hunger: number;
  energy: number;
  money: number;
  action: string;
  skills: Record<string, number>;
}

export interface WorldState {
  day: number;
  hour: number;
  minute: number;
  season: string;
  weather: string;
  houses: number;
  resources: Record<string, number>;
  population: number;
  npcs: WorldNpc[];
  events: string[];
  unlocked: string[];
  tiles: string[];
  build_costs: Record<string, Record<string, number>>;
  region_costs: Record<string, Record<string, number>>;
}