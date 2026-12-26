import type { Agent, Gap } from "@/types/domain";

interface Room {
  id: string;
  name: string;
  color: string;
  agents: Agent[];
}

/** Every pack has its own room. Agents who work alone share the studio. */
export function roomsOf(gaps: Gap[]): Room[] {
  const teams = gaps.filter((g) => g.agents.length > 1);
  const alone = gaps.filter((g) => g.agents.length === 1);
  const rooms: Room[] = teams.map((g) => ({ id: g.id, name: g.name, color: g.color, agents: g.agents }));
  if (alone.length)
    rooms.push({
      id: "studio",
      name: alone.length === 1 ? alone[0].name : "Studio",
      color: alone.length === 1 ? alone[0].color : "#7FA9D9",
      agents: alone.flatMap((g) => g.agents),
    });
  return rooms;
}
