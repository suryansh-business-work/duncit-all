import { afterEach, describe, expect, it } from 'vitest';
import { appConfig } from '../../../config/app-config';
import { urlConfigs } from '../../../config/url-configs';
import { venueLiveServer } from '../venueLiveServer';

afterEach(() => localStorage.clear());

describe('where the live camera picture comes from', () => {
  it('is the console’s own server, without the GraphQL path', () => {
    expect(venueLiveServer.origin).toBe(new URL(urlConfigs.graphqlUrl).origin);
  });

  it('reads the owner’s sign-in each time, so signing out takes effect at once', () => {
    expect(venueLiveServer.token()).toBeNull();
    localStorage.setItem(appConfig.tokenKey, 'owner-token');
    expect(venueLiveServer.token()).toBe('owner-token');
  });
});
