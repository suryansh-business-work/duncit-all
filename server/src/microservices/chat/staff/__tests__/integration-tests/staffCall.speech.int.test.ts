const enqueue = jest.fn();
jest.mock('@modules/ai/speech/job/speech.jobs', () => ({ enqueueTranscription: (...args: unknown[]) => enqueue(...args) }));

import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { speechIntegration } from '@modules/ai/speech/integration/speech.integrations';
import { StaffCallModel } from '../../staffCall.model';
import { staffChatService as svc } from '../../staffChat.service';
import { STAFF_CALL } from '../../staffCall.speech';
import { canReadJob } from '@modules/ai/speech/transcript/transcript.service';

const URL = 'https://ik.duncit.com/call-recordings/call.mp4';
const consent = { requested_by: 'me', granted_by: 'peer', granted_at: new Date('2026-12-01T10:00:00Z') };

const saved = (over: { consent?: typeof consent | null } = { consent }) =>
  svc.recordCall({ meId: 'me', peerId: 'peer', kind: 'AUDIO', outcome: 'ANSWERED', durationSeconds: 60, startedAt: new Date('2026-12-01T09:59:00Z'), ...over });

beforeEach(() => enqueue.mockReset().mockResolvedValue({}));

it('writes down who asked and who allowed it, and shows when', async () => {
  await saved();
  const [call] = await svc.calls('peer', 'me');
  expect(call.recording_consent_at).toBe('2026-12-01T10:00:00.000Z');
  const row = await StaffCallModel.findById(call.id).lean();
  expect(row?.recording_consent).toMatchObject({ requested_by: 'me', granted_by: 'peer' });
});

it('transcribes a recording the other person allowed', async () => {
  const id = await saved();
  await expect(svc.attachRecording('me', id, URL)).resolves.toBe(true);
  expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ integration: STAFF_CALL, source_id: id, requested_by: 'me', media: { kind: 'MEDIA_URL', value: URL } }));
});

it('keeps a recording nobody was asked about, and never transcribes it', async () => {
  const id = await saved({ consent: null });
  await svc.attachRecording('me', id, URL);
  expect(enqueue).not.toHaveBeenCalled();
  const [call] = await svc.calls('me', 'peer');
  expect(call).toMatchObject({ recording_url: URL, recording_consent_at: null });
});

it('does not transcribe a recording from the person who was only asked', async () => {
  const id = await saved();
  await svc.attachRecording('peer', id, URL);
  expect(enqueue).not.toHaveBeenCalled();
});

it('keeps the recording when the queue refuses it', async () => {
  enqueue.mockRejectedValue(new GraphQLError('No speech-to-text provider is available.'));
  const id = await saved();
  await expect(svc.attachRecording('me', id, URL)).resolves.toBe(true);
  expect((await svc.calls('me', 'peer'))[0].recording_url).toBe(URL);
});

it('does not hide a failure that is not a refusal', async () => {
  enqueue.mockRejectedValue(new Error('database is gone'));
  await expect(svc.attachRecording('me', await saved(), URL)).rejects.toThrow('database is gone');
});

it('is read by the two people on the call and nobody else', async () => {
  const id = await saved();
  const canRead = (userId: string, source = id) => speechIntegration(STAFF_CALL)?.canRead?.({ id: userId } as never, { source_id: source } as never);
  await expect(canRead('me')).resolves.toBe(true);
  await expect(canRead('peer')).resolves.toBe(true);
  await expect(canRead('somebody-else')).resolves.toBe(false);
  await expect(canRead('me', String(new Types.ObjectId()))).resolves.toBe(false);
  await expect(canRead('me', 'not-an-id')).resolves.toBe(false);
});

it('stays closed to a Super Admin who was not on the call, and open to one who was', async () => {
  const id = await saved();
  const job = { _id: new Types.ObjectId(), integration: STAFF_CALL, source_id: id, requested_by: 'me', media: { kind: 'MEDIA_URL', value: URL }, file_name: '' } as never;
  const admin = (userId: string) => canReadJob({ id: userId, roles: ['SUPER_ADMIN'] } as never, job);
  await expect(admin('an-admin')).resolves.toBe(false);
  await expect(admin('peer')).resolves.toBe(true);
  await expect(admin('me')).resolves.toBe(true);
});
