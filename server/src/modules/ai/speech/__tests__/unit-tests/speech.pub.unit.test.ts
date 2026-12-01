/** Speech documents as the API answers them, and who may play which recording. */
jest.mock('@modules/access/user/user.display', () => ({ displayFrom: (_map: unknown, id: string) => ({ name: `name of ${id}` }), userDisplayMap: jest.fn(async () => new Map()) }));
jest.mock('@modules/platform/uploadedFile/uploadedFile.model', () => ({ MediaFileModel: { findOne: jest.fn() } }));
jest.mock('@modules/platform/upload/mediaStore', () => ({ effectiveVisibility: jest.fn() }));
jest.mock('@modules/platform/upload/uploadFolder', () => ({ isPrivateUploadFolder: jest.fn() }));
jest.mock('@modules/platform/upload/privateMedia', () => ({ signedPrivateUrl: jest.fn() }));
jest.mock('@modules/platform/upload/vpsMediaStore', () => ({ signedVpsPrivateUrl: jest.fn(), vpsPrivateNameFromFileId: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn() } } }));
jest.mock('../../analysis/speech.analysis', () => ({ analysisOf: jest.fn() }));
jest.mock('../../speech.dashboard', () => ({ jobsPub: jest.fn(async () => [{ id: 'j1' }]) }));
jest.mock('../../transcript/transcript.service', () => ({ transcriptOfJob: jest.fn() }));

import type { AuthUser } from '@context';
import { logs } from '@observability/log';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import { isPrivateUploadFolder } from '@modules/platform/upload/uploadFolder';
import { signedPrivateUrl } from '@modules/platform/upload/privateMedia';
import { signedVpsPrivateUrl, vpsPrivateNameFromFileId } from '@modules/platform/upload/vpsMediaStore';
import { analysisOf } from '../../analysis/speech.analysis';
import type { LeanAnalysis } from '../../analysis/analysis.model';
import type { LeanSpeechJob } from '../../job/transcriptionJob.model';
import { analysisPub, resultPub, transcriptPub } from '../../speech.pub';
import type { LeanTranscript } from '../../transcript/transcript.model';
import { transcriptOfJob } from '../../transcript/transcript.service';

const AT = new Date('2026-12-01T10:00:00Z');
const file = MediaFileModel.findOne as jest.Mock;
const words = transcriptOfJob as jest.Mock;
const reading = analysisOf as jest.Mock;
const transcript = (over: object = {}) => ({ _id: 't1', job_id: 'j1', revision: 1, segments: [], speaker_names: {}, edited_by: '', edited_at: null, created_at: AT, ...over }) as unknown as LeanTranscript;
const analysis = (over: object = {}) => ({ transcript_id: 't1', transcript_revision: 1, status: 'READY', metrics: {}, reviewed_by: '', reviewed_at: null, updated_at: AT, ...over }) as unknown as LeanAnalysis;
const job = (kind = 'UPLOAD') => ({ _id: 'j1', media: { kind, value: 'f1' } }) as unknown as LeanSpeechJob;
const user = { id: 'u1' } as AuthUser;

beforeEach(() => {
  jest.clearAllMocks();
  words.mockResolvedValue(null);
  reading.mockResolvedValue(null);
});

describe('a transcript', () => {
  it('names its speakers and whoever corrected it', async () => {
    const shown = await transcriptPub(transcript({ speaker_names: { S1: 'Asha' }, edited_by: 'u9', edited_at: AT, segments: [{ text: 'a', words: [{ text: 'a' }] }, { text: 'b' }] }));
    expect(shown).toMatchObject({ speaker_names: [{ speaker: 'S1', name: 'Asha' }], edited_by_name: 'name of u9', edited_at: AT.toISOString() });
    expect(shown.segments.map((segment) => segment.words)).toEqual([[{ text: 'a' }], []]);
  });

  it('kept before speakers could be named, and corrected by nobody, has neither', async () => {
    expect(await transcriptPub(transcript({ speaker_names: undefined }))).toMatchObject({ speaker_names: [], edited_by_name: '', edited_at: null });
  });
});

