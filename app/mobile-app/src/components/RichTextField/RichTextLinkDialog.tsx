import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { RICH_TEXT_LINK } from '@duncit/regex';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  testID: string;
  /** The link under the cursor, or '' to add one. */
  currentUrl: string;
  onApply: (url: string) => void;
  onClose: () => void;
}

/** Asks for the address a piece of text links to. Mounted only while it is open. */
export function RichTextLinkDialog({ testID, currentUrl, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      z.object({ link_url: z.string().trim().regex(RICH_TEXT_LINK, t('shell.richText.linkHint')) }),
    [t],
  );
  const { control, handleSubmit } = useForm<{ link_url: string }>({
    resolver: formResolver<{ link_url: string }>(schema),
    defaultValues: { link_url: currentUrl },
  });
  const apply = () => fireAndForget(handleSubmit(({ link_url }) => onApply(link_url))());
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID={`${testID}-link`}
      title={t('shell.richText.linkTitle')}
      closeLabel={t('shell.richText.cancel')}
      footer={
        <ConfirmFooter
          cancelLabel={t('shell.richText.cancel')}
          confirmLabel={t('shell.richText.applyLink')}
          busy={false}
          destructive={false}
          cancelTestID={`${testID}-link-cancel`}
          confirmTestID={`${testID}-link-apply`}
          onCancel={onClose}
          onConfirm={apply}
        />
      }
    >
      <FormTextField
        control={control}
        name="link_url"
        label={t('shell.richText.linkLabel')}
        hint={t('shell.richText.linkHint')}
        autoCapitalize="none"
        keyboardType="url"
        onSubmitEditing={apply}
      />
    </DuncitDialog>
  );
}
