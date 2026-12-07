import type { GraphQLContext } from '@context';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import { earnMeetingContact, type EarnContactCheckInput } from './earnMeeting.contact';
import { earnMeetingOtp } from './earnMeeting.otp';
import { earnMeetingService } from './earnMeeting.service';

interface InputArgs<T = Record<string, unknown>> {
  input: T;
}

/**
 * Public by design: the Earn with Duncit website books before anyone signs in.
 * The captcha gates the only send (the email code), and nothing is written
 * without the code that send carried.
 */
export const earnMeetingResolvers = {
  Query: {
    earnMeetingContactCheck: (_p: unknown, args: EarnContactCheckInput) => earnMeetingContact.check(args),
  },
  Mutation: {
    requestEarnMeetingEmailOtp: (_p: unknown, args: InputArgs<CaptchaCarrier>, ctx: GraphQLContext) => {
      requireHuman(ctx, args.input);
      return earnMeetingOtp.requestEmail(args.input, ctx.user?.id ?? null);
    },
    verifyEarnMeetingEmailOtp: (_p: unknown, args: InputArgs) => earnMeetingOtp.verifyEmail(args.input),
    bookEarnMeeting: (_p: unknown, args: InputArgs) => earnMeetingService.book(args.input),
  },
};
