import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, Chip, List, ListItem, Rating, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import type { ReviewStatus } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useConfirmDelete } from '../../components/useConfirmDelete';
import type { Editing } from '../../components/useListEditor';
import { runAction } from '../../lib/actions';
import FeedbackForm from './feedback-form';
import { SOURCE_KEYS } from './feedback-form/feedback.types';
import { DELETE_FEEDBACK, SAVE_FEEDBACK, SET_FEEDBACK_STATUS, STORE_FEEDBACK, type StoreFeedback } from './queries';
import ReviewDecision from './ReviewDecision';

interface FeedbackRowProps {
  item: StoreFeedback;
  busy: boolean;
  onDecide: (status: ReviewStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** One review of the store: its words and source, then approve, reject, edit (only one added here) and delete. */
function FeedbackRow({ item, busy, onDecide, onEdit, onDelete }: Readonly<FeedbackRowProps>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const vars = { name: item.name };
  return (
    <ListItem divider sx={{ gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 240 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 600 }}>{item.name}</Typography>
          <Rating value={item.rating} readOnly size="small" />
          <Chip size="small" variant="outlined" label={t(SOURCE_KEYS[item.source])} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDate(item.created_at)}
          </Typography>
        </Stack>
        <Typography variant="body2">{item.comment}</Typography>
      </Stack>
      <ReviewDecision status={item.status} name={item.name} busy={busy} onDecide={onDecide} />
      <Stack direction="row">
        {!item.by_shopper && (
          <DuncitIconButton aria-label={t('shell.a11y.editNamed', { vars })} disabled={busy} onClick={onEdit}>
            <EditOutlinedIcon fontSize="small" />
          </DuncitIconButton>
        )}
        <DuncitIconButton aria-label={t('shell.a11y.deleteNamed', { vars })} color="error" disabled={busy} onClick={onDelete}>
          <DeleteOutlineIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
    </ListItem>
  );
}

/** Reviews of the store itself: a shopper's wait here for approval, and real ones from elsewhere can be added. */
export default function FeedbackPanel({ tabs }: Readonly<{ tabs: ReactNode }>) {
  const { t } = useTranslation();
  const confirmDelete = useConfirmDelete();
  const [editing, setEditing] = useState<Editing<StoreFeedback>>(null);
  const { data, loading, error } = useQuery(STORE_FEEDBACK, { fetchPolicy: 'cache-and-network' });
  const refresh = { refetchQueries: [STORE_FEEDBACK], awaitRefetchQueries: true };
  const [save, saveState] = useMutation(SAVE_FEEDBACK, refresh);
  const [setStatus, statusState] = useMutation(SET_FEEDBACK_STATUS, refresh);
  const [remove, removeState] = useMutation(DELETE_FEEDBACK, refresh);
  const items = data?.storeAdminFeedback ?? [];
  const saved = t('ecommPortal.common.saved');

  const submit = async (input: Record<string, unknown>) => {
    const id = editing && editing !== 'new' ? editing.id : null;
    if (await runAction(() => save({ variables: { id, input } }), saved)) setEditing(null);
  };
  const onDelete = async (item: StoreFeedback) => {
    if (!(await confirmDelete(t('ecommPortal.reviews.reviewBy', { vars: { name: item.name } })))) return;
    await runAction(() => remove({ variables: { id: item.id } }), t('shell.common.deleted'));
  };

  return (
    <Stack spacing={3} data-testid="feedback-panel">
      <PageHeader
        title={t('ecommPortal.nav.reviews')}
        subtitle={t('ecommPortal.reviews.storeSubtitle')}
        actions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
            {t('ecommPortal.reviews.add')}
          </DuncitButton>
        }
      />
      {tabs}
      <Alert severity="info">{t('ecommPortal.reviews.realOnly')}</Alert>
      <QueryGuard loading={loading && items.length === 0} error={error}>
        <Card variant="outlined">
          {items.length === 0 ? (
            <Typography role="status" sx={{ p: 3, color: 'text.secondary' }}>
              {t('ecommPortal.reviews.storeEmpty')}
            </Typography>
          ) : (
            <List aria-label={t('ecommPortal.reviews.tabStore')} disablePadding>
              {items.map((item) => (
                <FeedbackRow
                  key={item.id}
                  item={item}
                  busy={statusState.loading || removeState.loading}
                  onDecide={(status) => runAction(() => setStatus({ variables: { id: item.id, status } }), saved)}
                  onEdit={() => setEditing(item)}
                  onDelete={() => onDelete(item)}
                />
              ))}
            </List>
          )}
        </Card>
      </QueryGuard>
      {editing && <FeedbackForm initial={editing === 'new' ? null : editing} busy={saveState.loading} onClose={() => setEditing(null)} onSubmit={submit} />}
    </Stack>
  );
}
