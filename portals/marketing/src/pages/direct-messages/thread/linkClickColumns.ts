import { EM_DASH, type DuncitColumn } from '@duncit/table';
import type { useTranslation } from '@duncit/app-settings';
import { getClickColumns } from '../../short-links-page/detail/clickColumns';
import type { SocialChatLinkClick } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The member's name, else which visitor it was, else that nobody can be named. */
function whoClicked(row: SocialChatLinkClick, t: Translate): string {
  if (row.visitor_name) return row.visitor_name;
  return row.visitor_no === null ? t('marketing.chats.notIdentified') : t('marketing.chats.visitorNo', { vars: { number: row.visitor_no } });
}

/** Who and how often, in front of what Short Links shows of a click. Both are worked out per page, so neither sorts. */
export function getLinkClickColumns(t: Translate): DuncitColumn<SocialChatLinkClick>[] {
  return [
    {
      field: 'visitor_name',
      headerName: t('marketing.shortLinks.who'),
      type: 'text',
      minWidth: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => whoClicked(row, t),
    },
    {
      field: 'visitor_clicks',
      headerName: t('marketing.chats.timesOpened'),
      type: 'number',
      width: 140,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.visitor_clicks ?? EM_DASH,
    },
    ...getClickColumns(t),
  ];
}
