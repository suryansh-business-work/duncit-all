import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import AddLinkIcon from '@mui/icons-material/AddLink';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import SourceDialog from '../source-form';
import { REMOVE_COMPETITOR_SOURCE, UPDATE_COMPETITOR_SOURCE } from '../queries';
import { useAction } from '../useAction';
import type { Owner, Source } from '../types';
import SourceCard from './SourceCard';

interface Props {
  owner: Owner;
  ownerId: string;
  sources: readonly Source[];
  /** Something was added, changed or taken off. */
  onChanged: () => void;
}

/** The accounts and links of a competitor, or of our own side of a business: add one, switch one off, take one off. */
export default function SourcesPanel({ owner, ownerId, sources, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();
  const [update] = useMutation(UPDATE_COMPETITOR_SOURCE);
  const [remove] = useMutation(REMOVE_COMPETITOR_SOURCE);

  const act = (what: string, work: () => Promise<unknown>, done: string) => {
    const job = async () => {
      if (await run(what, work, done)) onChanged();
    };
    fireAndForget(job(), logs.portal.marketing, 'competitors', what);
  };
  const toggle = (source: Source) => act('toggleSource', () => update({ variables: { id: source.id, input: { is_active: !source.is_active } } }), t('marketing.competitors.saved'));
  const takeOff = (source: Source, name: string) => {
    const ask = async () => {
      const yes = await confirm({ title: t('marketing.competitors.source.removeTitle', { vars: { name } }), message: t('marketing.competitors.source.removeBody'), confirmLabel: t('marketing.competitors.source.remove'), destructive: true });
      if (yes) act('removeSource', () => remove({ variables: { id: source.id } }), t('marketing.competitors.source.removed'));
    };
    fireAndForget(ask(), logs.portal.marketing, 'competitors', 'removeSource');
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t(owner === 'OWN' ? 'marketing.competitors.source.introOwn' : 'marketing.competitors.source.intro')}
        </Typography>
        <DuncitButton size="small" variant="contained" startIcon={<AddLinkIcon />} onClick={() => setAdding(true)} sx={{ flexShrink: 0 }} data-testid="add-source">
          {t('marketing.competitors.addSource')}
        </DuncitButton>
      </Stack>
      {sources.length === 0 && <EmptyState compact title={t('marketing.competitors.source.emptyTitle')} body={t('marketing.competitors.source.emptyBody')} data-testid="sources-empty" />}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
        {sources.map((source) => (
          <SourceCard key={source.id} source={source} busy={busy} onToggle={toggle} onRemove={takeOff} />
        ))}
      </Box>
      <SourceDialog open={adding} owner={owner} ownerId={ownerId} onClose={() => setAdding(false)} onSaved={onChanged} />
    </Stack>
  );
}
