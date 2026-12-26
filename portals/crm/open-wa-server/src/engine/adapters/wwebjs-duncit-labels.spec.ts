/**
 * Duncit PATCH (keep on re-vendor): a label WhatsApp Web gives no colour answers an empty colour, never the word
 * "undefined", on every read that returns labels. The Docker build runs this spec.
 */
import { WwebjsLabels } from './wwebjs-labels';
import { type WwebjsEngineHost } from './wwebjs-host';

const fromPage = [
  { id: 1, name: 'Groups', hexColor: undefined },
  { id: 2, name: 'VIP', hexColor: '#ff0000' },
];
const answered = [
  { id: '1', name: 'Groups', hexColor: '' },
  { id: '2', name: 'VIP', hexColor: '#ff0000' },
];

const labels = () => {
  const client = {
    getLabels: jest.fn().mockResolvedValue(fromPage),
    getChatById: jest.fn().mockResolvedValue({ getLabels: jest.fn().mockResolvedValue(fromPage) }),
  };
  const host = {
    ensureReady: jest.fn(),
    getClient: () => client,
    isPageTransportError: () => false,
    reportIfPageTransportError: jest.fn(),
  };
  return new WwebjsLabels(host as unknown as WwebjsEngineHost);
};

describe('a label with no colour', () => {
  it('is listed with an empty colour', async () => {
    await expect(labels().getLabels()).resolves.toEqual(answered);
  });

  it('is found by its id with an empty colour', async () => {
    await expect(labels().getLabelById('1')).resolves.toEqual(answered[0]);
  });

  it('is read off a chat with an empty colour', async () => {
    await expect(labels().getChatLabels('919800000001@c.us')).resolves.toEqual(answered);
  });
});
