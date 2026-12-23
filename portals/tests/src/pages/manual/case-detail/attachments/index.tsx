import { useState } from 'react';
import { Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import type { ManualCase } from '../../shared/types';
import { useSectionSave } from '../useSaveCase';
import AttachmentGallery from './AttachmentGallery';
import CaseAttachmentsForm from './case-attachments.form';

interface Props {
  record: ManualCase;
}

/** The pictures and videos uploaded to a case — shown as evidence, edited in place, saved on their own. */
export default function CaseAttachments({ record }: Readonly<Props>) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const { state, save } = useSectionSave(record, 'CaseAttachments');
  const title = t('testsManual.field.attachments');

  let body = (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {t('testsManual.attachments.empty')}
    </Typography>
  );
  if (editing) {
    body = (
      <CaseAttachmentsForm
        initial={record.attachments}
        state={state}
        onCancel={() => setEditing(false)}
        onSubmit={async (attachments) => {
          if (await save({ attachments })) setEditing(false);
        }}
      />
    );
  } else if (record.attachments.length > 0) {
    body = <AttachmentGallery urls={record.attachments} />;
  }

  return (
    <SectionCard
      title={title}
      action={
        editing ? undefined : (
          <DuncitButton
            size="small"
            startIcon={<EditOutlinedIcon />}
            onClick={() => setEditing(true)}
            aria-label={t('testsManual.detail.editSection', { vars: { section: title } })}
          >
            {t('shell.common.edit')}
          </DuncitButton>
        )
      }
    >
      {body}
    </SectionCard>
  );
}
