import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';
import { crmInterpolateTemplate, crmStripPlaceholders } from '@duncit/utils';

import {
  CrmAppComposeRenderDocument,
  type CrmAppComposeTemplatesDocument,
} from '@/graphql/leadTabs';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { emptyTemplateBody, type TemplateBody } from './lead-email.types';

export type ComposeTemplate = ResultOf<
  typeof CrmAppComposeTemplatesDocument
>['crmEmailTemplates'][number];

/** How long the composer waits after the last edit before rendering the template again. */
const RENDER_DELAY_MS = 500;

interface Rendered {
  /** The email as it will be sent, for the preview. */
  html: string;
  /** The renderer's warnings. */
  errors: string[];
}

const NOTHING: Rendered = { html: '', errors: [] };

/**
 * Renders the picked template with the lead's values under the edited ones —
 * the portal's TemplateBodyPicker: subject filled, leftover placeholders
 * stripped so no raw slug is ever sent. Reports the body through `onBody` and
 * returns what it rendered.
 */
export function useTemplateBody(
  template: ComposeTemplate | null,
  vars: Readonly<Record<string, string>>,
  leadValues: Readonly<Record<string, string>>,
  onBody: (body: TemplateBody) => void,
): Rendered {
  const { t } = useTranslation();
  const [rendered, setRendered] = useState<Rendered>(NOTHING);
  // Compared by value: the form hands over the same values in a new object.
  const merged = JSON.stringify({ ...leadValues, ...vars });

  useEffect(() => {
    // Nothing is ready to send until this template, with these values, has rendered.
    onBody(emptyTemplateBody);
    if (!template) return undefined;
    let alive = true;
    const subject = crmInterpolateTemplate(
      template.subject,
      JSON.parse(merged) as Record<string, string>,
    );
    const attachments = template.attachments.map(({ url, name }) => ({ url, name }));
    const render = async () => {
      try {
        const data = await gqlRequest(CrmAppComposeRenderDocument, {
          mjml: template.mjml,
          vars: merged,
        });
        if (!alive) return;
        const html = crmStripPlaceholders(data.renderCrmEmailTemplate.html);
        setRendered({ html, errors: data.renderCrmEmailTemplate.errors });
        onBody({ subject, html, ready: Boolean(html), attachments });
      } catch (err) {
        if (!alive) return;
        setRendered({ html: '', errors: [errorMessage(err, t('crmApp.common.loadFailed'))] });
        onBody({ subject, html: '', ready: false, attachments });
      }
    };
    const timer = setTimeout(
      () => fireAndForget(render(), logs.crmApp, 'crm-app/useTemplateBody', 'render'),
      RENDER_DELAY_MS,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [template, merged, onBody, t]);

  return template ? rendered : NOTHING;
}
