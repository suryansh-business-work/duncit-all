import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { LIMITS } from '../limits';
import { COMPETITOR_STATUSES, type Business, type Competitor, type CompetitorStatus } from '../types';

/** What the fields hold: the links are typed one to a line. */
export interface CompetitorFormValues {
  name: string;
  description: string;
  notes: string;
  city: string;
  business_ids: string[];
  status: CompetitorStatus;
  links: string;
}

/** The lines of the links box, without the empty ones. */
export const linkLines = (links: string): string[] => links.split('\n').map((line) => line.trim()).filter(Boolean);

export const competitorSchema = (t: Translate = fallbackT) => {
  const atMost = (max: number) => t('marketing.competitors.form.tooLong', { vars: { max: String(max) } });
  return z.object({
    name: z.string().trim().min(LIMITS.name.min, t('marketing.competitors.form.nameShort')).max(LIMITS.name.max, atMost(LIMITS.name.max)),
    description: z.string().trim().max(LIMITS.description, atMost(LIMITS.description)),
    notes: z.string().trim().max(LIMITS.notes, atMost(LIMITS.notes)),
    city: z.string().trim().max(LIMITS.city, atMost(LIMITS.city)),
    business_ids: z.array(z.string()).min(1, t('marketing.competitors.form.pickBusiness')),
    status: z.enum(COMPETITOR_STATUSES),
    links: z
      .string()
      .refine((value) => linkLines(value).length <= LIMITS.links, t('marketing.competitors.form.tooManyLinks', { vars: { max: String(LIMITS.links) } }))
      .refine((value) => linkLines(value).every((line) => line.length <= LIMITS.link), atMost(LIMITS.link)),
  });
};

type Editable = Pick<Competitor, 'name' | 'description' | 'notes' | 'city' | 'business_ids' | 'status'>;

export const toCompetitorValues = (competitor: Editable | null, businessId: string): CompetitorFormValues => ({
  name: competitor?.name ?? '',
  description: competitor?.description ?? '',
  notes: competitor?.notes ?? '',
  city: competitor?.city ?? '',
  business_ids: competitor ? [...competitor.business_ids] : [businessId],
  status: competitor?.status ?? 'ACTIVE',
  links: '',
});

/** The links are read when a competitor is added; later ones are added one by one. */
export function toCompetitorInput(values: CompetitorFormValues, isNew: boolean) {
  const { links, ...rest } = values;
  return isNew ? { ...rest, links: linkLines(links) } : rest;
}

export interface CompetitorFormProps {
  /** Null to add one. */
  competitor: Editable | null;
  businesses: readonly Business[];
  /** The business the page is on: what a new competitor starts in. */
  businessId: string;
  busy: boolean;
  onSubmit: (values: CompetitorFormValues) => Promise<boolean>;
  onCancel: () => void;
}
