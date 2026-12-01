import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Dialog, DialogActions, DialogContent, DialogTitle, Grid, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { FROM_TEMPLATE, TEMPLATES } from '../../graphql/operations';
import type { Template } from '../../lib/types';
import { useAction } from '../../lib/useAction';

/** Ready-made workflows. The copy is a draft to look at and change. */
export default function TemplatesDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { act, busy } = useAction();
  const { data, loading, error } = useQuery<{ workflowTemplates: Template[] }>(TEMPLATES);
  const use = async (key: string) => {
    const made = await act<{ createWorkflowFromTemplate: { id: string } }>(FROM_TEMPLATE, { key });
    if (made) await navigate(`/workflows/${made.createWorkflowFromTemplate.id}`);
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="workflow-templates-title">
      <DialogTitle id="workflow-templates-title">{t('workflows.create.templatesTitle')}</DialogTitle>
      <DialogContent>
        <QueryGuard loading={loading} error={error}>
          <Grid container spacing={2}>
            {(data?.workflowTemplates ?? []).map((template) => (
              <Grid key={template.key} size={{ xs: 12, sm: 6 }}>
                <Paper variant="outlined" sx={{ p: 2, height: '100%' }} data-testid={`workflow-template-${template.key}`}>
                  <Stack spacing={1} sx={{ height: '100%' }}>
                    <Typography variant="overline">{template.area}</Typography>
                    <Typography variant="subtitle2">{template.name}</Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary', flex: 1 }}>
                      {template.description}
                    </Typography>
                    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                      <Typography variant="caption">{t('workflows.create.steps', { vars: { count: template.node_count } })}</Typography>
                      <DuncitButton size="small" variant="outlined" onClick={() => use(template.key)} disabled={busy} aria-label={`${t('workflows.create.use')}: ${template.name}`}>
                        {t('workflows.create.use')}
                      </DuncitButton>
                    </Stack>
                  </Stack>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </QueryGuard>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('workflows.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
