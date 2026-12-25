/**
 * A meeting's recording: only whoever may read the meeting gets a link, every
 * link is written on the meeting, and the signed address serves all the stored
 * pieces in order as one WAV, whole or in ranges, against real files.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import type { AuthUser, GraphQLContext } from '@context';
import { notetakerResolvers } from '../../graphql/notetaker.resolver';
import { NotetakerMeetingModel } from '../../notetaker.model';
import { RECORDING_PATH, recordingToken, tokenSubject } from '../../notetaker.recording';
import { buildNotetakerRecordingRouter, byteRange, wavHeader } from '../../notetaker.recording.router';
import { createMeeting, OWNER, piece, reloadMeeting } from '../notetaker.fixtures';

const me: AuthUser = { id: String(OWNER), roles: ['AI_MANAGER'], email: 'ravi@duncit.com' };
const stranger: AuthUser = { id: String(new Types.ObjectId()), roles: ['MEMBER'], email: null };
const ctx = (who: AuthUser) => ({ user: who }) as unknown as GraphQLContext;
const open = (id: string, download = false, who = me) => notetakerResolvers.Mutation.openNotetakerRecording(null, { id, download }, ctx(who));
const has = notetakerResolvers.NotetakerMeeting.has_recording;

const app = express();
app.use(RECORDING_PATH, buildNotetakerRecordingRouter());

let dir = '';
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notetaker-rec-'));
  process.env.VPS_PRIVATE_DIR = dir;
  // Two pieces: a 44-byte header each, then the sound.
  fs.writeFileSync(path.join(dir, 'one.wav'), Buffer.concat([Buffer.alloc(44), Buffer.from('AAAA')]));
  fs.writeFileSync(path.join(dir, 'two.wav'), Buffer.concat([Buffer.alloc(44), Buffer.from('BBBBBB')]));
  fs.writeFileSync(path.join(dir, 'empty.wav'), Buffer.alloc(44));
});
afterAll(() => {
  delete process.env.VPS_PRIVATE_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await UserModel.collection.insertOne({ _id: OWNER, email: 'ravi@duncit.com', profile: { first_name: 'Ravi' } });
});

const recorded = () =>
  createMeeting({
    status: 'COMPLETED',
    segments: [
      piece(1, { file_id: 'vps-private:two.wav' }),
      piece(0, { file_id: 'vps-private:one.wav' }),
      piece(2, { file_id: 'vps-private:empty.wav' }),
      piece(3, { file_id: 'vps-private:missing.wav' }),
      piece(4),
    ],
  });

const binary = (test: request.Test) =>
  test.buffer(true).parse((res, done) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });
const pathOf = (url: string) => `${new URL(url).pathname}${new URL(url).search}`;

describe('asking for the recording', () => {
  it('hands the reader a signed link and writes who asked on the meeting', async () => {
    const meeting = await recorded();
    const played = await open(String(meeting._id));
    expect(played.url).toContain(`${RECORDING_PATH}/${String(meeting._id)}?token=`);
    expect(played.url).not.toContain('download=1');
    expect(new Date(played.expires_at).getTime()).toBeGreaterThan(Date.now() + 3 * 60 * 60_000);
    expect((await open(String(meeting._id), true)).url).toContain('&download=1');
    const events = (await reloadMeeting(meeting._id)).events.map((e) => [e.action, e.by]);
    expect(events).toEqual([
      ['RECORDING_PLAYED', 'Ravi'],
      ['RECORDING_DOWNLOADED', 'Ravi'],
    ]);
  });

  it('refuses a person who may not read the meeting, and a meeting with no audio left', async () => {
    const meeting = await recorded();
    await expect(open(String(meeting._id), false, stranger)).rejects.toMatchObject({ extensions: { code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) } });
    const bare = await createMeeting({ status: 'COMPLETED', segments: [piece(0)] });
    await expect(open(String(bare._id))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect((await reloadMeeting(meeting._id)).events).toEqual([]);
  });

  it('says whether there is audio, reading the followed meeting for a follower', async () => {
    const meeting = await recorded();
    expect(await has(meeting)).toBe(true);
    expect(await has({ segments: [], shared_from: meeting._id })).toBe(true);
    expect(await has({ segments: [], shared_from: new Types.ObjectId() })).toBe(false);
    expect(await has({ segments: [piece(0, { file_id: 'drive:1' })], shared_from: null })).toBe(false);
  });
});

describe('the signed address', () => {
  const link = async (download = false) => pathOf((await open(String((await recorded())._id), download)).url);

  it('serves every stored piece in order as one WAV', async () => {
    const res = await binary(request(app).get(await link()));
    expect(res.status).toBe(200);
    expect(res.headers).toMatchObject({ 'content-type': 'audio/wav', 'content-length': '54', 'accept-ranges': 'bytes', 'cache-control': 'private, no-store' });
    expect(res.headers['content-disposition']).toBeUndefined();
    const body = res.body as Buffer;
    expect(body.subarray(0, 44)).toEqual(wavHeader(10));
    expect(body.subarray(44).toString()).toBe('AAAABBBBBB');
  });

  it('downloads it as a file', async () => {
    const res = await binary(request(app).get(await link(true)));
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="?meeting-[a-f0-9]{24}\.wav"?$/);
  });

  it('answers byte ranges across the header and the pieces, so a player can seek', async () => {
    const url = await link();
    const middle = await binary(request(app).get(url).set('Range', 'bytes=46-49'));
    expect(middle.status).toBe(206);
    expect(middle.headers['content-range']).toBe('bytes 46-49/54');
    expect((middle.body as Buffer).toString()).toBe('AABB');
    const tail = await binary(request(app).get(url).set('Range', 'bytes=-3'));
    expect((tail.body as Buffer).toString()).toBe('BBB');
    const head = await binary(request(app).get(url).set('Range', 'bytes=0-3'));
    expect((head.body as Buffer).toString()).toBe('RIFF');
    const out = await request(app).get(url).set('Range', 'bytes=54-');
    expect(out.status).toBe(416);
    expect(out.headers['content-range']).toBe('bytes */54');
  });

  it('answers the same 404 for no token, a forged one, another meeting’s, the wrong mode and audio now deleted', async () => {
    const meeting = await recorded();
    const id = String(meeting._id);
    const base = `${RECORDING_PATH}/${id}`;
    const token = recordingToken.sign(tokenSubject(id, false));
    const bad = [base, `${base}?token=nope`, `${base}?token=${recordingToken.sign(tokenSubject(String(new Types.ObjectId()), false))}`, `${base}?token=${token}&download=1`, `${RECORDING_PATH}/abc?token=${recordingToken.sign(tokenSubject('abc', false))}`];
    for (const url of bad) expect((await request(app).get(url)).status).toBe(404);
    await NotetakerMeetingModel.updateOne({ _id: meeting._id }, { $set: { segments: [] } });
    expect((await request(app).get(`${base}?token=${token}`)).status).toBe(404);
    await NotetakerMeetingModel.deleteOne({ _id: meeting._id });
    expect((await request(app).get(`${base}?token=${token}`)).status).toBe(404);
  });

  it('drops the connection when a piece goes missing part-way, after the headers went out', async () => {
    const meeting = await createMeeting({ status: 'COMPLETED', segments: [piece(0, { file_id: 'vps-private:gone.wav' })] });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    // Still there when it was measured, gone when it was read.
    const stat = jest.spyOn(fs.promises, 'stat').mockResolvedValueOnce({ size: 100 } as never);
    const token = recordingToken.sign(tokenSubject(String(meeting._id), false));
    await expect(binary(request(app).get(`${RECORDING_PATH}/${String(meeting._id)}?token=${token}`))).rejects.toThrow();
    // The client can see the closed socket a moment before the server logs why.
    for (let i = 0; i < 100 && !warn.mock.calls.length; i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    expect(warn).toHaveBeenCalledWith('notetaker', 'recording', { error: expect.anything() });
    stat.mockRestore();
    warn.mockRestore();
  });

  it('logs a read that fails and answers 404', async () => {
    const url = await link();
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const find = jest.spyOn(NotetakerMeetingModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    expect((await request(app).get(url)).status).toBe(404);
    expect(warn).toHaveBeenCalledWith('notetaker', 'recording', { error: expect.any(Error) });
    find.mockRestore();
    warn.mockRestore();
  });
});

describe('byte ranges', () => {
  it('reads the forms a player sends and refuses the rest', () => {
    expect(byteRange(undefined, 10)).toEqual({ start: 0, end: 9 });
    expect(byteRange('bytes=2-', 10)).toEqual({ start: 2, end: 9 });
    expect(byteRange('bytes=2-99', 10)).toEqual({ start: 2, end: 9 });
    expect(byteRange('bytes=-99', 10)).toEqual({ start: 0, end: 9 });
    expect([byteRange('bytes=-', 10), byteRange('items=0-1', 10), byteRange('bytes=5-2', 10), byteRange('bytes=10-', 10)]).toEqual([null, null, null, null]);
  });
});
