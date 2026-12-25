import { describe, expect, it } from 'vitest';
import { loginRoutes } from '../../src/http/loginRoutes.ts';
import { LoginMonitor, type LoginStatus } from '../../src/login.ts';
import { serve } from '../helpers/server.ts';

async function worker() {
  const monitor = new LoginMonitor({ probe: async () => ({ url: 'https://myaccount.google.com/', text: '' }), busy: () => false, now: () => 0 });
  return serve(loginRoutes(monitor));
}

describe('the sign-in routes', () => {
  it('answers what is known, and looks again when asked', async () => {
    const { json } = await worker();
    expect((await json<LoginStatus>('/login')).body).toEqual({ state: 'UNKNOWN', checked_at: null });
    expect((await json<LoginStatus>('/login/check', { method: 'POST' })).body.state).toBe('SIGNED_IN');
    expect((await json<LoginStatus>('/login')).body.state).toBe('SIGNED_IN');
  });

  it('answers 401 without the secret', async () => {
    const { base } = await worker();
    expect((await fetch(`${base}/login`)).status).toBe(401);
    expect((await fetch(`${base}/login/check`, { method: 'POST' })).status).toBe(401);
  });
});
