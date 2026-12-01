import type { CrmSocialLink } from '../../api/crm.types';

/**
 * The social links rules live in @duncit/forms/schemas and their cleaning in
 * @duncit/utils, both shared with the Duncit CRM app; re-exported here under
 * the names the portal forms import.
 */
export { isWebUrl, SOCIAL_LINK_MAX, SOCIAL_NAME_MAX, socialLinksSchema, withSocialLinks } from '@duncit/forms/schemas';

export { crmCleanSocialLinks as cleanSocialLinks, crmSocialLinksToForm as socialLinksToForm } from '@duncit/utils';

export const emptySocialLink: CrmSocialLink = { name: '', url: '' };
