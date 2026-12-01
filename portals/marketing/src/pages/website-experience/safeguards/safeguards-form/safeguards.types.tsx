import { z } from 'zod';
import type { WebsiteExperienceSafeguardsInput, WebsiteExperienceSettings } from '@duncit/gql-types';
import { fallbackT, type Translate } from '@duncit/shell';
import { wholeNumber } from '../../component-form';

/** The numbers as they are typed. */
export interface SafeguardsFormValues {
  cooldown_seconds: string;
  max_intrusive: string;
}

/** The server's own limits. */
export const SAFEGUARD_LIMITS = { cooldown_seconds: [0, 600], max_intrusive: [0, 10] } as const;

export const safeguardsSchema = (t: Translate = fallbackT) =>
  z.object({
    cooldown_seconds: wholeNumber(t, SAFEGUARD_LIMITS.cooldown_seconds),
    max_intrusive: wholeNumber(t, SAFEGUARD_LIMITS.max_intrusive),
  });

export const toSafeguardsValues = ({ cooldown_seconds, max_intrusive }: Pick<WebsiteExperienceSettings, 'cooldown_seconds' | 'max_intrusive'>): SafeguardsFormValues => ({
  cooldown_seconds: String(cooldown_seconds),
  max_intrusive: String(max_intrusive),
});

export const toSafeguardsInput = (values: SafeguardsFormValues): WebsiteExperienceSafeguardsInput => ({
  cooldown_seconds: Number(values.cooldown_seconds),
  max_intrusive: Number(values.max_intrusive),
});

export interface SafeguardsFormProps {
  settings: Pick<WebsiteExperienceSettings, 'cooldown_seconds' | 'max_intrusive'>;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (input: WebsiteExperienceSafeguardsInput) => void;
  onCancel: () => void;
}
