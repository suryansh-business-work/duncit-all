import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { makeVenue, putOnPlan, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import {
  mayConnectTo,
  mayUseMcpAnywhere,
  mayUseMcpFor,
  studioLockFor,
  studioLockMessage,
  studioOfResource,
  studioRefusalFor,
} from '../../auth/studio-access';
import { findStudioEndpoint, type StudioEndpoint } from '../../catalog/endpoints';

/**
 * Self-serve MCP for partners: a partner without an MCP role may connect an AI
 * app to their own studio's connector and nothing else, and Venue Studio also
 * needs the `venue_smart_mcp` switch on and a venue of theirs on a plan that
 * includes it. Runs against the real venue and plan collections.
 */

const BASE = 'https://mcp.test.duncit.com';
const url = (key: string) => `${BASE}/${key}/mcp`;

function studio(key: string): StudioEndpoint {
  const found = findStudioEndpoint(key);
  if (!found) throw new Error(`no studio ${key}`);
  return found;
}

const person = (roles: string[], id = new Types.ObjectId().toHexString()): AuthUser => ({ id, email: `${id}@duncit.com`, roles });

beforeEach(async () => {
  await setVenueSmartFlags(true, [VENUE_SMART_FLAG.MCP]);
});

describe('studioOfResource', () => {
  it('names the studio a token resource is for, trailing slash or not', () => {
    expect(studioOfResource(url('venue-studio'))?.key).toBe('venue-studio');
    expect(studioOfResource(`${url('brand-studio')}/`)?.key).toBe('brand-studio');
  });

  it.each([`${BASE}/mcp`, url('pods'), url('partners'), url('app'), `${BASE}/venue-studio/mcp/extra`, 'not a url'])('is undefined for %s', (resource) => {
    expect(studioOfResource(resource)).toBeUndefined();
  });
});

describe('mayUseMcpFor — who may hold a connection for a resource', () => {
  it('lets an MCP role hold any resource, the gateway included', () => {
    expect(mayUseMcpFor(['MCP_USER'], `${BASE}/mcp`)).toBe(true);
    expect(mayUseMcpFor(['MCP_USER'], url('host-studio'))).toBe(true);
  });

  it('lets a partner without an MCP role hold only their own studio', () => {
    expect(mayUseMcpFor(['HOST'], url('host-studio'))).toBe(true);
    expect(mayUseMcpFor(['CLUB_ADMIN'], url('club-studio'))).toBe(true);
    expect(mayUseMcpFor(['ECOMM_MANAGER'], url('brand-studio'))).toBe(true);
    expect(mayUseMcpFor(['VENUE_OWNER'], url('venue-studio'))).toBe(true);
  });

  it.each([`${BASE}/mcp`, url('pods'), url('partners'), url('app'), url('venue-studio')])('refuses a host on %s', (resource) => {
    expect(mayUseMcpFor(['HOST'], resource)).toBe(false);
  });

  it('refuses a plain member everywhere', () => {
    expect(mayUseMcpFor(['USER'], url('host-studio'))).toBe(false);
    expect(mayUseMcpFor([], url('venue-studio'))).toBe(false);
  });
});

describe('mayUseMcpAnywhere', () => {
  it.each([['MCP_USER'], ['SUPER_ADMIN'], ['HOST'], ['VENUE_OWNER'], ['CLUB_ADMIN'], ['ECOMM_MANAGER']])('is true for %s', (role) => {
    expect(mayUseMcpAnywhere([role])).toBe(true);
  });

  it.each([[[]], [['USER']], [['FINANCE_MANAGER']]])('is false for %j', (roles) => {
    expect(mayUseMcpAnywhere(roles)).toBe(false);
  });
});

describe('studioLockFor', () => {
  it('locks a studio the person is not that partner for', async () => {
    expect(await studioLockFor(studio('venue-studio'), person(['HOST']))).toBe('NO_ROLE');
    expect(await studioLockFor(studio('host-studio'), person(['MCP_USER']))).toBe('NO_ROLE');
  });

  it('opens a studio with no plan switch to its partner, whatever the venue switch says', async () => {
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.MCP]);
    expect(await studioLockFor(studio('host-studio'), person(['HOST']))).toBeNull();
    expect(await studioLockFor(studio('club-studio'), person(['CLUB_ADMIN']))).toBeNull();
    expect(await studioLockFor(studio('brand-studio'), person(['ECOMM_MANAGER']))).toBeNull();
  });

  it('opens Venue Studio to an owner with an AI Smart Plus venue among several', async () => {
    const plus = await makeVenue('Brew Lab', 'AI_SMART_PLUS');
    await VenueModel.create({
      owner_user_id: new Types.ObjectId(plus.ownerId),
      venue_name: 'Second Café',
      status: 'APPROVED',
      is_active: true,
      address_line1: '1 Park Rd',
      locality: 'Gomti Nagar',
      city: 'Lucknow',
    });
    expect(await studioLockFor(studio('venue-studio'), person(['VENUE_OWNER'], plus.ownerId))).toBeNull();
  });

  it('locks Venue Studio by the switch first, even for an owner on the plan', async () => {
    const plus = await makeVenue('Brew Lab', 'AI_SMART_PLUS');
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.MCP]);
    expect(await studioLockFor(studio('venue-studio'), person(['VENUE_OWNER'], plus.ownerId))).toBe('FLAG');
  });

  it('locks Venue Studio by plan for an owner with no venue, a Smart venue or an ended plan', async () => {
    expect(await studioLockFor(studio('venue-studio'), person(['VENUE_OWNER']))).toBe('PLAN');
    const smart = await makeVenue('Smart Café', 'SMART');
    expect(await studioLockFor(studio('venue-studio'), person(['VENUE_OWNER'], smart.ownerId))).toBe('PLAN');
    const ended = await makeVenue('Ended Café', 'AI_SMART_PLUS');
    await putOnPlan(ended.venueId, 'AI_SMART_PLUS', -1);
    expect(await studioLockFor(studio('venue-studio'), person(['VENUE_OWNER'], ended.ownerId))).toBe('PLAN');
  });

  it('never locks a super admin, switch off and no venue', async () => {
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.MCP]);
    expect(await studioLockFor(studio('venue-studio'), person(['SUPER_ADMIN']))).toBeNull();
  });
});

