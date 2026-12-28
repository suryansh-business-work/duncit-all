import { GraphQLError } from 'graphql';
import { policyContentHash } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { StorePageModel } from './storePage.model';
import { StorePolicyVersionModel, type StorePolicyKind } from './storePolicyVersion.model';
import type { IStoreSettings } from './storeSettings.model';
import { toObjectId } from './store.shared';

/**
 * The store's policy wording: naming what it says now, keeping every version
 * it has had, and writing down which one a buyer accepted.
 */
export interface StorePolicyWording {
  kind: StorePolicyKind;
  slug: string;
  title?: string;
  content: string;
}

/** The store's own pages a buyer agrees to at checkout, next to the built-in policies. */
const CHECKOUT_PAGE_SLUGS = ['privacy', 'privacy-policy', 'cancellation', 'cancellation-policy'];

type PolicyFields = Pick<IStoreSettings, 'terms_html' | 'shipping_policy_html' | 'returns_policy_html' | 'about_html'>;

const stated = (list: StorePolicyWording[]) => list.filter((p) => p.content.trim() !== '');

/** The policies written in the store settings, blank ones left out. */
export const settingsWording = (s: PolicyFields): StorePolicyWording[] =>
  stated([
    { kind: 'POLICY', slug: 'terms', content: s.terms_html },
    { kind: 'POLICY', slug: 'shipping', content: s.shipping_policy_html },
    { kind: 'POLICY', slug: 'returns', content: s.returns_policy_html },
    { kind: 'POLICY', slug: 'about', content: s.about_html },
  ]);

/** A Mongo duplicate-key error: another request recorded the same wording first. */
const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/**
 * Keep each wording, once. Safe to call any number of times, at the same time,
 * with the same text: the first call writes it and every other one changes
 * nothing. `userId` is who saved it; leave it out when it was only read.
 */
export async function recordStorePolicyWording(list: readonly StorePolicyWording[], userId?: string | null): Promise<void> {
  for (const wording of stated([...list])) {
    const content_hash = policyContentHash(wording.content);
    const key = { kind: wording.kind, slug: wording.slug, content_hash };
    const first = {
      title: wording.title ?? '',
      content: wording.content,
      first_seen_at: new Date(),
      first_seen_by: toObjectId(userId),
    };
    try {
      await StorePolicyVersionModel.updateOne(key, { $setOnInsert: first }, { upsert: true });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
    }
  }
}

/** Everything a buyer agrees to when placing an order, as it reads now. */
async function checkoutWording(settings: PolicyFields): Promise<StorePolicyWording[]> {
  const pages = await StorePageModel.find({ slug: { $in: CHECKOUT_PAGE_SLUGS }, is_active: true })
    .select('slug title content_html')
    .sort({ slug: 1 })
    .lean();
  return [
    ...settingsWording(settings).filter((p) => p.slug !== 'about'),
    ...stated(pages.map((p) => ({ kind: 'PAGE' as const, slug: p.slug, title: p.title, content: p.content_html }))),
  ];
}

const hashAll = (list: readonly StorePolicyWording[]) =>
  list.length === 0
    ? ''
    : policyContentHash(list.map((p) => `${p.kind}:${p.slug}:${policyContentHash(p.content)}`).join('\n'));

/** What checkout links to, and one hash naming all of that wording together. */
export async function checkoutPolicies(settings: PolicyFields) {
  const wording = await checkoutWording(settings);
  return {
    terms_hash: hashAll(wording),
    checkout_policies: wording.map((p) => ({ slug: p.slug, title: p.title ?? '' })),
  };
}

/**
 * The buyer's agreement as the payment keeps it. `shownHash` is what the
 * checkout page was showing: a different one means the wording changed under
 * them, so they are asked to read it again. A checkout page from before this
 * sends none, and its order says so by carrying no acceptance.
 */
export async function acceptCheckoutPolicies(settings: PolicyFields, shownHash: string | null | undefined) {
  if (!shownHash) return null;
  const wording = await checkoutWording(settings);
  const terms_hash = hashAll(wording);
  if (terms_hash !== shownHash) {
    throw new GraphQLError('Our policies changed while you were here. Read them again, then place your order.', {
      extensions: { code: 'TERMS_CHANGED' },
    });
  }
  await recordStorePolicyWording(wording);
  return {
    terms_hash,
    accepted_at: new Date(),
    policies: wording.map((p) => ({ kind: p.kind, slug: p.slug, content_hash: policyContentHash(p.content) })),
  };
}
