import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { formatHours, secondsToHours } from '../../lib/format';
import { playlistPath, type PlaylistSection as Section } from '../../lib/learning';
import PlaylistGrid from './PlaylistGrid';
import PlaylistHeaderActions from './PlaylistHeaderActions';

export interface PlaylistSectionProps {
  portal: string;
  section: Section;
  editable: boolean;
}

/** The videos of a search that belong to one playlist, under its name with its link. */
export default function PlaylistSection({ portal, section, editable }: Readonly<PlaylistSectionProps>) {
  const { t } = useTranslation();
  const name = section.label ?? t('learning.portal.unfiled');
  return (
    <SectionCard
      title={name}
      subtitle={t('learning.playlist.meta', { count: section.cards.length, vars: { hours: formatHours(secondsToHours(section.seconds)) } })}
      action={section.label ? <PlaylistHeaderActions name={name} leadId={section.cards[0].id} openTo={playlistPath(portal, section.slug)} /> : undefined}
    >
      <PlaylistGrid portal={portal} slug={section.slug} cards={section.cards} label={name} editable={editable} />
    </SectionCard>
  );
}
