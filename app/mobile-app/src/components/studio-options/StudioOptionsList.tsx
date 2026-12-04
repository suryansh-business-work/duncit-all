import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import {
  STUDIO_SHARED_SECTIONS,
  type PartnerStudioMode,
  type StudioMenuSection,
  type StudioOptionItem,
  type StudioSearchEntry,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { StudioInfoSheet } from './StudioInfoSheet';
import { StudioMenuGroup } from './StudioMenuGroup';
import { StudioOptionRow } from './StudioOptionRow';
import { STUDIO_OPTION_ICON, studioOptionTarget } from './studioOptionTarget';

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
 * the order the Partner sidebar lists them, then Help, Gig Jobs and Earn. An
 * option without a screen here opens the Partner app. mWeb twin: StudioOptionsList.
 */
export function StudioOptionsList({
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
  const external = t('mweb.studioOptions.opensInPartnerApp');
  const row = (entry: StudioSearchEntry, tagged: boolean) => {
    const label = t(entry.item.labelKey);
    const studio = t(`studioMenu.studio.${entry.mode ?? 'shared'}`);
    return {
      key: `${entry.mode ?? 'shared'}:${entry.item.key}`,
      node: (
        <StudioOptionRow
          testID={`studio-option-${entry.item.key}`}
          icon={STUDIO_OPTION_ICON[entry.item.icon]}
          title={tagged ? t('studioMenu.search.inStudio', { vars: { label, studio } }) : label}
          hint={t(entry.item.hintKey)}
          external={studioOptionTarget(entry.item).kind === 'portal' ? external : undefined}
          count={countFor(entry.item, entry.mode)}
          infoLabel={t('studioMenu.infoButton', { vars: { label } })}
          onInfo={() => setInfo(entry.item)}
          onPress={() => onOpen(entry)}
        />
      ),
    };
  };

  // A studio the account no longer holds has nothing to list.
  if (sections.length === 0) return null;

  return (
    <YStack gap={24} testID="studio-options-list">
      {searching && results.length === 0 ? (
        <Text role="alert" testID="studio-search-empty" fontSize={15} color="$muted">
          {t('studioMenu.search.noResults', { vars: { query: query.trim() } })}
        </Text>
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
                  text: t(
                    recentShown ? 'studioMenu.search.hideRecent' : 'studioMenu.search.showRecent',
                  ),
                  label: t(
                    recentShown
                      ? 'studioMenu.search.hideRecentLabel'
                      : 'studioMenu.search.showRecentLabel',
                  ),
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
    </YStack>
  );
}
