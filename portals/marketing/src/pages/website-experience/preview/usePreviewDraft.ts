import { useEffect, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { WebsiteExperienceDraftInput } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { EXPERIENCE_DRAFT, type DraftData } from '../queries';
import { parseJson } from '../registry';

export const DRAFT_DEBOUNCE_MS = 300;

export interface PreviewDraft {
  /** What the website would be sent, or null until it is known: the saved work is shown meanwhile. */
  config: unknown;
  /** Why the newest change is not drawn; the last one that was stays on screen. */
  error: string | null;
  pending: boolean;
}

/** The configuration of unsaved work, asked for once typing has settled. An answer to an older question is dropped. */
export function usePreviewDraft(input: WebsiteExperienceDraftInput | null): PreviewDraft {
  const client = useApolloClient();
  const asked = input ? JSON.stringify(input) : '';
  const settled = useDebouncedValue(asked, DRAFT_DEBOUNCE_MS);
  const [config, setConfig] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState('');

  useEffect(() => {
    if (!settled) return undefined;
    let current = true;
    const ask = async () => {
      try {
        const { data } = await client.query<DraftData>({ query: EXPERIENCE_DRAFT, variables: { input: JSON.parse(settled) }, fetchPolicy: 'no-cache' });
        if (!current) return;
        setConfig(parseJson<unknown>(data?.websiteExperienceDraft, null));
        setError(null);
      } catch (error_) {
        if (current) setError(parseApiError(error_));
      }
      if (current) setAnswered(settled);
    };
    fireAndForget(ask(), logs.portal.marketing, 'website-experience', 'draft');
    return () => {
      current = false;
    };
  }, [client, settled]);

  return { config: input ? config : null, error: input ? error : null, pending: asked !== answered };
}
