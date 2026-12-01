import { useEffect, useRef, useState } from 'react';

import { CrmAppImproveRichTextDocument } from '@/graphql/richText';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { htmlToText } from './htmlText';
import { sanitizeHtml } from './sanitizeHtml';

/**
 * One-tap "Improve with AI" on a rich body — the portal editor's action. An
 * answer that arrives after the editor closed is dropped, so it never replaces
 * a text the person has moved on from.
 */
export function useImproveRichText(
  html: string,
  context: string,
  onImproved: (html: string) => void,
) {
  const { t } = useTranslation();
  const [improving, setImproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const improve = async () => {
    if (improving || !htmlToText(html)) return;
    setError(null);
    setImproving(true);
    try {
      const { aiImproveRichText } = await gqlRequest(CrmAppImproveRichTextDocument, {
        input: { html, context },
      });
      if (!open.current) return;
      const improved = sanitizeHtml(aiImproveRichText.trim());
      if (htmlToText(improved)) onImproved(improved);
      else setError(t('shell.richText.improveError'));
    } catch (err) {
      setError(errorMessage(err, t('shell.richText.improveError')));
    } finally {
      setImproving(false);
    }
  };

  return { improve, improving, improveError: error, clearImproveError: () => setError(null) };
}