describe('an analysis', () => {
  it('shows what was measured, and that it is of these words', async () => {
    const metrics = { words: 4, filler_words: [{ word: 'um', count: 2 }], repeated_phrases: [{ phrase: 'a b c', count: 3 }] };
    expect(await analysisPub(analysis({ metrics, reviewed_by: 'u2', reviewed_at: AT }), 1)).toMatchObject({
      outdated: false,
      metrics: { words: 4, filler_words: [{ text: 'um', count: 2 }], repeated_phrases: [{ text: 'a b c', count: 3 }] },
      reviewed_by_name: 'name of u2',
      reviewed_at: AT.toISOString(),
    });
  });

  it.each([
    ['nothing was measured', {}],
    ['it was kept before measuring', null],
  ])('of words corrected since is outdated, with no figures when %s', async (_case, metrics) => {
    expect(await analysisPub(analysis({ metrics }), 2)).toMatchObject({ outdated: true, metrics: null, reviewed_by_name: '', reviewed_at: null });
  });
});

describe('a result', () => {
  it('that has no words yet has nothing but its job, and no reading is looked for', async () => {
    expect(await resultPub(user, job('MEDIA_URL'))).toEqual({ job: { id: 'j1' }, transcript: null, analysis: null, media_url: null });
    expect(reading).not.toHaveBeenCalled();
    expect(file).not.toHaveBeenCalled();
  });

  it('has its words, and its reading once there is one', async () => {
    words.mockResolvedValue(transcript());
    expect(await resultPub(user, job('TWILIO'))).toMatchObject({ transcript: { id: 't1' }, analysis: null });
    reading.mockResolvedValue(analysis());
    expect(await resultPub(user, job('TWILIO'))).toMatchObject({ analysis: { transcript_id: 't1', status: 'READY' } });
  });
});

describe('the link that plays an upload', () => {
  const link = async () => (await resultPub(user, job())).media_url;
  const stored = (over: object | null = {}) => file.mockReturnValue({ lean: async () => (over ? { folder: '/calls', visibility: 'PRIVATE', url: 'https://store/a.m4a', file_id: 'x', ...over } : null) });

  beforeEach(() => {
    (isPrivateUploadFolder as jest.Mock).mockReturnValue(false);
    (effectiveVisibility as jest.Mock).mockReturnValue('PRIVATE');
    (vpsPrivateNameFromFileId as jest.Mock).mockReturnValue(null);
    (signedPrivateUrl as jest.Mock).mockResolvedValue({ url: 'https://store/a.m4a?signed' });
    (signedVpsPrivateUrl as jest.Mock).mockResolvedValue({ url: 'https://vps/a?signed' });
  });

  it('is there for nothing that was deleted, and never for payment or bank proof', async () => {
    stored(null);
    expect(await link()).toBeNull();
    stored();
    (isPrivateUploadFolder as jest.Mock).mockReturnValue(true);
    expect(await link()).toBeNull();
    expect(signedPrivateUrl).not.toHaveBeenCalled();
  });

  it('is the file’s own address when it is public', async () => {
    stored();
    (effectiveVisibility as jest.Mock).mockReturnValue('PUBLIC');
    expect(await link()).toBe('https://store/a.m4a');
    expect(logs.server.info).not.toHaveBeenCalled();
  });

  it('is short-lived when it is private, wherever it is kept, and who played it is logged', async () => {
    stored();
    expect(await link()).toBe('https://store/a.m4a?signed');
    expect(signedPrivateUrl).toHaveBeenCalledWith('https://store/a.m4a', 600);
    (vpsPrivateNameFromFileId as jest.Mock).mockReturnValue('a');
    expect(await link()).toBe('https://vps/a?signed');
    expect(logs.server.info).toHaveBeenCalledWith('speech', 'play', { user_id: 'u1', job_id: 'j1' });
  });
});
