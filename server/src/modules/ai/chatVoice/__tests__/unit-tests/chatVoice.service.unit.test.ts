import { transcribe } from '@modules/ai/askDuncit/voice/askDuncit.voice';
import { allowMinute } from '@modules/ai/intel/chat/intel.limits';
import { CHAT_VOICE_PER_MINUTE, transcribeChatAudio } from '../../chatVoice.service';

/** The accuracy check behind a portal chat microphone: checked input, a per-person limit, plain failures. */

jest.mock('@modules/ai/askDuncit/voice/askDuncit.voice', () => ({
  isAcceptedAudio: (mime: string) => ['audio/webm', 'audio/mp4'].includes(mime),
  transcribe: jest.fn(),
}));
jest.mock('@modules/ai/intel/chat/intel.limits', () => ({ allowMinute: jest.fn(() => true) }));

const mockTranscribe = jest.mocked(transcribe);
const mockAllow = jest.mocked(allowMinute);
const audio = Buffer.from('voice').toString('base64');

beforeEach(() => {
  mockAllow.mockReturnValue(true);
  mockTranscribe.mockResolvedValue({ ok: true, value: 'namaste' } as never);
});

it('reads the recording as the chat task, in the two-letter language asked for', async () => {
  await expect(transcribeChatAudio({ audio_base64: audio, mime: ' audio/webm ', language: 'hi-IN' }, 'u1')).resolves.toEqual({ text: 'namaste' });
  expect(mockTranscribe).toHaveBeenCalledWith(Buffer.from('voice'), 'audio/webm', { model: '', userId: 'u1', task: 'chat.transcribe', language: 'hi' });
  expect(mockAllow).toHaveBeenCalledWith('chat-voice:u1', CHAT_VOICE_PER_MINUTE);
});

it('leaves the language to the reader when none is sent', async () => {
  await transcribeChatAudio({ audio_base64: audio, mime: 'audio/mp4', language: null }, 'u1');
  expect(mockTranscribe.mock.calls[0][2]).toEqual(expect.objectContaining({ language: undefined }));
});

it.each([
  [{ audio_base64: audio, mime: 'video/mp4' }, 'That recording is not audio the reader takes.'],
  [{ audio_base64: '', mime: 'audio/webm' }, 'The recording is empty or too long.'],
  [{ audio_base64: 'a'.repeat(Math.ceil((10 * 1024 * 1024 * 4) / 3) + 5), mime: 'audio/webm' }, 'The recording is empty or too long.'],
  [{ audio_base64: audio, mime: 'audio/webm', language: 'hindi' }, 'The language must look like "hi" or "en-IN".'],
])('refuses bad input before reading or counting it: %#', async (input, message) => {
  await expect(transcribeChatAudio(input, 'u1')).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
  expect(mockAllow).not.toHaveBeenCalled();
  expect(mockTranscribe).not.toHaveBeenCalled();
});

it('takes a recording right at the size limit', async () => {
  await transcribeChatAudio({ audio_base64: 'a'.repeat(Math.ceil((10 * 1024 * 1024 * 4) / 3) + 4), mime: 'audio/webm' }, 'u1');
  expect(mockTranscribe).toHaveBeenCalled();
});

it('refuses past the per-minute limit, without reading', async () => {
  mockAllow.mockReturnValue(false);
  await expect(transcribeChatAudio({ audio_base64: audio, mime: 'audio/webm' }, 'u1')).rejects.toMatchObject({
    message: 'Too many voice messages. Wait a minute.',
    extensions: { code: 'RATE_LIMITED' },
  });
  expect(mockTranscribe).not.toHaveBeenCalled();
});

it.each([
  ['DISABLED', 'Voice input is switched off for portal chats.'],
  ['LIMIT_REACHED', 'Your AI usage is switched off or used up.'],
  ['NOT_CONFIGURED', 'Voice input is not set up yet.'],
  ['TOO_LARGE', 'The recording is too long.'],
  ['EMPTY', 'Nothing was heard in the recording.'],
  ['UPSTREAM', 'The voice reader did not answer. Try again.'],
])('says plainly why a %s reading failed, keeping the code', async (code, message) => {
  mockTranscribe.mockResolvedValueOnce({ ok: false, code, message: 'raw' } as never);
  await expect(transcribeChatAudio({ audio_base64: audio, mime: 'audio/webm' }, 'u1')).rejects.toMatchObject({ message, extensions: { code } });
});

it("passes the reader's own words on for a failure it has no plain words for", async () => {
  mockTranscribe.mockResolvedValueOnce({ ok: false, code: 'ODD', message: 'Something odd' } as never);
  await expect(transcribeChatAudio({ audio_base64: audio, mime: 'audio/webm' }, 'u1')).rejects.toMatchObject({ message: 'Something odd', extensions: { code: 'ODD' } });
});
