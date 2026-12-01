import { Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckBoxOutlinedIcon from '@mui/icons-material/CheckBoxOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { QUEUE_VIEW_LABEL } from '../copy';
import type { SocialQueueView } from '../publish.queries';

/** The calendar, its four lists, and how good the posts are. */
export type PublishView = 'CALENDAR' | SocialQueueView | 'QUALITY';
const LISTS: readonly SocialQueueView[] = ['QUEUE', 'APPROVALS', 'DRAFTS', 'SENT'];

interface Props {
  view: PublishView;
  onView: (view: PublishView) => void;
  selecting: boolean;
  onSelecting: (on: boolean) => void;
  onCreate: () => void;
}

/** Which view is open, whether posts are being selected, and the way to a new post. */
export default function PublishToolbar({ view, onView, selecting, onSelecting, onCreate }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} useFlexGap sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={view}
        onChange={(_event, next: PublishView | null) => {
          if (next) onView(next);
        }}
        aria-label={t('marketing.social.publishView')}
        data-testid="social-publish-view"
      >
        <ToggleButton value="CALENDAR">{t('marketing.social.viewCalendar')}</ToggleButton>
        {LISTS.map((list) => (
          <ToggleButton key={list} value={list}>
            {t(QUEUE_VIEW_LABEL[list])}
          </ToggleButton>
        ))}
        <ToggleButton value="QUALITY">{t('marketing.planner.quality')}</ToggleButton>
      </ToggleButtonGroup>
      <Stack direction="row" spacing={1}>
        {view !== 'QUALITY' && (
          <DuncitButton variant="outlined" startIcon={<CheckBoxOutlinedIcon />} aria-pressed={selecting} onClick={() => onSelecting(!selecting)} data-testid="planner-select-mode">
            {selecting ? t('marketing.planner.stopSelecting') : t('marketing.planner.selectPosts')}
          </DuncitButton>
        )}
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={onCreate} data-testid="social-create-post">
          {t('marketing.social.createPost')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
