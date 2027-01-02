import type { Passage } from '@utils/rewording';

/**
 * Policy wording corrected for the Consumer Protection (E-Commerce) Rules 2020
 * as amended in 2026.
 *
 * No percentage and no number of days is written here: both are Finance
 * settings, shown to the buyer before they pay, and a second copy in a policy
 * is how the two came to disagree.
 */
const UPDATED = 'December 27, 2026';
const REFUND_UPDATED = 'January 2, 2027';

const link = (href: string, text: string) =>
  `<a target="_blank" rel="noreferrer" href="${href}">${text}</a>`;

const SUPPORT = link('mailto:support@duncit.com', 'support@duncit.com');
const GRIEVANCE = link('https://duncit.com/grievance', 'duncit.com/grievance');
const LEGAL = link('https://duncit.com/legal', 'duncit.com/legal');
const PET_STORE = link('https://ecomm.duncit.com/legal', 'ecomm.duncit.com/legal');
const REFUND_POLICY = link('https://duncit.com/policy/refund-cancellation-policy', 'Refund &amp; Cancellation Policy');
const BACKOUT_TERMS = link('https://duncit.com/policy/backout-terms', 'Backout Terms');

const list = (...items: string[]) => `<ul>${items.map((item) => `<li><p>${item}</p></li>`).join('')}</ul>`;

const COMPLAINT_STEPS =
  `<p>If support has not solved your problem, or you do not want to wait for support, you can complain to our Grievance Officer at ${GRIEVANCE}. ` +
  'You do not need a support ticket. You get a grievance number at once, an acknowledgement within 48 hours, and a decision within 15 days.</p>' +
  '<p>You can also call the National Consumer Helpline on 1915, or go to a Consumer Commission. Complaining to us first is not a condition for either.</p>';

export const BACKOUT_TERMS_HTML =
  '<h3>Backout Terms &amp; Conditions</h3>' +
  '<p>A backout is when you give up a seat you have booked while the pod itself still goes ahead. If the pod is cancelled, these terms do not apply and you get a full refund.</p>' +
  '<ol>' +
  [
    "Your booking moves to 'Backout in process' and your seat is offered to other people straight away.",
    'For a paid pod, you get a refund only if another person books and pays for your seat. If nobody does, there is no refund.',
    'When your seat is taken, a percentage of what you paid is kept and the rest is refunded. The percentage and the amount you would get back are shown before you pay and again before you confirm a backout.',
    'Regular seats are filled first. Your seat counts as taken only after every regular seat is booked and one more person books.',
    "Until your seat is taken, you can choose 'Keep My Spot' and your booking is restored at no cost.",
    'You can back out of the same pod only a limited number of times. The app shows how many are left.',
  ]
    .map((item) => `<li><p>${item}</p></li>`)
    .join('') +
  '</ol>' +
  '<p><strong>Example:</strong> a pod has 10 seats. You book the 3rd seat and later back out. Seats 4 to 10 are filled first. When one more person then books, that person takes your seat and your refund is processed.</p>' +
  `<p>Read this with our ${REFUND_POLICY}. For a complaint, see ${GRIEVANCE}.</p>`;

