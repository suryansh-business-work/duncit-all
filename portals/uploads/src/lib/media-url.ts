import type { MediaStore } from '@duncit/gql-types';

/**
 * Which store a freshly uploaded file landed in, read from its URL. The VPS
 * store serves every file from the API server's own origin under `/media/`
 * (`${serverUrl}/media/<storedName>`); everything else is an ImageKit URL.
 * The upload reply carries only the URL, and the API origin is the one this
 * console already talks to.
 */
export function storeOfUrl(url: string, graphqlUrl: string): MediaStore {
  try {
    const file = new URL(url);
    const api = new URL(graphqlUrl);
    return file.origin === api.origin && file.pathname.startsWith('/media/') ? 'VPS' : 'IMAGEKIT';
  } catch {
    return 'IMAGEKIT';
  }
}
