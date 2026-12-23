/**
 * Gmail calls of warm-up: the request each one makes through gmailFetch and
 * how the answers are read (labels → placement, headers → threading data).
 */
import { gmailFetch } from '@modules/platform/mailAutomation/gmail.api';
import { buildNewMime, ensureLabel, getMessageMeta, modifyLabels, placementOf, searchMessageIds, sendNewMessage } from '../../warmup.gmail';

jest.mock('@modules/platform/mailAutomation/gmail.api', () => ({
  gmailFetch: jest.fn(),
  encodeHeader: (value: string) => (/^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value).toString('base64')}?=`),
}));

const fetchMock = gmailFetch as jest.Mock;

beforeEach(() => fetchMock.mockReset());

describe('searchMessageIds', () => {
  it('searches Spam and Trash too and returns the ids', async () => {
    fetchMock.mockResolvedValue({ messages: [{ id: 'a' }, { id: 'b' }] });
    await expect(searchMessageIds('tok', '"WARM AB12CD"', 5)).resolves.toEqual(['a', 'b']);
    const [token, path] = fetchMock.mock.calls[0];
    expect(token).toBe('tok');
    const params = new URLSearchParams(path.split('?')[1]);
    expect(path.startsWith('/messages?')).toBe(true);
    expect(params.get('q')).toBe('"WARM AB12CD"');
    expect(params.get('includeSpamTrash')).toBe('true');
    expect(params.get('maxResults')).toBe('5');
  });

  it('returns no ids when nothing matches, with 50 as the default page', async () => {
    fetchMock.mockResolvedValue({});
    await expect(searchMessageIds('tok', 'q')).resolves.toEqual([]);
    expect(new URLSearchParams(fetchMock.mock.calls[0][1].split('?')[1]).get('maxResults')).toBe('50');
  });
});

describe('getMessageMeta', () => {
  it('asks for metadata only and reads the threading headers, case-insensitively', async () => {
    fetchMock.mockResolvedValue({
      id: 'm1',
      threadId: 't1',
      labelIds: ['INBOX'],
      payload: {
        headers: [
          { name: 'subject', value: 'Hello' },
          { name: 'Message-ID', value: '<id@mail>' },
          { name: 'References', value: '<r@mail>' },
          { name: 'From', value: 'Ravi K <Ravi.K@Duncit.com>' },
        ],
      },
    });
    const meta = await getMessageMeta('tok', 'm1');
    expect(meta).toEqual({
      id: 'm1',
      threadId: 't1',
      labelIds: ['INBOX'],
      subject: 'Hello',
      messageIdHeader: '<id@mail>',
      referencesHeader: '<r@mail>',
      fromEmail: 'ravi.k@duncit.com',
    });
    const path: string = fetchMock.mock.calls[0][1];
    const params = new URLSearchParams(path.split('?')[1]);
    expect(path.startsWith('/messages/m1?')).toBe(true);
    expect(params.get('format')).toBe('metadata');
    expect(params.getAll('metadataHeaders')).toEqual(['Subject', 'Message-ID', 'References', 'From']);
  });

  it('copes with a bare From address and no headers or labels at all', async () => {
    fetchMock.mockResolvedValueOnce({ id: 'm2', threadId: 't2', payload: { headers: [{ name: 'From', value: ' Pool@Duncit.com ' }] } });
    await expect(getMessageMeta('tok', 'm2')).resolves.toMatchObject({ labelIds: [], subject: '', fromEmail: 'pool@duncit.com' });
    fetchMock.mockResolvedValueOnce({ id: 'm3', threadId: 't3' });
    await expect(getMessageMeta('tok', 'm3')).resolves.toMatchObject({ subject: '', messageIdHeader: '', referencesHeader: '', fromEmail: '' });
  });
});

describe('placementOf', () => {
  it.each([
    [['SPAM', 'CATEGORY_PROMOTIONS'], 'SPAM'],
    [['CATEGORY_PROMOTIONS', 'INBOX'], 'PROMOTIONS'],
    [['CATEGORY_SOCIAL'], 'OTHER_TAB'],
    [['CATEGORY_UPDATES'], 'OTHER_TAB'],
    [['CATEGORY_FORUMS'], 'OTHER_TAB'],
    [['INBOX', 'CATEGORY_PERSONAL'], 'INBOX'],
    [[], 'INBOX'],
  ])('%j lands in %s', (labels, placement) => {
    expect(placementOf(labels)).toBe(placement);
  });
});

describe('modifyLabels', () => {
  it('posts the labels to add and remove', async () => {
    fetchMock.mockResolvedValue({});
    await modifyLabels('tok', 'm1', ['L1'], ['SPAM']);
    expect(fetchMock).toHaveBeenCalledWith('tok', '/messages/m1/modify', {
      method: 'POST',
      body: JSON.stringify({ addLabelIds: ['L1'], removeLabelIds: ['SPAM'] }),
    });
  });
});

describe('ensureLabel', () => {
  it('returns the id of an existing label without creating one', async () => {
    fetchMock.mockResolvedValue({ labels: [{ id: 'L0', name: 'Other' }, { id: 'L1', name: 'Warm-up' }] });
    await expect(ensureLabel('tok', 'Warm-up')).resolves.toBe('L1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('creates the label when the mailbox has none', async () => {
    fetchMock.mockResolvedValueOnce({}).mockResolvedValueOnce({ id: 'NEW' });
    await expect(ensureLabel('tok', 'Warm-up')).resolves.toBe('NEW');
    expect(fetchMock).toHaveBeenLastCalledWith('tok', '/labels', {
      method: 'POST',
      body: JSON.stringify({ name: 'Warm-up', labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
    });
  });
});

describe('buildNewMime', () => {
  it('writes plain-text headers and a base64 body, with CR/LF stripped from the addresses', () => {
    const mime = buildNewMime({ fromEmail: 'a@d.com\r\nBcc: x@y.com', toEmail: 'b@d.com\nCc: z@y.com', subject: 'Hi', bodyText: 'Namaste ✓' });
    const [head, body] = mime.split('\r\n\r\n');
    expect(head.split('\r\n')).toEqual([
      'From: a@d.comBcc: x@y.com',
      'To: b@d.comCc: z@y.com',
      'Subject: Hi',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
    ]);
    expect(Buffer.from(body, 'base64').toString('utf8')).toBe('Namaste ✓');
  });

  it('encodes a non-ASCII subject', () => {
    expect(buildNewMime({ fromEmail: 'a@d.com', toEmail: 'b@d.com', subject: 'नमस्ते', bodyText: '' })).toContain('Subject: =?UTF-8?B?');
  });
});

describe('sendNewMessage', () => {
  it('sends the MIME as base64url and returns the Gmail id', async () => {
    fetchMock.mockResolvedValue({ id: 'sent-1' });
    const msg = { fromEmail: 'a@d.com', toEmail: 'b@d.com', subject: 'Hi', bodyText: 'Body' };
    await expect(sendNewMessage('tok', msg)).resolves.toBe('sent-1');
    const [, path, init] = fetchMock.mock.calls[0];
    expect(path).toBe('/messages/send');
    expect(init.method).toBe('POST');
    const { raw } = JSON.parse(init.body);
    expect(Buffer.from(raw, 'base64url').toString('utf8')).toBe(buildNewMime(msg));
  });
});
