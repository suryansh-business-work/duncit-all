import { WwebjsContacts } from './wwebjs-contacts';
import { localGroupDetail } from './wwebjs-groups';
import type { WwebjsEngineHost } from './wwebjs-host';
import type { GroupChat } from '../types/whatsapp-web-js.types';

// Duncit: the member and business details the CRM Lead Generator reads off the group and contact lists.

const groupChat = (partial: Record<string, unknown>): GroupChat => partial as unknown as GroupChat;

describe('localGroupDetail', () => {
  it('maps members, keeps admin flags and drops a member whose id cannot be read', () => {
    const detail = localGroupDetail(
      groupChat({
        participants: [
          { id: { _serialized: '919876543210@c.us', user: '919876543210' }, isAdmin: true, isSuperAdmin: false },
          { id: { _serialized: '220000000000001@lid', user: '220000000000001' }, isAdmin: false, isSuperAdmin: false },
          { id: {}, isAdmin: false, isSuperAdmin: false },
        ],
        description: 'Runners of Gomti Nagar',
        groupMetadata: { announce: true, creation: 1_760_000_000 },
      }),
    );

    expect(detail).toEqual({
      participants: [
        { id: '919876543210@c.us', number: '919876543210', name: undefined, isAdmin: true, isSuperAdmin: false },
        { id: '220000000000001@lid', number: '220000000000001', name: undefined, isAdmin: false, isSuperAdmin: false },
      ],
      announce: true,
      description: 'Runners of Gomti Nagar',
      createdAt: 1_760_000_000,
    });
  });

  it('answers an empty member list for a group whose metadata is not loaded', () => {
    expect(localGroupDetail(groupChat({}))).toEqual({
      participants: [],
      announce: false,
      description: undefined,
      createdAt: undefined,
    });
  });
});

describe('WwebjsContacts business details', () => {
  const read = async (rows: unknown[]) => {
    const host = {
      ensureReady: () => undefined,
      getClient: () => ({ pupPage: { evaluate: () => Promise.resolve({ rows, failed: 0 }) } }),
      isPageTransportError: () => false,
      logger: { warn: () => undefined, error: () => undefined },
    } as unknown as WwebjsEngineHost;
    return new WwebjsContacts(host).getContacts();
  };
  const row = (extra: Record<string, unknown> = {}) => ({
    id: { _serialized: '919876543210@c.us' },
    number: '919876543210',
    isMyContact: false,
    isBlocked: false,
    ...extra,
  });

  it('carries the business flag, the verified name and the short name', async () => {
    const [contact] = await read([row({ isBusiness: true, verifiedName: 'Cafe Mocha', shortName: 'Mocha' })]);
    expect(contact).toMatchObject({ isBusiness: true, verifiedName: 'Cafe Mocha', shortName: 'Mocha' });
  });

  it('adds nothing to a personal contact', async () => {
    const [contact] = await read([row({ isBusiness: false, verifiedName: '', shortName: undefined })]);
    expect(contact).not.toHaveProperty('isBusiness');
    expect(contact).not.toHaveProperty('verifiedName');
    expect(contact).not.toHaveProperty('shortName');
  });

  it('keeps business details only one of two merged copies holds', async () => {
    const contacts = await read([row(), row({ isBusiness: true, verifiedName: 'Cafe Mocha' })]);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ isBusiness: true, verifiedName: 'Cafe Mocha' });
  });
});
