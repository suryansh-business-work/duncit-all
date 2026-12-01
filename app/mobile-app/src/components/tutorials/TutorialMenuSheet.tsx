import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import {
  tutorialMenu,
  type TutorialMenuAction,
  type TutorialMenuItem,
  type TutorialOptionFlags,
} from '@duncit/utils';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface Props {
  item: TutorialItem | null;
  options: TutorialOptionFlags;
  onClose: () => void;
  onAction: (action: TutorialMenuAction, item: TutorialItem) => void;
}

const ICONS: Record<TutorialMenuAction, { rest: IconName; active: IconName }> = {
  save: { rest: 'bookmark-border', active: 'bookmark' },
  watched: { rest: 'check-circle-outline', active: 'check-circle' },
  helpful: { rest: 'thumb-up-off-alt', active: 'thumb-up' },
  notHelpful: { rest: 'thumb-down-off-alt', active: 'thumb-down' },
  insights: { rest: 'insights', active: 'insights' },
  download: { rest: 'file-download', active: 'file-download' },
  report: { rest: 'outlined-flag', active: 'outlined-flag' },
};

const iconOf = ({ action, active }: TutorialMenuItem): IconName =>
  active ? ICONS[action].active : ICONS[action].rest;

/** The three-dot menu on a video. mWeb twin: LearningMenu. */
export function TutorialMenuSheet({ item, options, onClose, onAction }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink, accent } = useThemeColors();
  return (
    <DuncitDialog
      open={item !== null}
      onClose={onClose}
      testID="tutorial-menu"
      title={item?.title ?? ''}
      closeLabel={t('mweb.tutorials.menuClose')}
    >
      <RowGroup>
        {item
          ? tutorialMenu(item, options).map((entry) => (
              <ActionRow
                key={entry.action}
                testID={`tutorial-menu-${entry.action}`}
                icon={iconOf(entry)}
                label={t(entry.labelKey)}
                tint={entry.active ? accent : ink}
                disabled={entry.disabled}
                onPress={() => onAction(entry.action, item)}
              />
            ))
          : null}
      </RowGroup>
    </DuncitDialog>
  );
}
