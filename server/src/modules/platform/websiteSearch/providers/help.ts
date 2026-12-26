import type { Types } from 'mongoose';
import { FaqModel } from '@modules/support/faq/faq.model';
import { PolicyModel } from '@modules/content/policy/policy.model';
import { findPublic } from '../websiteSearch.find';
import { plainText, snippetOf } from '../websiteSearch.text';
import type { WebsiteSearchProvider } from '../websiteSearch.types';

/** A FAQ answers the search on the page itself, so more of it is sent than a card's line. */
const ANSWER_CHARS = 600;

interface FaqRow {
  _id: Types.ObjectId;
  question: string;
  answer: string;
}

/** The member FAQs duncit.com/faq shows. */
export const searchFaqs: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const { docs, total } = await findPublic<FaqRow>(
    FaqModel,
    {
      base: { is_active: true, audience: { $ne: 'PARTNERS' } },
      titleFields: ['question'],
      elsewhere: (_word, rx) => [{ answer: rx }],
      sort: { sort_order: 1, _id: -1 },
      select: 'question answer',
    },
    words,
    limit
  );
  const hits = docs.map((faq) => ({
    id: String(faq._id),
    title: faq.question,
    snippet: snippetOf(plainText(faq.answer), words, ANSWER_CHARS),
    url: `${urls.websiteUrl}/faq`,
    image_url: '',
    place: '',
    starts_at: '',
  }));
  return { total, hits };
};

interface PolicyRow {
  _id: Types.ObjectId;
  title: string;
  slug: string;
  content?: string;
}

/** The active policies duncit.com/policies lists, searched through their full wording. */
export const searchPolicies: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const { docs, total } = await findPublic<PolicyRow>(
    PolicyModel,
    {
      base: { is_active: true, slug: { $nin: ['', null] } },
      titleFields: ['title'],
      elsewhere: (_word, rx) => [{ content: rx }],
      sort: { sort_order: 1, title: 1 },
      select: 'title slug content',
    },
    words,
    limit
  );
  const hits = docs.map((policy) => ({
    id: String(policy._id),
    title: policy.title,
    snippet: snippetOf(policy.content, words),
    url: `${urls.websiteUrl}/policy/${encodeURIComponent(policy.slug)}`,
    image_url: '',
    place: '',
    starts_at: '',
  }));
  return { total, hits };
};
