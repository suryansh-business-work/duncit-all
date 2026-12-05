import type { GraphQLContext } from '@context';
import { settingsService } from '@modules/platform/settings/settings.service';
import { FeatureFlagModel } from '@modules/platform/settings/settings.model';
import { invalidateFeatureFlagCache } from '@modules/platform/settings/featureFlag.gate';
import { FLAG_GROUP, SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { ticketResolvers } from '@modules/support/ticket/ticket.resolver';
import { ticketService } from '@modules/support/ticket/ticket.service';
import { bouncerResolvers } from '@modules/support/bouncer/bouncer.resolver';
import { bouncerService } from '@modules/support/bouncer/bouncer.service';
import { faqResolvers } from '@modules/support/faq/faq.resolver';
import { faqService } from '@modules/support/faq/faq.service';
import { faqSubmissionService } from '@modules/support/faq/faqSubmission.service';
import { tutorialResolvers, TUTORIAL_MEMBER_OPERATIONS } from '@modules/support/tutorial/tutorial.resolver';
import { tutorialEngagementService } from '@modules/support/tutorial/tutorialEngagement.service';
import { supportChatResolvers } from '@microservices/chat/support/supportChat.resolver';
import { supportChatService } from '@microservices/chat/support/supportChat.service';

const member = { user: { id: '64b0000000000000000000a1', roles: ['USER'] } } as unknown as GraphQLContext;
const agent = { user: { id: '64b0000000000000000000a2', roles: ['SUPPORT_USER'] } } as unknown as GraphQLContext;

const DISABLED = { extensions: { code: 'FEATURE_DISABLED' } };
const OK = { id: 'ok' };

const setOwn = async (key: string, enabled: boolean) => {
  await FeatureFlagModel.updateOne({ key }, { enabled });
  invalidateFeatureFlagCache();
};

const T = ticketResolvers.Mutation;
const C = supportChatResolvers.Mutation;
const B = bouncerResolvers.Mutation;

describe('Support micro feature flags', () => {
  beforeEach(async () => {
    invalidateFeatureFlagCache();
    await settingsService.seedDefaults();
  });
  afterEach(() => jest.restoreAllMocks());

  describe('Open a Ticket', () => {
    beforeEach(() => {
      jest.spyOn(ticketService, 'createTicket').mockResolvedValue(OK as never);
    });

    it('refuses a member while off, and raises the ticket once back on', async () => {
      await setOwn(SUPPORT_FLAG.TICKET_OPEN, false);
      const input = { subject: 'Help', body_text: 'Stuck', category: 'GENERAL' };
      await expect(T.createTicket(null, { input }, member)).rejects.toMatchObject(DISABLED);
      expect(ticketService.createTicket).not.toHaveBeenCalled();

      await setOwn(SUPPORT_FLAG.TICKET_OPEN, true);
      await expect(T.createTicket(null, { input }, member)).resolves.toBe(OK);
    });

    it('never blocks a payment ticket, nor a ticket raised by support staff', async () => {
      await setOwn(FLAG_GROUP.SUPPORT, false);
      const payment = { subject: 'Payment failed', body_text: 'x', category: 'PAYMENT' };
      await expect(T.createTicket(null, { input: payment }, member)).resolves.toBe(OK);
      const general = { subject: 'For a member', body_text: 'x' };
      await expect(T.createTicket(null, { input: general }, agent)).resolves.toBe(OK);
    });
  });

  it('refuses a member reopening a ticket or chat while off; staff can still reopen', async () => {
    jest.spyOn(ticketService, 'reopen').mockResolvedValue(OK as never);
    jest.spyOn(supportChatService, 'canAccessSession').mockResolvedValue(true);
    jest.spyOn(supportChatService, 'reopen').mockResolvedValue(OK as never);
    await setOwn(SUPPORT_FLAG.TICKET_REOPEN, false);

    await expect(T.reopenTicket(null, { ticket_id: 't1' }, member)).rejects.toMatchObject(DISABLED);
    await expect(C.reopenSupportChat(null, { session_id: 's1' }, member)).rejects.toMatchObject(DISABLED);
    expect(supportChatService.canAccessSession).not.toHaveBeenCalled();

    await expect(T.reopenTicket(null, { ticket_id: 't1', reason: 'not fixed' }, agent)).resolves.toBe(OK);
    expect(ticketService.reopen).toHaveBeenCalledWith(agent.user?.id, true, 't1', 'not fixed');
    await expect(C.reopenSupportChat(null, { session_id: 's1' }, agent)).resolves.toBe(OK);
  });

  it('refuses ratings on a ticket and on a chat while Rate Support is off', async () => {
    jest.spyOn(ticketService, 'submitFeedback').mockResolvedValue(OK as never);
    jest.spyOn(supportChatService, 'submitFeedback').mockResolvedValue(OK as never);
    await setOwn(SUPPORT_FLAG.TICKET_RATING, false);
    await expect(T.submitTicketFeedback(null, { ticket_id: 't1', rating: 5 }, member)).rejects.toMatchObject(DISABLED);
    await expect(C.submitSupportChatFeedback(null, { session_id: 's1', rating: 4 }, member)).rejects.toMatchObject(
      DISABLED,
    );

    await setOwn(SUPPORT_FLAG.TICKET_RATING, true);
    await expect(T.submitTicketFeedback(null, { ticket_id: 't1', rating: 5 }, member)).resolves.toBe(OK);
    await expect(C.submitSupportChatFeedback(null, { session_id: 's1', rating: 4 }, member)).resolves.toBe(OK);
  });

  it('refuses a member starting or writing in a live chat while off; staff keep answering', async () => {
    jest.spyOn(supportChatService, 'start').mockResolvedValue(OK as never);
    jest.spyOn(supportChatService, 'sendMessage').mockResolvedValue(OK as never);
    await setOwn(SUPPORT_FLAG.LIVE_CHAT, false);

    await expect(C.startSupportChat(null, { text: 'hi' }, member)).rejects.toMatchObject(DISABLED);
    await expect(C.sendSupportChatMessage(null, { session_id: 's1', text: 'hi' }, member)).rejects.toMatchObject(
      DISABLED,
    );
    await expect(C.sendSupportChatMessage(null, { session_id: 's1', text: 'On it' }, agent)).resolves.toBe(OK);
    await expect(C.startSupportChat(null, {}, agent)).resolves.toBe(OK);

    await setOwn(SUPPORT_FLAG.LIVE_CHAT, true);
    await expect(C.startSupportChat(null, { text: 'hi' }, member)).resolves.toBe(OK);
  });

  it('refuses new SOS alerts, callback requests and pod feedback while each is off', async () => {
    jest.spyOn(bouncerService, 'raiseSos').mockResolvedValue(OK as never);
    jest.spyOn(bouncerService, 'requestCallback').mockResolvedValue(OK as never);
    jest.spyOn(bouncerService, 'submitFeedback').mockResolvedValue(OK as never);
    await setOwn(SUPPORT_FLAG.SOS, false);
    await setOwn(SUPPORT_FLAG.CALLBACK_REQUEST, false);
    await setOwn(SUPPORT_FLAG.POD_FEEDBACK, false);

    await expect(B.raiseBouncerSos(null, { input: { pod_id: 'p1' } }, member)).rejects.toMatchObject(DISABLED);
    await expect(B.requestBouncerCallback(null, { input: {} }, member)).rejects.toMatchObject(DISABLED);
    await expect(B.submitBouncerFeedback(null, { input: {} }, member)).rejects.toMatchObject(DISABLED);
    expect(bouncerService.raiseSos).not.toHaveBeenCalled();

    await setOwn(SUPPORT_FLAG.SOS, true);
    await setOwn(SUPPORT_FLAG.CALLBACK_REQUEST, true);
    await setOwn(SUPPORT_FLAG.POD_FEEDBACK, true);
    await expect(B.raiseBouncerSos(null, { input: { pod_id: 'p1' } }, member)).resolves.toBe(OK);
    await expect(B.requestBouncerCallback(null, { input: {} }, member)).resolves.toBe(OK);
    await expect(B.submitBouncerFeedback(null, { input: {} }, member)).resolves.toBe(OK);
  });

  it('asks for no pod feedback while Pod Feedback is off', async () => {
    const pending = { pod_id: 'p1' };
    jest.spyOn(bouncerService, 'getPendingPodFeedback').mockResolvedValue(pending as never);
    const read = bouncerResolvers.Query.myPendingPodFeedback;

    await setOwn(SUPPORT_FLAG.POD_FEEDBACK, false);
    await expect(read(null, null, member)).resolves.toBeNull();
    expect(bouncerService.getPendingPodFeedback).not.toHaveBeenCalled();

    await setOwn(SUPPORT_FLAG.POD_FEEDBACK, true);
    await expect(read(null, null, member)).resolves.toBe(pending);
  });

  it('answers empty FAQ lists and refuses new questions while FAQs are off', async () => {
    jest.spyOn(faqService, 'publicGroups').mockResolvedValue([{ id: 'g' }] as never);
    jest.spyOn(faqService, 'publicPartnerFaqs').mockResolvedValue([{ id: 'f' }] as never);
    jest.spyOn(faqSubmissionService, 'submit').mockResolvedValue(OK as never);
    const Q = faqResolvers.Query;

    await setOwn(SUPPORT_FLAG.FAQ, false);
    await expect(Q.publicFaqGroups()).resolves.toEqual([]);
    await expect(Q.publicPartnerFaqs(null, { topic: 'VENUE' })).resolves.toEqual([]);
    await expect(
      faqResolvers.Mutation.submitFaqQuestion(null, { input: { question: 'Why?' } }, member),
    ).rejects.toMatchObject(DISABLED);

    await setOwn(SUPPORT_FLAG.FAQ, true);
    await expect(Q.publicFaqGroups()).resolves.toEqual([{ id: 'g' }]);
    await expect(Q.publicPartnerFaqs(null, { topic: 'VENUE' })).resolves.toEqual([{ id: 'f' }]);
    await expect(
      faqResolvers.Mutation.submitFaqQuestion(null, { input: { question: 'Why?' } }, member),
    ).resolves.toBe(OK);
  });

  it('refuses every member tutorial action while Tutorials are off, but the feed still reads', async () => {
    jest.spyOn(tutorialEngagementService, 'toggleLike').mockResolvedValue(OK as never);
    jest.spyOn(tutorialEngagementService, 'feed').mockResolvedValue({ items: [] } as never);
    const M = tutorialResolvers.Mutation as Record<string, (...args: unknown[]) => Promise<unknown>>;

    await setOwn(SUPPORT_FLAG.TUTORIALS, false);
    await Promise.all(
      TUTORIAL_MEMBER_OPERATIONS.map((op) =>
        expect(M[op](null, { tutorial_id: 't1', comment_id: 'c1', text: 'x' }, member)).rejects.toMatchObject(DISABLED),
      ),
    );
    await expect(tutorialResolvers.Query.tutorials(null, {}, member)).resolves.toEqual({ items: [] });

    await setOwn(SUPPORT_FLAG.TUTORIALS, true);
    await expect(M.toggleTutorialLike(null, { tutorial_id: 't1' }, member)).resolves.toBe(OK);
  });

  it('switching the Support group off refuses every member entry point at once', async () => {
    jest.spyOn(bouncerService, 'raiseSos').mockResolvedValue(OK as never);
    await setOwn(FLAG_GROUP.SUPPORT, false);
    await expect(B.raiseBouncerSos(null, { input: {} }, member)).rejects.toMatchObject(DISABLED);
    await expect(C.startSupportChat(null, {}, member)).rejects.toMatchObject(DISABLED);
    await expect(faqResolvers.Query.publicFaqGroups()).resolves.toEqual([]);
  });
});
