import { logs } from '@observability/log';
import { getStoreSettings, StoreSettingsModel } from '@modules/commerce/store/storeSettings.model';
import { StorePageModel } from '@modules/commerce/store/storePage.model';
import { recordStorePolicyWording } from '@modules/commerce/store/store.policyVersions';
import { policyContentHash } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { rewordText, type Passage } from '@utils/rewording';

/**
 * The pet store's own policy wording, corrected for the Consumer Protection
 * (E-Commerce) Rules 2020 as amended in 2026.
 *
 * Kept apart from Duncit's policies: the store has its own terms, its own
 * Grievance Officer and its own complaint desk.
 */
const link = (path: string, text: string) => `<a href="${path}">${text}</a>`;

const COMPLAINTS =
  '<h3>Complaints</h3>' +
  `<p>If we have not solved a problem with your order, you can complain to the store's Grievance Officer on the ${link('/grievance', 'complaint page')}. ` +
  'You get a complaint number at once, an acknowledgement within 48 hours, and a decision within 28 days.</p>' +
  '<p>You can also call the National Consumer Helpline on 1915, or go to a Consumer Commission.</p>' +
  `<p>The seller's details and the name of the Grievance Officer are on the ${link('/legal', 'legal page')}.</p>`;

type StoreWording = 'returns_policy_html' | 'terms_html';

interface StoreRewording {
  field: StoreWording;
  /** The name the store's wording history keeps this policy under. */
  slug: string;
  /** sha256 of each wording this was written against. Any other wording is the store's own and is left alone. */
  from: readonly string[];
  to: readonly Passage[];
}

export const STORE_REWORDINGS: readonly StoreRewording[] = [
  {
    field: 'returns_policy_html',
    slug: 'returns',
    from: ['31de55764aa7309cd1f162a94ddaa51c6970d42bdb4daa3bdbcf7a9f53dfce4f'],
    to: [
      [
        '<li><p>A wrong item or variant.</p></li>',
        '<li><p>A wrong item or variant.</p></li><li><p>Items that are defective, fake or not as described on the product page.</p></li><li><p>Items that arrived much later than the delivery time we gave you.</p></li>',
      ],
      [
        '<li><p>Items returned after the 7-day window.</p></li></ul>',
        '<li><p>Items returned after the return window shown on the product page.</p></li></ul><p>These limits do not apply to an item that is defective, fake, wrong, expired or not as described. If you notice such a problem later, or on a pack you have already opened, tell us and we will not refuse it.</p>',
      ],
      [
        'Shipping and COD fees are refunded only when the item was damaged, wrong or expired.',
        'Shipping and COD fees are also refunded when the item was damaged, defective, fake, wrong, expired, late or not as described.',
      ],
      [
        'You can cancel an order from My orders until it has been shipped.',
        'You can cancel an order from My orders until it has been shipped. There is no cancellation charge, and you get back everything you paid.',
      ],
      ['<p>Questions? Write to', `${COMPLAINTS}<p>Questions? Write to`],
    ],
  },
  {
    field: 'terms_html',
    slug: 'terms',
    from: [
      '4af56cdb861a2cca2ee7c8b95f7b2456c1b0cae8fa982e3e7c38b78e6a7ce164',
      '3007f118039e3f474d19eb277604a0bad2c1d42cdef760047307a982b3379884',
    ],
    to: [
      [
        'operated by Duncit. By placing an order you agree to them.',
        `operated by Duncit. By placing an order you agree to them. The seller's registered details are on the ${link('/legal', 'legal page')}. The pet store is separate from Duncit pods and events, which have their own terms.`,
      ],
      [
        'All prices are in Indian Rupees and include applicable taxes unless stated otherwise.',
        'All prices are in Indian Rupees and include any tax that applies. The delivery charge, any cash on delivery fee and the full amount are shown before you place the order.',
      ],
      [
        "Offers can't be combined unless stated, have no cash value, and may be withdrawn if misused.",
        "Offers can't be combined unless stated, have no cash value, and may be withdrawn if misused. Withdrawing an offer does not change an order you have already placed.",
      ],
      [
        'Our liability for any order is limited to the amount you paid for it.',
        'Our liability for any order is limited to the amount you paid for it. This does not limit a right you have under the Consumer Protection Act, 2019, or our liability for harm caused by a defective product.',
      ],
      [
        'Disputes are subject to the courts of Ghaziabad, Uttar Pradesh.',
        'Disputes are subject to the courts of Ghaziabad, Uttar Pradesh. If you are a consumer, you may also file a complaint with the Consumer Commission for the place where you live or work.',
      ],
      ['<h3>Contact</h3>', `${COMPLAINTS}<h3>Contact</h3>`],
    ],
  },
];

