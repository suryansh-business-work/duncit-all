import { useId, useState, type MouseEvent } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { Control, UseFormGetValues, UseFormSetValue } from 'react-hook-form';
import { Menu, MenuItem, Stack } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import TagIcon from '@mui/icons-material/Tag';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../queries';
import ChipsField from '../planner/ChipsField';
import { SOCIAL_NEXT_FREE_TIMES, type HashtagGroup } from '../planner/queries';
import { useCalendarSettings } from '../planner/useCalendarSettings';
import type { SocialPostFormValues } from './social-post.types';

interface Props {
  control: Control<SocialPostFormValues>;
  getValues: UseFormGetValues<SocialPostFormValues>;
  setValue: UseFormSetValue<SocialPostFormValues>;
  /** The networks the post goes to, in the order picked. */
  platforms: SocialPlatform[];
}

const CHANGED = { shouldDirty: true, shouldValidate: true } as const;

/** The text with a group's hashtags after it, on lines of their own. */
export function withHashtags(text: string, group: HashtagGroup): string {
  const tags = group.hashtags.map((tag) => `#${tag}`).join(' ');
  return text.trim() ? `${text.trimEnd()}\n\n${tags}` : tags;
}

/** The team's saved hashtag groups, put after the text. Nothing while there are none. */
function HashtagMenu({ groups, onPick }: Readonly<{ groups: readonly HashtagGroup[]; onPick: (group: HashtagGroup) => void }>) {
  const { t } = useTranslation();
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (groups.length === 0) return null;
  return (
    <>
      <DuncitButton
        size="small"
        startIcon={<TagIcon />}
        aria-haspopup="menu"
        aria-controls={anchor ? menuId : undefined}
        aria-expanded={anchor ? 'true' : undefined}
        onClick={(event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget)}
        data-testid="composer-hashtags"
      >
        {t('marketing.planner.hashtags')}
      </DuncitButton>
      <Menu id={menuId} anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {groups.map((group) => (
          <MenuItem
            key={group.name}
            onClick={() => {
              setAnchor(null);
              onPick(group);
            }}
          >
            {group.name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

/** What the calendar's settings add to the composer: labels, saved hashtags, and the next free posting time. */
export default function ComposerTools({ control, getValues, setValue, platforms }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { labels, hashtagGroups } = useCalendarSettings();

  const takeFreeTime = async () => {
    try {
      const { data } = await client.query<{ socialNextFreeTimes: string[] }>({
        query: SOCIAL_NEXT_FREE_TIMES,
        variables: { platforms, count: 1 },
        fetchPolicy: 'network-only',
      });
      const [time] = data?.socialNextFreeTimes ?? [];
      if (time) setValue('scheduled_at', time, CHANGED);
      else notify(t('marketing.planner.noFreeTime'), 'info');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton size="small" startIcon={<EventAvailableIcon />} onClick={takeFreeTime} data-testid="composer-free-time">
          {t('marketing.planner.nextFreeTime')}
        </DuncitButton>
        <HashtagMenu groups={hashtagGroups} onPick={(group) => setValue('text', withHashtags(getValues('text'), group), CHANGED)} />
      </Stack>
      <ChipsField control={control} name="labels" label={t('marketing.planner.labelsField')} hint={t('marketing.planner.labelsFieldHint')} options={labels} testId="composer-labels" />
    </Stack>
  );
}
