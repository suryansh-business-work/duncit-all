import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, Box, Chip, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/SearchRounded';
import TuneIcon from '@mui/icons-material/TuneRounded';
import { DuncitIconButton, DuncitRoundButton } from '@duncit/buttons';
import { tutorialSheetFilterCount, type TutorialFilters } from '@duncit/utils';
import PageHeader from '../../components/PageHeader';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useTranslation } from '../../i18n/useTranslation';
import SearchPillField from '../pod-list/SearchPillField';
import LearningsFilterSheet from './LearningsFilterSheet';
import type { LearningTopic } from './queries';
import { AIRY } from '../../components/ui-standard/layout';

interface Props {
  filters: TutorialFilters;
  topics: LearningTopic[];
  onChange: (next: Partial<TutorialFilters>) => void;
}

const HEADER_BUTTON_SX = {
  width: 40,
  height: 40,
  minWidth: 40,
  minHeight: 40,
  bgcolor: 'background.paper',
  color: 'text.primary',
  border: '1px solid var(--duncit-card-border)',
} as const;

/** One scrolling row that runs to the screen edges, as on native. The vertical
 * padding is room for the chips' focus ring, taken back by the margin. */
const TOPICS_SX = {
  display: 'flex',
  gap: 1,
  mx: -AIRY.gutter,
  px: 2,
  my: -0.5,
  py: 0.5,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;

/**
 * Back, the title, search and filters on one line, and the topics under it —
 * everything else is for the video. Native twin: TutorialToolbar.
 */
export default function LearningsToolbar({ filters, topics, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(filters.search !== '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState(filters.search);
  const debounced = useDebouncedValue(search.trim());
  // A filter set elsewhere fills the box; the box's own text coming back does not,
  // or the space typed between two words would be trimmed away.
  useEffect(() => setSearch((typed) => (typed.trim() === filters.search ? typed : filters.search)), [filters.search]);
  useEffect(() => {
    if (debounced === search.trim() && debounced !== filters.search) onChange({ search: debounced, focus: '' });
  }, [debounced, search, filters.search, onChange]);

  const sheetCount = tutorialSheetFilterCount(filters);
  const toggleSearch = () => {
    if (searchOpen) {
      // Closing it drops the search — including one still waiting on the debounce.
      setSearch('');
      if (filters.search) onChange({ search: '', focus: '' });
    }
    setSearchOpen((open) => !open);
  };

  const topicChip = (key: string, label: string) => {
    const selected = filters.topic === key;
    return (
      <Chip
        key={key || 'all'}
        data-testid={`learnings-topic-${key || 'all'}`}
        label={label}
        clickable
        color={selected ? 'primary' : 'default'}
        variant={selected ? 'filled' : 'outlined'}
        aria-pressed={selected}
        onClick={() => onChange({ topic: key, focus: '' })}
        sx={{ flexShrink: 0, height: 36, px: 0.75 }}
      />
    );
  };

  return (
    <Stack useFlexGap spacing={1.5} data-testid="learnings-toolbar" sx={{ flexShrink: 0 }}>
      <PageHeader
        testId="learnings-header"
        title={t('mweb.tutorials.title')}
        onBack={() => navigate(-1)}
        right={
          <Stack direction="row" spacing={1}>
            <DuncitRoundButton
              data-testid="learnings-open-search"
              aria-label={searchOpen ? t('mweb.tutorials.closeSearch') : t('mweb.tutorials.openSearch')}
              aria-expanded={searchOpen}
              onClick={toggleSearch}
              sx={HEADER_BUTTON_SX}
            >
              {searchOpen ? <CloseIcon fontSize="small" /> : <SearchIcon fontSize="small" />}
            </DuncitRoundButton>
            <DuncitRoundButton
              data-testid="learnings-open-filters"
              aria-label={sheetCount > 0 ? t('mweb.tutorials.openFiltersCount', { vars: { count: sheetCount } }) : t('mweb.tutorials.openFilters')}
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen(true)}
              sx={HEADER_BUTTON_SX}
            >
              <Badge badgeContent={sheetCount} color="secondary" overlap="circular">
                <TuneIcon fontSize="small" />
              </Badge>
            </DuncitRoundButton>
          </Stack>
        }
      />
      {searchOpen && (
        <SearchPillField
          testId="learnings-search"
          value={search}
          onChange={setSearch}
          placeholder={t('mweb.tutorials.searchPlaceholder')}
          ariaLabel={t('mweb.tutorials.searchLabel')}
          enterKeyHint="search"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the member just pressed Search to open this box; focus follows that press (WCAG 2.4.3)
          autoFocus
          endAdornment={
            search ? (
              <DuncitIconButton data-testid="learnings-search-clear" aria-label={t('mweb.tutorials.clearSearch')} size="small" onClick={() => setSearch('')}>
                <CloseIcon fontSize="small" />
              </DuncitIconButton>
            ) : undefined
          }
        />
      )}
      {(topics.length > 0 || filters.topic !== '') && (
        <Box role="group" aria-label={t('mweb.tutorials.topicsLabel')} sx={TOPICS_SX}>
          {topicChip('', t('mweb.tutorials.allTopics'))}
          {topics.map((topic) => topicChip(topic.key, topic.label))}
        </Box>
      )}
      <LearningsFilterSheet open={filtersOpen} filters={filters} onChange={onChange} onClose={() => setFiltersOpen(false)} />
    </Stack>
  );
}
