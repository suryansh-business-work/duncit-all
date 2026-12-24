import { useMemo, useState } from 'react';
import { InputAdornment, Stack, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import LanguageToggle from '../../components/LanguageToggle';
import { formatHours, secondsToHours } from '../../lib/format';
import { groupByPlaylist, isDone, percentOf, SEARCH_DEBOUNCE_MS } from '../../lib/learning';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import CardsState from './CardsState';
import PlaylistSection from './PlaylistSection';
import { useLearningCards } from './useLearningCards';

export interface PortalVideosProps {
  portal: string;
  /** The console's name in the reader's words. */
  name: string;
  /** All of the console's video time, in seconds. */
  totalSeconds: number;
}

/** The Videos tab of a console: a search, the EN | HI choice, its overall bar and a section per playlist. */
export default function PortalVideos({ portal, name, totalSeconds }: Readonly<PortalVideosProps>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const [language, setLanguage] = useLearningLanguage();
  const pages = useLearningCards(portal, search, language);
  const sections = useMemo(() => groupByPlaylist(pages.rows), [pages.rows]);
  const done = pages.rows.filter(isDone).length;

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <LanguageToggle value={language} onChange={setLanguage} />
        <TextField
          type="search"
          size="small"
          label={t('learning.portal.searchLabel')}
          value={text}
          onChange={(event) => setText(event.target.value)}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
      </Stack>
      {pages.rows.length > 0 && search === '' && (
        <LabeledProgress
          value={percentOf(done, pages.rows.length)}
          label={t('learning.portal.progressLabel', { vars: { portal: name, done, total: pages.rows.length } })}
          text={t('learning.portal.progressText', { vars: { done, total: pages.rows.length, hours: formatHours(secondsToHours(totalSeconds)) } })}
        />
      )}
      <CardsState pages={pages} empty={search ? t('learning.portal.emptySearch', { vars: { search } }) : t('learning.portal.empty')}>
        <Stack spacing={2}>
          {sections.map((section) => (
            <PlaylistSection key={section.slug || 'unfiled'} portal={portal} section={section} openable />
          ))}
        </Stack>
      </CardsState>
    </Stack>
  );
}
