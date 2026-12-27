import { z } from 'zod';
import type { SocialBoostCity, SocialBoostGoal, SocialBoostInput, SocialBoostablePost } from '@duncit/gql-types';
import type { Translate } from '@duncit/shell';
import { HTTPS_URL } from '@duncit/regex';

/** The server's own limits (boost.input.ts), said here before anything is sent. */
export const BOOST_LIMITS = { maxDays: 30, minAge: 18, maxAge: 65, maxCities: 25 } as const;
const DEFAULT_DAILY = 150;

export interface BoostFormValues {
  post: string;
  goal: SocialBoostGoal;
  link_url: string;
  daily_budget: string;
  days: string;
  cities: SocialBoostCity[];
  age_min: string;
  age_max: string;
}

export const boostInitialValues = (dailyCap: number): BoostFormValues => ({
  post: '',
  goal: 'REACH',
  link_url: '',
  daily_budget: String(Math.min(DEFAULT_DAILY, dailyCap)),
  days: '3',
  cities: [],
  age_min: '18',
  age_max: '45',
});

export const postKey = (post: Pick<SocialBoostablePost, 'account_id' | 'media_id'>) => `${post.account_id}|${post.media_id}`;

const whole = (min: number, max: number, message: string) => z.coerce.number().int(message).min(min, message).max(max, message);

export const buildBoostSchema = (t: Translate, dailyCap: number) => {
  const age = whole(
    BOOST_LIMITS.minAge,
    BOOST_LIMITS.maxAge,
    t('marketing.boosts.ageInvalid', { vars: { min: BOOST_LIMITS.minAge, max: BOOST_LIMITS.maxAge } })
  );
  return z
    .object({
      post: z.string().min(1, t('marketing.boosts.postRequired')),
      goal: z.enum(['REACH', 'TRAFFIC']),
      link_url: z
        .string()
        .trim()
        .refine((link) => link === '' || HTTPS_URL.test(link), t('marketing.boosts.linkInvalid')),
      daily_budget: whole(1, dailyCap, t('marketing.boosts.dailyBudgetInvalid', { vars: { cap: dailyCap } })),
      days: whole(1, BOOST_LIMITS.maxDays, t('marketing.boosts.daysInvalid', { vars: { max: BOOST_LIMITS.maxDays } })),
      cities: z
        .array(z.object({ key: z.string(), name: z.string(), region: z.string() }))
        .min(1, t('marketing.boosts.citiesRequired'))
        .max(BOOST_LIMITS.maxCities),
      age_min: age,
      age_max: age,
    })
    .refine((v) => v.age_min <= v.age_max, { path: ['age_max'], message: t('marketing.boosts.ageOrder') })
    .refine((v) => v.goal !== 'TRAFFIC' || v.link_url !== '', { path: ['link_url'], message: t('marketing.boosts.linkRequired') });
};

export function toBoostInput(values: BoostFormValues, requestId: string): SocialBoostInput {
  const [account_id, media_id] = values.post.split('|');
  return {
    request_id: requestId,
    account_id,
    media_id,
    goal: values.goal,
    link_url: values.link_url.trim(),
    daily_budget: Number(values.daily_budget),
    days: Number(values.days),
    cities: values.cities.map(({ key, name, region }) => ({ key, name, region })),
    age_min: Number(values.age_min),
    age_max: Number(values.age_max),
  };
}

export interface BoostPostFormProps {
  posts: SocialBoostablePost[];
  currency: string;
  dailyCap: number;
  submitting: boolean;
  onSubmit: (values: BoostFormValues) => void;
}
