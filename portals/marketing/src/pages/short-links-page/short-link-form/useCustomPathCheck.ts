import { useQuery } from '@apollo/client/react';
import type { ShortLinkCodeCheck } from '@duncit/gql-types';
import { useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SHORT_LINK_CODE_CHECK } from '../queries';
import { isCustomPath, normaliseCustomPath } from './short-link-path';

export interface CustomPathCheckState {
  /** The server's answer for exactly the path now in the field; null while none is known. */
  check: Pick<ShortLinkCodeCheck, 'code' | 'available' | 'problem' | 'short_url'> | null;
  checking: boolean;
  error: string | null;
}

/**
 * Whether the path typed for a new link is free, asked of the server once the
 * typing settles on a well-formed path. Only the server knows the other links
 * and the website's pages, and it answers create with the same rule, so a path
 * shown as free here is the one create accepts.
 */
export function useCustomPathCheck(raw: string): CustomPathCheckState {
  const { t } = useTranslation();
  const current = normaliseCustomPath(raw);
  const settled = useDebouncedValue(current, 400);
  const ready = isCustomPath(settled);
  const { data, loading, error } = useQuery<{ shortLinkCodeCheck: ShortLinkCodeCheck }>(SHORT_LINK_CODE_CHECK, {
    variables: { code: settled },
    skip: !ready,
    fetchPolicy: 'network-only',
  });
  // An answer for a path the field has moved on from says nothing about this one.
  const fresh = ready && settled === current;
  return {
    check: fresh && !loading ? (data?.shortLinkCodeCheck ?? null) : null,
    checking: isCustomPath(current) && (!fresh || loading),
    error: fresh && error ? parseApiError(error, t('marketing.shortLinks.customPathCheckFailed')) : null,
  };
}
