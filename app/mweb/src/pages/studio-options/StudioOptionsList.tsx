import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import {
  STUDIO_SHARED_SECTIONS,
  type PartnerStudioMode,
  type StudioMenuSection,
  type StudioOptionItem,
  type StudioSearchEntry,
} from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import StudioInfoSheet from './StudioInfoSheet';
import StudioMenuGroup from './StudioMenuGroup';
import StudioOptionRow from './StudioOptionRow';

interface Props {
  mode: PartnerStudioMode;
  sections: readonly StudioMenuSection[];
  /** Search results (or the recent pages while nothing is typed). */
  results: readonly StudioSearchEntry[];
  searching: boolean;
  query: string;
  countFor: (item: StudioOptionItem, mode: PartnerStudioMode | null) => number;
  onOpen: (entry: StudioSearchEntry) => void;
  /** Whether the recent pages are shown; the partner can hide them for good. */
  recentShown: boolean;
  onToggleRecent: () => void;
}

/**
 * The Studio's menu: while searching, the matches across every studio (each
 * naming its studio); otherwise the recent pages, then this studio's groups in
 * the same order the Partner sidebar lists them, then Help, Gig Jobs and Earn.
 */
export default function StudioOptionsList({
  mode,
  sections,
  results,
  searching,
  query,
  countFor,
  onOpen,
  recentShown,
  onToggleRecent,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<StudioOptionItem | null>(null);
  const studioName = (entryMode: PartnerStudioMode | null) => t(`studioMenu.studio.${entryMode ?? 'shared'}`);
  const row = (entry: StudioSearchEntry, tagged: boolean) => ({
    key: `${entry.mode ?? 'shared'}:${entry.item.key}`,
    node: (
      <StudioOptionRow
        item={entry.item}
        studioTag={tagged ? studioName(entry.mode) : undefined}
        count={countFor(entry.item, entry.mode)}
        onOpen={() => onOpen(entry)}
        onInfo={setInfo}
      />
    ),
  });

  return (
    <Stack spacing={2} data-testid="studio-options-list">
      {searching && results.length === 0 ? (
        <Typography role="status" sx={{ px: 2, fontSize: 15, color: 'text.secondary' }} data-testid="studio-search-empty">
          {t('studioMenu.search.noResults', { vars: { query: query.trim() } })}
        </Typography>
      ) : null}
      {results.length > 0 ? (
        <StudioMenuGroup
          id={searching ? 'results' : 'recent'}
          title={t(searching ? 'studioMenu.search.results' : 'studioMenu.search.recent')}
          rows={results.map((entry) => row(entry, true))}
          fold={
            searching
              ? undefined
              : {
                  open: recentShown,
                  onToggle: onToggleRecent,
                  text: t(recentShown ? 'studioMenu.search.hideRecent' : 'studioMenu.search.showRecent'),
                  label: t(recentShown ? 'studioMenu.search.hideRecentLabel' : 'studioMenu.search.showRecentLabel'),
                }
          }
        />
      ) : null}
      {searching
        ? null
        : [...sections, ...STUDIO_SHARED_SECTIONS].map((section) => (
            <StudioMenuGroup
              key={section.key}
              id={section.key}
              title={section.labelKey ? t(section.labelKey) : null}
              rows={section.items.map((item) =>
                row({ mode: sections.includes(section) ? mode : null, item }, false),
              )}
            />
          ))}
      <StudioInfoSheet item={info} onClose={() => setInfo(null)} />
    </Stack>
  );
}
