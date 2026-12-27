import type { NestedCatalogue } from '../catalogue';

/**
 * What a guest reads before paying, on mWeb and in the app: who hosts and
 * supplies, through whom they book, and what they get back when plans change.
 * These are legal promises, so both apps word them from this one place.
 */
export const BOOKING_TERMS_BUNDLE: NestedCatalogue = {
  bookingTerms: {
    title: 'Before you pay',
    party: {
      hostedBy: 'Hosted by',
      venue: 'Venue',
      bookedThrough: 'Booked through',
      contact: 'Contact',
      suppliedBy: 'Products from {brand}',
      gstin: 'GSTIN {gstin}',
    },
    rule: {
      cancelled: {
        one: 'If the host, the venue or Duncit cancels, you get the full amount back within {count} day.',
        other: 'If the host, the venue or Duncit cancels, you get the full amount back within {count} days.',
      },
      minimumBy: 'This pod needs {guests} paid guests by {when}. With fewer, it is cancelled and you get the full amount back.',
      minimum: 'This pod needs {guests} paid guests. With fewer, it is cancelled and you get the full amount back.',
      backoutFilled:
        'If you back out and someone takes your spot, {pct}% is kept. For a {price} spot you get {refund} back.',
      backoutFilledFull: 'If you back out and someone takes your spot, you get the full amount back.',
      backoutUnfilled: 'If you back out and nobody takes your spot, you do not get a refund.',
    },
    policyLink: 'Read the refund and cancellation policy',
    agree: 'By paying, you agree to these terms.',
    // A pod that moved to another time or venue after the guest paid.
    moved: {
      title: 'This pod has changed',
      intro: 'Keep your spot, or give it up and get {refund} back. You can choose until the pod starts.',
      introNoRefund: 'Keep your spot, or give it up. You can choose until the pod starts.',
      before: 'Before',
      now: 'Now',
      silence: 'If you do nothing, you keep your spot.',
      keep: 'Keep my spot',
      leave: 'Give up my spot',
      confirmTitle: 'Give up your spot?',
      confirmBody:
        'You get {refund} back the way you paid. Products bought with this booking that have not been sent are cancelled too.',
      confirmBodyNoRefund: 'There is nothing left to refund on this booking.',
      confirmYes: 'Give up my spot',
      confirmNo: 'Go back',
      kept: 'You kept your spot. See you there.',
      left: 'You gave up your spot. {refund} is on its way back to you.',
      leftNoRefund: 'You gave up your spot.',
    },
  },
};
