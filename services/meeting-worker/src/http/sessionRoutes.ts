import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { WorkerError } from '../errors.ts';
import type { SessionManager } from '../sessions/manager.ts';
import { sessionSpecSchema } from '../sessions/spec.ts';
import { Reply, readJson, type Route } from './app.ts';

const segmentIndex = (raw: string): number => {
  if (!/^\d{1,6}$/.test(raw)) throw new WorkerError('INVALID_SEGMENT', 'The segment index is not a number');
  return Number(raw);
};

export function sessionRoutes(manager: SessionManager): Route[] {
  return [
    {
      method: 'POST',
      path: '/sessions',
      handler: async (request) => {
        const session = await manager.create(await readJson(request, sessionSpecSchema));
        return new Reply(201, await session.view());
      },
    },
    { method: 'GET', path: '/sessions/:id', handler: ({ params }) => manager.get(String(params.id)).view() },
    {
      method: 'GET',
      path: '/sessions/:id/segments/:index',
      handler: async ({ params, res }) => {
        const segment = await manager.get(String(params.id)).segment(segmentIndex(String(params.index)));
        res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': segment.bytes, 'cache-control': 'no-store' });
        await pipeline(createReadStream(segment.file), res);
        return undefined;
      },
    },
    {
      method: 'DELETE',
      path: '/sessions/:id/segments/:index',
      handler: async ({ params }) => {
        await manager.get(String(params.id)).deleteSegment(segmentIndex(String(params.index)));
        return { deleted: true };
      },
    },
    { method: 'POST', path: '/sessions/:id/leave', handler: async ({ params }) => (await manager.leave(String(params.id))).view() },
    {
      method: 'DELETE',
      path: '/sessions/:id',
      handler: async ({ params }) => {
        await manager.remove(String(params.id));
        return { removed: true };
      },
    },
  ];
}
