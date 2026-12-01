import type { DragEvent, ReactElement } from 'react';
import { ButtonBase, Checkbox, Stack, Tooltip, Typography } from '@mui/material';
import CollectionsOutlinedIcon from '@mui/icons-material/CollectionsOutlined';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../PlatformIcon';
import { PUBLISH_STATUS_LABEL } from '../copy';
import type { SocialCalendarItem, SocialPublishStatus } from '../publish.queries';
import { isMovable, keyOf, usePlanner, type Planner } from '../planner/planner';
import QualityChip from '../planner/quality/QualityChip';
import CalendarItemMenu from './CalendarItemMenu';

/** The stripe down an entry's edge — paired with the status in its accessible name, never colour alone. */
const STRIPE: Record<SocialPublishStatus, string> = {
  DRAFT: 'text.disabled',
  PENDING_APPROVAL: 'info.main',
  SCHEDULED: 'info.main',
  PUBLISHING: 'warning.main',
  PUBLISHED: 'success.main',
  PARTIAL: 'warning.main',
  FAILED: 'error.main',
};

interface Props {
  item: SocialCalendarItem;
  onOpen: (item: SocialCalendarItem) => void;
  /** The day cell it sits in; a post that can still move is dragged to another from there. */
  day?: string;
}

/** Lets a post that can still move be picked up from its day; nothing for any other. */
function dragPropsOf(planner: Planner | null, item: SocialCalendarItem, day: string | undefined) {
  if (!planner || planner.picked || !day || !isMovable(item)) return {};
  return {
    draggable: true,
    onDragStart: (event: DragEvent) => {
      // Without data Firefox starts no drag; what is dropped is read from the planner.
      event.dataTransfer.setData('text/plain', item.text);
      planner.drag.current = { post: item, day };
    },
    onDragEnd: () => {
      planner.drag.current = null;
    },
  };
}

/** Time, networks, the quality score and how many items a carousel has. */
function TopRow({ item, time, planner }: Readonly<{ item: SocialCalendarItem; time: string; planner: Planner | null }>) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      <Typography variant="caption" sx={{ fontWeight: 600 }}>
        {time}
      </Typography>
      {item.platforms.map((platform) => (
        <PlatformIcon key={platform} platform={platform} sx={{ fontSize: 14, color: 'text.secondary' }} />
      ))}
      <Stack direction="row" spacing={0.5} sx={{ ml: 'auto', alignItems: 'center' }}>
        {item.media_count > 1 && (
          <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', color: 'text.secondary' }} data-testid="social-calendar-item-media">
            <CollectionsOutlinedIcon sx={{ fontSize: 14 }} aria-hidden />
            <Typography variant="caption">{item.media_count}</Typography>
          </Stack>
        )}
        {planner && <QualityChip mark={item.quality} minScore={planner.minScore} />}
      </Stack>
    </Stack>
  );
}

/**
 * One post on a calendar day, with a menu beside it for everything that can be
 * done with it. While posts are being selected, pressing it ticks it instead of
 * opening it. A post that can still move can be dragged to another day.
 */
export default function CalendarItemButton({ item, onOpen, day }: Readonly<Props>) {
  const { t } = useTranslation();
  const planner = usePlanner();
  const { formatTime } = useDateFormat({ timeZoneAware: true });
  const time = formatTime(item.at);
  const status = t(PUBLISH_STATUS_LABEL[item.status]);
  const carousel = item.media_count > 1 ? ` · ${t('marketing.social.mediaCount', { count: item.media_count })}` : '';
  const score = item.quality ? ` · ${t('marketing.planner.scoreLabel', { vars: { score: item.quality.score } })}` : '';
  const label = `${time} · ${status}${carousel}${score} · ${item.account_names.join(', ')}: ${item.text}`;
  const picked = planner?.picked ?? null;
  const ticked = picked?.has(keyOf(item)) ?? false;

  const button: ReactElement = (
    <ButtonBase
      onClick={() => (planner && picked ? planner.toggle(item) : onOpen(item))}
      aria-label={label}
      data-testid={`social-calendar-item-${item.id}`}
      {...dragPropsOf(planner, item, day)}
      sx={{
        flex: 1,
        minWidth: 0,
        justifyContent: 'flex-start',
        textAlign: 'left',
        borderRadius: 1,
        borderLeft: 3,
        borderColor: STRIPE[item.status],
        bgcolor: ticked ? 'action.selected' : 'action.hover',
        px: 0.75,
        py: 0.5,
        '&:hover': { bgcolor: 'action.selected' },
        '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main' },
      }}
    >
      <Stack spacing={0.25} sx={{ minWidth: 0, width: '100%' }}>
        <TopRow item={item} time={time} planner={planner} />
        <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
          {item.text}
        </Typography>
        {item.labels.length > 0 && (
          <Typography variant="caption" noWrap sx={{ color: 'primary.main' }} data-testid="social-calendar-item-labels">
            {item.labels.join(', ')}
          </Typography>
        )}
      </Stack>
    </ButtonBase>
  );

  // A description, not a name: the button keeps its own label and the tip explains the stripe.
  const entry =
    item.status === 'PENDING_APPROVAL' ? (
      <Tooltip title={t('marketing.social.awaitingApprovalTip')} describeChild>
        {button}
      </Tooltip>
    ) : (
      button
    );
  return (
    <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0 }}>
      {planner && picked && (
        <Checkbox
          size="small"
          checked={ticked}
          onChange={() => planner.toggle(item)}
          slotProps={{ input: { 'aria-label': t('marketing.planner.selectPost', { vars: { post: label } }) } }}
          sx={{ p: 0.25 }}
        />
      )}
      {entry}
      {planner && !picked && <CalendarItemMenu item={item} entryLabel={label} planner={planner} />}
    </Stack>
  );
}
