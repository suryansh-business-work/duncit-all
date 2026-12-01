import { logs } from '@duncit/logs';

import { AppCampaignChannel, AppCampaignEventKind } from '@/generated/graphql/graphql';
import { RecordAppCampaignEventDocument } from '@/graphql/app-campaign';
import { reportAppCampaign } from '@/services/app-campaign';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);

beforeEach(() => {
  warn.mockClear();
  mockRequest.mockReset().mockResolvedValue({ recordAppCampaignEvent: true });
});

describe('reportAppCampaign', () => {
  it('tells the campaign what the signed-in member did, and with which link', async () => {
    const told = await reportAppCampaign({
      channel: AppCampaignChannel.Popup,
      campaignId: 'c1',
      kind: AppCampaignEventKind.Clicked,
      url: '/earn',
    });
    expect(told).toBe(true);
    expect(mockRequest).toHaveBeenCalledWith(
      RecordAppCampaignEventDocument,
      { input: { channel: 'POPUP', campaign_id: 'c1', kind: 'CLICKED', url: '/earn' } },
      { auth: true },
    );
  });

  it('says no link when there was none', async () => {
    await reportAppCampaign({
      channel: AppCampaignChannel.Status,
      campaignId: 'c1',
      kind: AppCampaignEventKind.Viewed,
    });
    expect(mockRequest.mock.calls[0][1]).toEqual({
      input: { channel: 'STATUS', campaign_id: 'c1', kind: 'VIEWED', url: null },
    });
  });

  it.each([undefined, null, ''])(
    'reports nothing for what belongs to no campaign (%s)',
    async (campaignId) => {
      const told = await reportAppCampaign({
        channel: AppCampaignChannel.Notification,
        campaignId,
        kind: AppCampaignEventKind.Clicked,
        url: '/earn',
      });
      expect(told).toBe(false);
      expect(mockRequest).not.toHaveBeenCalled();
    },
  );

  it('answers that it was not told instead of failing, and leaves a trace', async () => {
    const error = new Error('offline');
    mockRequest.mockRejectedValueOnce(error);
    const told = await reportAppCampaign({
      channel: AppCampaignChannel.Popup,
      campaignId: 'c1',
      kind: AppCampaignEventKind.Viewed,
    });
    expect(told).toBe(false);
    expect(warn).toHaveBeenCalledWith('app-campaign', 'report', {
      error,
      campaign_id: 'c1',
      kind: 'VIEWED',
    });
  });
});
