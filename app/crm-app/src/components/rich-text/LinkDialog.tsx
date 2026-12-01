import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { fireAndForget, logs } from '@duncit/logs';

import { FormDialog } from '@/components/email-templates/FormDialog';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { isRichTextLink } from './sanitizeHtml';

/** The portal's link rule: a complete http, https, mailto or tel address. */
const makeLinkSchema = (message: string) =>
  z.object({ url: z.string().trim().refine(isRichTextLink, message) });
type LinkValues = z.infer<ReturnType<typeof makeLinkSchema>>;

interface Props {
  /** The link under the caret, '' when there is none. */
  currentUrl: string;
  onApply: (url: string) => void;
  onClose: () => void;
}

/** The portal editor's link dialog; mounted while it is open, so it always starts from the caret's link. */
export function LinkDialog({ currentUrl, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const hint = t('shell.richText.linkHint');
  const resolver = useMemo(() => formResolver<LinkValues>(makeLinkSchema(hint)), [hint]);
  const { control, handleSubmit } = useForm({
    defaultValues: { url: currentUrl },
    resolver,
    mode: 'onSubmit',
  });
  const apply = handleSubmit(({ url }) => onApply(url));
  return (
    <FormDialog
      open
      title={t('shell.richText.linkTitle')}
      submitLabel={t('shell.richText.applyLink')}
      cancelLabel={t('shell.richText.cancel')}
      onSubmit={() => fireAndForget(apply(), logs.crmApp, 'crm-app/LinkDialog', 'apply')}
      onCancel={onClose}
      testID="rich-text-link-dialog"
    >
      <TextField
        control={control}
        name="url"
        label={t('shell.richText.linkLabel')}
        hint={hint}
        keyboardType="email-address"
        testID="rich-text-link-url"
      />
    </FormDialog>
  );
}