describe('mayConnectTo', () => {
  it('lets an MCP user connect a console connector with no studio check', async () => {
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.MCP]);
    expect(await mayConnectTo(person(['MCP_USER']), url('pods'))).toBe(true);
  });

  it('lets a partner connect their own open studio, and nothing else', async () => {
    const host = person(['HOST']);
    expect(await mayConnectTo(host, url('host-studio'))).toBe(true);
    expect(await mayConnectTo(host, url('pods'))).toBe(false);
    expect(await mayConnectTo(host, `${BASE}/mcp`)).toBe(false);
  });

  it('applies the Venue Studio plan to an MCP user too, who holds the role but not the plan', async () => {
    expect(await mayConnectTo(person(['MCP_USER', 'VENUE_OWNER']), url('venue-studio'))).toBe(false);
    const plus = await makeVenue();
    expect(await mayConnectTo(person(['VENUE_OWNER'], plus.ownerId), url('venue-studio'))).toBe(true);
  });
});

describe('studioRefusalFor and studioLockMessage', () => {
  it('is null for a connector that is not a studio, and for an open studio', async () => {
    expect(await studioRefusalFor('pods', person(['MCP_USER']))).toBeNull();
    expect(await studioRefusalFor('host-studio', person(['HOST']))).toBeNull();
  });

  it('says why a studio is locked, by its name', async () => {
    expect(await studioRefusalFor('club-studio', person(['HOST']))).toBe('Your account has no access to Club Admin Studio.');
    expect(await studioRefusalFor('venue-studio', person(['VENUE_OWNER']))).toBe('Connecting an AI app to Venue Studio needs a venue you own on a plan that includes it.');
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.MCP]);
    expect(await studioRefusalFor('venue-studio', person(['VENUE_OWNER']))).toBe('Venue Studio cannot be connected to an AI app right now.');
  });

  it('words each lock', () => {
    expect(studioLockMessage(studio('brand-studio'), 'NO_ROLE')).toBe('Your account has no access to Brand Studio.');
    expect(studioLockMessage(studio('brand-studio'), 'FLAG')).toBe('Brand Studio cannot be connected to an AI app right now.');
    expect(studioLockMessage(studio('venue-studio'), 'PLAN')).toBe('Connecting an AI app to Venue Studio needs a venue you own on a plan that includes it.');
  });
});
