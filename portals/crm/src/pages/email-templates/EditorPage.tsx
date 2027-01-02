import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Box, CircularProgress, Snackbar, Stack, Typography } from '@mui/material';
import { BackButton, useHeldValue } from '@duncit/ui';
import { useEmailTemplateEditor } from './useEmailTemplateEditor';
import TemplateEditorPanel from './TemplateEditorPanel';
import SendTestDialog from './SendTestDialog';
import { ConfirmDialog } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';

/** CRM → Email Templates → editor (MJML source + live preview) for one template. */
export default function EmailTemplateEditorPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const editor = useEmailTemplateEditor(id);
  const snack = useHeldValue(editor.snack);
  const [testOpen, setTestOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const back = () => navigate('/email-templates');

  if (editor.loading && !editor.draft) {
    return (
      <Stack
        sx={{
          alignItems: "center",
          py: 6
        }}><CircularProgress /></Stack>
    );
  }
  if (!editor.draft) {
    return (
      <Stack spacing={2}>
        <BackButton onClick={back} sx={{ alignSelf: 'flex-start' }}>{t('crm.emailTemplates.backToTemplates')}</BackButton>
        <Alert severity="info">{t('crm.emailTemplates.templateNotFound')}</Alert>
      </Stack>
    );
  }

  return (
    <Stack spacing={2} sx={{ minHeight: 0 }}>
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          alignItems: "center",
          flexWrap: "wrap"
        }}>
        <BackButton onClick={back}>{t('crm.emailTemplates.backToTemplates')}</BackButton>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>
          <code>{editor.draft.slug}</code>
        </Typography>
      </Stack>

      <TemplateEditorPanel
        draft={editor.draft}
        setDraft={editor.setDraft}
        dirty={editor.dirty}
        busy={editor.busy}
        tab={editor.tab}
        setTab={editor.setTab}
        previewHtml={editor.previewHtml}
        previewErrors={editor.previewErrors}
        detected={editor.detected}
        onValidate={editor.validateMjml}
        onImportDetected={editor.importDetected}
        onAddVariable={editor.addVariable}
        onRemoveVariable={editor.removeVariable}
        onImagesChange={editor.setImages}
        onAttachmentsChange={editor.setAttachments}
        onSave={editor.save}
        onDelete={() => setConfirmDelete(true)}
        onSendTest={() => setTestOpen(true)}
      />

      <SendTestDialog
        open={testOpen}
        templateId={editor.draft.template_id}
        varsJson={editor.varsJson}
        onClose={() => setTestOpen(false)}
        onResult={(kind, msg) => editor.setSnack({ kind, msg })}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={t('crm.emailTemplates.deleteTemplate')}
        message={t('crm.emailTemplates.deleteTemplateMessage', { vars: { name: editor.draft.name } })}
        confirmLabel={t('shell.common.delete')}
        destructive
        busyLabel={t('crm.common.working')}
        loading={editor.deleting}
        onConfirm={async () => { await editor.remove(); setConfirmDelete(false); back(); }}
        onClose={() => setConfirmDelete(false)}
      />

      <Snackbar open={!!editor.snack} autoHideDuration={4000} onClose={() => editor.setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        {snack ? <Alert severity={snack.kind} onClose={() => editor.setSnack(null)}>{snack.msg}</Alert> : undefined}
      </Snackbar>
    </Stack>
  );
}
