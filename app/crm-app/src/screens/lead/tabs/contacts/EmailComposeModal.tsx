import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { crmTextToHtml } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { trackMessageLogged } from '@/features/analytics/crmEvents';
import { sanitizeHtml } from '@/components/rich-text';
import type { LeadKind } from '@/features/leads/leadKinds';
import {
  composeDraftKey,
  dropComposeDraft,
  emptyTemplateBody,
  keepComposeDraft,
  LeadEmailFields,
  leadEmailDefaults,
  makeLeadEmailSchema,
  readComposeDraft,
  type LeadEmailValues,
  type TemplateBody,
} from '@/forms/lead-email';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { useAuthStore } from '@/stores/auth.store';
import { errorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import { SheetModal } from '../parts/SheetModal';
import { TabAlert } from '../TabAlert';
import { sendLeadEmail } from './sendLeadEmail';

/** No lead values to fill templates with (the Contacts tab, creator, community and ecomm leads). */
const NO_VALUES: Readonly<Record<string, string>> = {};

export interface ComposeTarget {
  /** Who it is addressed to: the contact's name, else the lead's. */
  displayName: string;
  email?: string | null;
}

/** An email already written (an Ask AI draft), to review, edit and send. */
export interface WrittenEmail {
  /** Tells one written email on the lead from another, to keep each one's edits apart. */
  about: string;
  subject?: string | null;
  bodyHtml?: string | null;
}

interface Props {
  kind: LeadKind;
  id: string;
  /** Open while set. */
  target: ComposeTarget | null;
  leadValues?: Readonly<Record<string, string>>;
  written?: WrittenEmail;
  onClose: () => void;
  /** The server's answer, to show once the sheet has closed. */
  onResult: (message: string, ok: boolean) => void;
}

/** The subject, body and files the chosen mode sends. */
function contentOf(values: LeadEmailValues, template: TemplateBody, defaultSubject: string) {
  if (values.mode === 'template') {
    return {
      subject: template.subject || defaultSubject,
      body: template.html,
      attachments: template.attachments,
    };
  }
  const body = values.mode === 'rich' ? values.rich_html : crmTextToHtml(values.message);
  return { subject: values.subject, body, attachments: [] };
}

function ComposeSheet({
  kind,
  id,
  target,
  leadValues = NO_VALUES,
  written,
  onClose,
  onResult,
}: Readonly<Props & { target: ComposeTarget }>) {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.user?.user_id);
  const to = target.email ?? '';
  const draftKey = composeDraftKey({ userId, kind, id, about: written?.about ?? to });
  const defaultSubject =
    written?.subject || t('crm.compose.regarding', { vars: { name: target.displayName } });
  const resolver = useMemo(() => formResolver<LeadEmailValues>(makeLeadEmailSchema(t)), [t]);
  // What the sheet opens with, fixed while it is open.
  const [opened] = useState(() =>
    leadEmailDefaults(to, defaultSubject, sanitizeHtml(written?.bodyHtml)),
  );
  const [draft] = useState(() => readComposeDraft(draftKey));
  const { control, handleSubmit, getValues, formState } = useForm({
    defaultValues: draft ?? opened,
    resolver,
    mode: 'onTouched',
  });
  const [body, setBody] = useState<TemplateBody>(emptyTemplateBody);
  const [error, setError] = useState<string | null>(null);

  const send = async (values: LeadEmailValues) => {
    setError(null);
    if (values.mode === 'template' && !body.ready) {
      setError(t('crmApp.compose.templateNotReady'));
      return;
    }
    try {
      const result = await sendLeadEmail({
        kind,
        id,
        to: values.to,
        providerId: values.provider_id,
        ...contentOf(values, body, defaultSubject),
      });
      // An email that did not go stays, to try again without writing it twice.
      if (result.ok) {
        dropComposeDraft(draftKey);
        trackMessageLogged(kind, id, 'email');
      } else keepComposeDraft(draftKey, values, opened);
      onResult(result.message ?? t('crm.compose.done'), result.ok);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    }
  };
  const close = () => {
    keepComposeDraft(draftKey, getValues(), opened);
    onClose();
  };
  const discard = () => {
    dropComposeDraft(draftKey);
    onClose();
  };

  const busy = formState.isSubmitting;
  return (
    <SheetModal
      open
      title={t('crm.compose.emailTitle', { vars: { name: target.displayName } })}
      busy={busy}
      onClose={close}
      testID="compose-email"
      footer={
        <>
          <DuncitButton
            label={t('shell.common.cancel')}
            onPress={discard}
            variant="ghost"
            disabled={busy}
            testID="compose-cancel"
          />
          <DuncitButton
            label={busy ? t('crm.compose.sending') : t('crm.compose.sendEmail')}
            onPress={() =>
              fireAndForget(handleSubmit(send)(), logs.crmApp, 'crm-app/EmailComposeModal', 'send')
            }
            loading={busy}
            testID="compose-send"
          />
        </>
      }
    >
      {draft ? (
        <TabAlert tone="info" testID="compose-draft-restored">
          {t('crmApp.compose.draftRestored')}
        </TabAlert>
      ) : null}
      {error ? <AuthAlert message={error} testID="compose-error" /> : null}
      <LeadEmailFields
        control={control}
        entity={kind}
        leadName={target.displayName}
        leadValues={leadValues}
        onBody={setBody}
      />
    </SheetModal>
  );
}

/**
 * The portal's email compose window on a phone: a sheet with the provider, the
 * address, a template, a plain or a rich message, and Send. Closing it (or
 * back) keeps what was written for the next time it opens for the same email,
 * like the portal's minimised window; Cancel and a sent email start afresh.
 */
export function EmailComposeModal(props: Readonly<Props>) {
  if (!props.target) return null;
  return <ComposeSheet {...props} target={props.target} />;
}
