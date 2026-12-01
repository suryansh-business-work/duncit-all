import { SessionController } from './session.controller';
import { SessionService } from './session.service';
import type { AuditService } from '../audit/audit.service';
import { ChatScopeService } from '../auth/chat-scope.service';
import type { ApiKey } from '../auth/entities/api-key.entity';

// Duncit: GET /sessions/:sessionId/groups?participants=true, which the CRM Lead Generator reads every group's
// members with in one call.

describe('SessionService.listGroups', () => {
  const member = { id: '919876543210@c.us', number: '919876543210', isAdmin: true, isSuperAdmin: false };
  const full = {
    id: '1@g.us',
    name: 'Runners',
    linkedParentJID: '777@g.us',
    participants: [member],
    participantsCount: 1,
    isAdmin: true,
    announce: true,
    description: 'Morning runs',
    createdAt: 1_760_000_000,
  };
  const serviceWith = (rows: unknown[]) => {
    const getGroups = jest.fn().mockResolvedValue(rows);
    const service = Object.create(SessionService.prototype, {
      findOne: { value: jest.fn().mockResolvedValue({}) },
      engines: { value: { require: () => ({ getGroups }) } },
    }) as SessionService;
    return { service, getGroups };
  };

  it('answers the plain list by default, whatever the engine holds', async () => {
    const { service, getGroups } = serviceWith([full]);
    await expect(service.listGroups('s1')).resolves.toEqual([
      { id: '1@g.us', name: 'Runners', linkedParentJID: '777@g.us' },
    ]);
    expect(getGroups).toHaveBeenCalledWith();
  });

  it('adds the members and settings when they are asked for', async () => {
    const { service, getGroups } = serviceWith([full]);
    await expect(service.listGroups('s1', { participants: true })).resolves.toEqual([full]);
    expect(getGroups).toHaveBeenCalledWith({ participants: true });
  });

  it('answers no members for an engine that holds none', async () => {
    const { service } = serviceWith([{ id: '2@g.us', name: 'Quiet' }]);
    const [group] = await service.listGroups('s1', { participants: true });
    expect(group.participants).toEqual([]);
  });
});

describe('GET .../groups', () => {
  const ask = async (participants?: string) => {
    const listGroups = jest.fn().mockResolvedValue([{ id: '1@g.us', name: 'Runners' }]);
    const controller = new SessionController(
      { listGroups } as unknown as SessionService,
      { logInfo: jest.fn() } as unknown as AuditService,
      new ChatScopeService(),
    );
    const out = await controller.getGroups('s1', { allowedChats: null } as ApiKey, undefined, undefined, participants);
    return { out, listGroups };
  };

  it('asks for members only when the query says true', async () => {
    const plain = await ask();
    expect(plain.listGroups).toHaveBeenCalledWith('s1');
    const other = await ask('yes');
    expect(other.listGroups).toHaveBeenCalledWith('s1');
    const full = await ask('true');
    expect(full.listGroups).toHaveBeenCalledWith('s1', { participants: true });
    expect(full.out).toEqual([{ id: '1@g.us', name: 'Runners' }]);
  });
});
