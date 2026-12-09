// One tower's detailed build: the building generator's walkable version plus the interior partition walls.
import { buildFull } from '../vendor/building-generator/city/builder.js';
import { makeRooms } from './rooms.js';
import { decay } from './decay.js';

export function buildTower(lot) {
  const full = buildFull(lot.config);
  const rooms = makeRooms(full.plan, { skipGround: Boolean(lot.hq) });
  if (rooms) {
    // abandoned interiors: leaf drifts, shelving, counters, broken ceilings with ivy hanging through
    const props = decay(full.plan, rooms.rooms);
    full.meshes.push(rooms.mesh);
    if (props.mesh) full.meshes.push(props.mesh);
    full.vines = props.vines;
    const merged = new Float32Array(full.collision.length + rooms.tris.length + props.tris.length);
    merged.set(full.collision);
    merged.set(rooms.tris, full.collision.length);
    merged.set(props.tris, full.collision.length + rooms.tris.length);
    full.collision = merged;
  }
  return full;
}