export const STORE_PRIVACY_PAGE = {
  slug: 'privacy-policy',
  title: 'Privacy policy',
  content_html:
    '<h2>Privacy policy</h2>' +
    '<p>This page explains how the Duncit Pet Store uses your details when you browse or buy on ecomm.duncit.com.</p>' +
    '<h3>What we collect</h3><ul>' +
    '<li><p>Your name, phone number, email and delivery address, so that we can deliver your order and reach you about it.</p></li>' +
    '<li><p>Your orders, returns, complaints and messages to us.</p></li>' +
    '<li><p>Details about your pet, only if you add them.</p></li>' +
    '<li><p>Basic details about your device and how you use the store. Optional cookies are used only if you allow them.</p></li></ul>' +
    '<p>Online payments are handled by our payment gateway. We never see or store your full card details.</p>' +
    '<h3>Who gets your details</h3>' +
    '<p>We share only what is needed with the courier who delivers your order, the payment gateway, and the services that send our messages and run the store. We share details with an authority when the law requires it. We do not sell your details.</p>' +
    '<h3>Offers and news</h3>' +
    '<p>We need to send you messages about your orders. Offers and news are separate, and you can stop them at any time without affecting your orders.</p>' +
    '<h3>How long we keep them</h3>' +
    '<p>We keep order and payment records for as long as tax and consumer law require. Other details are deleted when they are no longer needed.</p>' +
    '<h3>Your choices</h3>' +
    `<p>You can ask to see, correct or delete your details, or take back a permission you gave. Raise a request on the ${link('/grievance', 'complaint page')} and choose Privacy. The name of the Grievance Officer is on the ${link('/legal', 'legal page')}.</p>`,
  show_in_footer: true,
  is_active: true,
} as const;

/**
 * Put the corrected wording in place of the wording it corrects, and add the
 * privacy page when the store has none. Wording the store edited itself always
 * wins, so this is safe on every start.
 */
export async function applyStoreWording(): Promise<{ reworded: StoreWording[]; page_added: boolean }> {
  const settings = await getStoreSettings();
  const reworded: StoreWording[] = [];
  for (const { field, slug, from, to } of STORE_REWORDINGS) {
    const current = settings[field];
    if (!from.includes(policyContentHash(current))) continue;
    const next = rewordText(current, to);
    // Buyers ordered under the old words, so they are kept before being replaced.
    await recordStorePolicyWording([{ kind: 'POLICY', slug, content: current }]);
    // Matched on the old text too, so an edit saved a moment ago is not lost.
    const saved =
      next !== null &&
      (await StoreSettingsModel.updateOne({ _id: settings._id, [field]: current }, { $set: { [field]: next } }));
    if (saved && saved.modifiedCount === 1) reworded.push(field);
    else logs.server.warn('store-legal', 'applyStoreWording', { field, msg: 'wording not changed' });
  }
  const page = await StorePageModel.updateOne(
    { slug: STORE_PRIVACY_PAGE.slug },
    { $setOnInsert: STORE_PRIVACY_PAGE },
    { upsert: true }
  );
  return { reworded, page_added: page.upsertedCount === 1 };
}
