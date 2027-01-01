import { Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import HistoryRow from './HistoryRow';

interface Props {
  facts: ReadonlyArray<{ id: string; text: string }>;
  onForget: (id: string) => void;
}

/** The memory tab: what Ask Duncit remembers about the person, each forgettable. */
export default function HistoryMemory({ facts, onForget }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ gap: 1 }}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>
        {t('askDuncit.memory.title')}
      </Typography>
      {!facts.length && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('askDuncit.memory.empty')}
        </Typography>
      )}
      <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, gap: 1 }}>
        {facts.map((fact) => (
          <HistoryRow key={fact.id} title={fact.text} removeLabel={t('askDuncit.memory.forget')} onRemove={() => onForget(fact.id)} />
        ))}
      </Stack>
    </Stack>
  );
}
