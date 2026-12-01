import { renderSpecSchema, type RenderManager } from '../render/renderManager.ts';
import { readJson, type AppRequest, type Route } from './app.ts';
import { sendFile } from './files.ts';

/** Everything the API server may ask of a render. */
export function renderRoutes(manager: RenderManager): Route[] {
  const idOf = (request: AppRequest): string => String(request.params.id);
  return [
    { method: 'POST', path: '/renders', handler: async (request) => manager.start(await readJson(request, renderSpecSchema)) },
    { method: 'GET', path: '/renders/:id', handler: (request) => manager.get(idOf(request)).info },
    { method: 'POST', path: '/renders/:id/cancel', handler: (request) => manager.cancel(idOf(request)) },
    { method: 'GET', path: '/renders/:id/file', handler: (request) => sendFile(request.res, manager.get(idOf(request)).file, 'video/mp4') },
    { method: 'GET', path: '/renders/:id/poster', handler: (request) => sendFile(request.res, manager.get(idOf(request)).poster, 'image/jpeg') },
    {
      method: 'DELETE',
      path: '/renders/:id',
      handler: async (request) => {
        await manager.drop(idOf(request));
        return { deleted: true };
      },
    },
  ];
}
