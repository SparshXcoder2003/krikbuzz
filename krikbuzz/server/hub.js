import { WebSocketServer } from 'ws';
import { Ball } from './models.js';

const rooms = new Map();
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
export const watching = id => rooms.get(id)?.size > 0;
export function broadcast(id, msg) {
  for (const ws of rooms.get(id) ?? []) ws.queue ? ws.queue.push(msg) : send(ws, msg);
}
export function attach(server) {
  new WebSocketServer({ server, path: '/ws' }).on('connection', async (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams;
    const id = q.get('matchId') || 'demo', since = q.get('since');
    if (!rooms.has(id)) rooms.set(id, new Set());
    ws.queue = []; // hold live messages until the replay has gone out
    rooms.get(id).add(ws);
    ws.on('close', () => rooms.get(id).delete(ws));
    ws.on('error', () => {});
    let last = 0;
    if (since !== null) {
      const missed = await Ball.find({ matchId: id, seq: { $gt: Number(since) || 0 } }, '-_id').sort({ seq: 1 }).lean();
      for (const b of missed) { send(ws, { type: 'ball', ...b }); last = b.seq; }
    }
    for (const m of ws.queue) if (m.type !== 'ball' || m.seq > last) send(ws, m);
    ws.queue = null;
  });
}
