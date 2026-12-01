import { isAppleOrganizationId, isPlayOrganizationId } from '@duncit/regex';
import { z } from 'zod';
import type { AppBuildPlatform } from '../../../app-builds/queries';
import type { MobileDistribution } from '../../queries';

export const SETUP_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'CONFIRMED'] as const;

const MAX_TEXT = 200;

export interface DistributionMessages {
  idFormat: string;
  idTwice: string;
  tooLong: string;
}

/** The server holds each ID to the same shape, and also refuses the identifiers people paste by mistake. */
export const distributionSchema = (platform: AppBuildPlatform, messages: DistributionMessages) => {
  const isId = platform === 'ANDROID' ? isPlayOrganizationId : isAppleOrganizationId;
  const text = z.string().trim().max(MAX_TEXT, messages.tooLong);
  return z
    .object({
      organizations: z.array(
        z.object({
          organization_id: z.string().trim().refine(isId, messages.idFormat),
          name: text,
          description: text,
        })
      ),
      enrollment_status: z.enum(SETUP_STATUSES),
      distribution_status: z.enum(SETUP_STATUSES),
      management_status: z.enum(SETUP_STATUSES),
    })
    .superRefine((values, ctx) => {
      const seen = new Set<string>();
      values.organizations.forEach(({ organization_id: id }, index) => {
        if (seen.has(id)) ctx.addIssue({ code: 'custom', path: ['organizations', index, 'organization_id'], message: messages.idTwice });
        seen.add(id);
      });
    });
};

export type DistributionValues = z.infer<ReturnType<typeof distributionSchema>>;

/** The form's values from the server's record — only what the input takes. */
export const toFormValues = (stored: MobileDistribution): DistributionValues => ({
  organizations: stored.organizations.map(({ organization_id, name, description }) => ({ organization_id, name, description })),
  enrollment_status: stored.enrollment_status,
  distribution_status: stored.distribution_status,
  management_status: stored.management_status,
});
