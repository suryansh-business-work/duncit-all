import { useMemo, useState } from 'react';
import { Avatar } from '@mui/material';
import { ScrollRail } from '@duncit/ui';
import HomeStatusViewer from '../home-page/HomeStatusViewer';
import { useTranslation } from '../../i18n/useTranslation';
import { buildStoryViewerItem } from '../home-page/storyViewerItem';

export interface ProfileStory {
  id: string;
  image_url: string;
  media_type?: string | null;
  caption?: string | null;
  created_at?: string | null;
  expires_at?: string | null;
}

interface Props {
  name: string;
  photo?: string | null;
  stories: ProfileStory[];
  /** False on your own profile: nobody reviews a report against your own story. */
  canReport: boolean;
}

/**
 * A member's active stories on their public profile.
 *
 * The rings open the SAME viewer Home does, so a story opened from a profile
 * runs its 15s timeline and auto-advances like every other story on the app.
 * It used to open the plain moments lightbox — a still image with a close
 * button and no progress bar at all.
 */
export default function PublicProfileStories({
  name,
  photo,
  stories,
  canReport,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // The rail and the viewer read the same oldest → newest slides, so the ring
  // that was tapped is the slide that opens.
  const item = useMemo(
    () => buildStoryViewerItem(name, photo ?? null, stories),
    [name, photo, stories],
  );
  const slides = item?.slides ?? [];
  if (slides.length === 0) return null;

  return (
    <>
      <ScrollRail testId="public-profile-stories" gap={1.5}>
        {slides.map((slide, index) => (
          <Avatar
            key={slide.id}
            data-testid={`public-profile-stories-item-${slide.id}`}
            src={slide.mediaUrl ?? undefined}
            alt=""
            role="button"
            tabIndex={0}
            aria-label={t('mweb.a11y.openStatusNumber', { vars: { number: index + 1 } })}
            onClick={() => setOpenIndex(index)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setOpenIndex(index);
              }
            }}
            // A 60px picture inside an accent ring with a 2px gap, as on native.
            sx={{
              width: 70,
              height: 70,
              p: '2px',
              cursor: 'pointer',
              border: 3,
              borderColor: 'accent.main',
              '& img': { borderRadius: '50%' },
            }}
          />
        ))}
      </ScrollRail>

      {openIndex !== null && (
        <HomeStatusViewer
          item={item}
          startIndex={openIndex}
          canReport={canReport}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}