export const REFUND_POLICY_HTML =
  `<p><strong>Last Updated: </strong>${REFUND_UPDATED}</p><hr>` +
  '<p>This policy explains when you get your money back for payments made to Duncit on our website and apps, and for food you pay a venue for through Duncit. It covers pod bookings, items you rent from a venue with a booking, food you order at a venue, and the products you buy with a pod or from the shop inside Duncit.</p>' +
  `<p>The Duncit Pet Store is separate. It has its own policies and its own complaint desk at ${PET_STORE}.</p>` +
  '<p>The terms shown to you when you paid are the terms that apply to that payment. A later change to this policy does not reduce a refund you were already promised.</p>' +
  '<h3>1. When you get a full refund</h3>' +
  '<p>You get back everything you paid for the booking, including any platform fee, if:</p>' +
  list(
    'the host cancels the pod;',
    'Duncit cancels or removes the pod;',
    'the pod is cancelled because too few people booked in time;',
    'the venue is not available and the pod does not take place;',
    'the date, the time or the venue is changed after you paid, and you choose to cancel before the pod starts;',
    'you were charged but your booking was not confirmed, or you were charged twice.'
  ) +
  '<p>You do not have to ask for this refund when a pod is cancelled. We start it ourselves.</p>' +
  '<p>If the date, the time or the venue changed and you choose to cancel, products from the same payment that have already reached you, or that the courier can no longer stop, stay with you and are not part of this refund. Section 4 still applies to them. The amount you will get back is shown before you confirm.</p>' +
  '<h3>2. When you back out yourself</h3>' +
  '<p>If you give up your seat and the pod still goes ahead, you get a refund only if another person books and pays for your seat. We then keep a percentage of what you paid and refund the rest. If nobody takes your seat, there is no refund.</p>' +
  `<p>The percentage and the amount you would get back are shown before you pay and again before you confirm. The full rules are in our ${BACKOUT_TERMS}.</p>` +
  '<h3>3. If you do not attend</h3>' +
  '<p>If the pod takes place and you do not come, come late or leave early, there is no refund. If you could not attend because of something we, the host or the venue did wrong, tell us and we will look into it.</p>' +
  '<h3>4. Products</h3>' +
  '<p>The return period of each product is shown before you buy it. Whatever that period is, we will not refuse to take back or refund a product that is defective, damaged, fake, expired, wrong, or not as described. Tell us as soon as you notice the problem.</p>' +
  '<h3>5. Items you rent with a booking</h3>' +
  '<p>The venue provides the rented items. You pay their rent, and any deposit, with your booking. Coupons and Duncit coins cannot be used on them.</p>' +
  list(
    'If the pod is cancelled, if you give up your spot because its date, time or venue changed, or if an item is not available after you have paid, you get its rent and any deposit back.',
    'If you back out of a paid pod and every spot on your booking is taken, you get any deposit back. On a free pod, you get it back when you give up your spot. The payment screen tells you whether the rent comes back too.',
    'If you back out and nobody takes your spot, the items stay on your booking and the rent is not refunded.',
    'After the pod starts, the venue marks each item as returned or damaged. For a returned item, the deposit goes back to the payment method you used, unless the deposit was shown to you as non-refundable. For a damaged item, the cost of the damage is kept from the deposit, never more than the deposit. The rent is not refunded.',
    'If the venue does not mark an item within a set time after the pod ends, we treat it as returned and refund its deposit automatically, unless the deposit is non-refundable.'
  ) +
  '<h3>6. Food you order at a venue</h3>' +
  '<p>The venue sells and prepares the food, and your payment goes to the venue.</p>' +
  list(
    'You cannot cancel an order once you have paid.',
    'The venue can cancel a paid order until it is marked as served. You then get the full amount back, to the payment method you used.',
    'The refund is sent from the venue’s own payment account when it cancels. Your bank may need some more days to show it in your account.'
  ) +
  '<h3>7. Failed payments</h3>' +
  '<p>If money left your account but the payment failed, your bank or payment provider normally returns it by itself. If it does not come back, write to us with the date and the amount and we will trace it.</p>' +
  '<h3>8. How and when you are paid</h3>' +
  list(
    'The refund goes back to the payment method you used. Any part you paid with Duncit coins comes back as coins.',
    'We refund what you actually paid, after any coupon or offer.',
    'Any tax charged on the refunded amount is refunded with it.',
    'For a booking or a product, we start the refund within the number of working days shown on the payment screen and in your booking. Your bank may need some more days to show it in your account.'
  ) +
  '<h3>9. Checks</h3>' +
  '<p>We may pause a refund while we check a suspected fraud. We tell you the reason, and we finish the check as fast as we can. A pause does not take away your right to complain.</p>' +
  '<h3>10. Events nobody can control</h3>' +
  '<p>If a pod cannot take place because of something like a flood, an epidemic or a government order, section 1 still applies and you get a full refund. We may offer you another date or a credit instead, but only if you agree to it.</p>' +
  '<h3>11. Payment disputes with your bank</h3>' +
  '<p>Please write to us first, as it is usually faster. If you raise a dispute with your bank, we may pause the related booking or refund until the bank decides, so that the same money is not paid back twice.</p>' +
  '<h3>12. Help and complaints</h3>' +
  `<p>Write to ${SUPPORT} with your booking, order or payment number.</p>` +
  COMPLAINT_STEPS +
  `<p>Our company details and the name of the Grievance Officer are at ${LEGAL}.</p>` +
  '<h3>13. Your rights</h3>' +
  '<p>Nothing in this policy limits a right you have under the Consumer Protection Act, 2019, the Consumer Protection (E-Commerce) Rules, 2020, or any other Indian law.</p>';

const TERMS_SELLERS_AND_COMPLAINTS =
  '<h3><strong>Bookings, Sellers and Complaints:</strong></h3>' +
  '<p>Pods are created and run by hosts, often at a partner venue. Products offered with a pod or in the shop inside Duncit are supplied by partner brands. Before you pay, we show you who the host, the venue and the supplier are, the full price, and what you get back if you cancel.</p>' +
  `<p>${REFUND_POLICY} explains every case in which you get your money back.</p>` +
  COMPLAINT_STEPS +
  `<p>Our company details and the name of the Grievance Officer are at ${LEGAL}. The Duncit Pet Store has its own terms and its own complaint desk at ${PET_STORE}.</p>`;

