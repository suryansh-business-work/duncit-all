import { consoleUrl, environmentUrl } from '../../portalMode.links';

const before = process.env.APP_ENV;
afterEach(() => {
  if (before === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = before;
});

describe('links between consoles', () => {
  it('stay on the registered address in production', () => {
    process.env.APP_ENV = 'production';
    expect(environmentUrl('https://crm.duncit.com/')).toBe('https://crm.duncit.com/');
    expect(consoleUrl('crm', '/leads/1')).toBe('https://crm.duncit.com/leads/1');
  });

  it('go to the staging address on staging', () => {
    process.env.APP_ENV = 'staging';
    expect(environmentUrl('https://crm.duncit.com/')).toBe('https://staging.crm.duncit.com/');
    expect(consoleUrl('crm', '/leads/1')).toBe('https://staging.crm.duncit.com/leads/1');
  });

  it('are left out for a console that is not registered', () => {
    expect(consoleUrl('ghost', '/x')).toBeNull();
  });
});