const TERMS_PASSAGES: readonly Passage[] = [
  [
    'Rule 3 of the Information Technology (Intermediaries Guidelines) Rules, 2011 and the provisions pertaining to electronic records in various statutes as amended by the Information Technology, 2000.',
    'the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and the provisions pertaining to electronic records in various statutes as amended by the Information Technology Act, 2000.',
  ],
  [
    'and specifically waive any claims that the Users may have in this behalf under any applicable laws of India.',
    'except where it was caused by the Company. Nothing in this paragraph takes away a right that a consumer has under Indian law.',
  ],
  ['No one under 16 years is allowed', 'No one under 18 years is allowed'],
  ['You are at least 16 years old', 'You are at least 18 years old'],
  [
    'We can change the fees and other commissions as applied to services and goods. All purchases are final, non-refundable, and non-returnable to the furthest extent permitted by law. DUNCIT does not have an obligation to refund or credit for partially used billing periods.',
    `The price shown on the payment screen is the full price. If we change our fees later, a booking or order you have already paid for does not change. Cancellations, returns and refunds follow our ${REFUND_POLICY}.`,
  ],
  [
    'your billing relationship will be directly with the applicable Payment Partner. Any fees charged for Paid Services will be billed by the applicable Payment Partner using the payment method you have provided that Payment Partner.',
    'the Payment Partner only processes the payment. Your booking or order, its invoice and any refund are handled by DUNCIT.',
  ],
  [
    'HAVE FAILED ITS ESSENTIAL PURPOSE.',
    'HAVE FAILED ITS ESSENTIAL PURPOSE. NOTHING IN THIS SECTION LIMITS A RIGHT THAT A CONSUMER HAS UNDER THE CONSUMER PROTECTION ACT, 2019, OR A LIABILITY THAT THE LAW DOES NOT ALLOW US TO LIMIT.',
  ],
  [
    'will be brought solely in the federal or state courts located in Gurgaon, Haryana, India, and you and DUNCIT consent to personal jurisdiction in these courts.',
    'will be brought in the courts having jurisdiction over the registered office of DUNCIT. If you are a consumer, you may also file a complaint with the Consumer Commission for the place where you live or work.',
  ],
  ['update the Effective Date above', 'update the date at the top'],
  ['<h3><strong>Paid Services:</strong></h3>', `${TERMS_SELLERS_AND_COMPLAINTS}<h3><strong>Paid Services:</strong></h3>`],
  ['<p>This document is an electronic record', `<p><strong>Last Updated: </strong>${UPDATED}</p><p>This document is an electronic record`],
];

export interface PolicyRewording {
  slug: string;
  /**
   * sha256 of each wording this replaces: the one it was written against, and
   * any earlier correction already stored. Any other wording is Legal's own and
   * is left alone.
   */
  from: string | readonly string[];
  /** The whole new text, or the passages of the current one that change. */
  to: string | readonly Passage[];
}

export const POLICY_REWORDINGS: readonly PolicyRewording[] = [
  {
    slug: 'terms-and-conditions',
    from: '73c0dfc8e7028fbf568f114b109870fa4574e07c44952b3672c187415f816dc4',
    to: TERMS_PASSAGES,
  },
  {
    slug: 'refund-cancellation-policy',
    from: [
      '7f6a2fc9d835f2e82599954cb0708fb60c81ae01f61d0ef26dc4752afdaea9a0',
      // The 27 December 2026 correction, which left out rented items and food orders.
      '0ec9751bcef24235061f73f95c525fbd855d87d23585ada7ebaaa377ee5055e8',
    ],
    to: REFUND_POLICY_HTML,
  },
  {
    slug: 'backout-terms',
    from: 'b898289bd63e7f4330ea22637cb0db0fc825f552d8e974658c5fbe10180d818f',
    to: BACKOUT_TERMS_HTML,
  },
  {
    slug: 'contact-us-support',
    from: '3e6024c42a8b4018588ca7ec01c767af3b7fc8fd511f80d7acefb797ec41780e',
    to: [
      [
        'or via the Contact form on duncit.com.</p>',
        `or via the Contact form on duncit.com.</p>${COMPLAINT_STEPS}<p>Our company details and the name of the Grievance Officer are at ${LEGAL}.</p>`,
      ],
    ],
  },
  {
    slug: 'data-policy',
    from: '8d410b0c590fda2320936f25181eaf4182f30eaa395e3313139dff9df90dc9de',
    to: [
      [
        'We will acknowledge grievances within 72 hours and resolve them within the period required by applicable law (currently 15 days under Indian IT Rules, 2021).',
        `We will acknowledge grievances within 48 hours and resolve them within 15 days. The name of the Grievance Officer is at ${LEGAL}, and you can raise a grievance at ${GRIEVANCE}.`,
      ],
      ['September 10, 2026', UPDATED],
    ],
  },
  {
    slug: 'end-user-license-agreement-eula',
    from: 'c97a7c730767e821fecdf5078b9eeb9ec6220da5a2ff4455f8d5d874e639b70f',
    to: [
      [
        'shall have exclusive jurisdiction over disputes arising from this Agreement.',
        'shall have jurisdiction over disputes arising from this Agreement. A consumer may also file a complaint with the Consumer Commission for the place where they live or work.',
      ],
    ],
  },
];
