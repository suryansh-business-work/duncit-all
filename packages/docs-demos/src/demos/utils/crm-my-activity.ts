import { CRM_MY_ACTIVITY_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { crmActivityCanStepForward, crmActivityTiles, crmActivityWindow, type CrmActivityPeriod } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

/** The shipped English — what the CRM portal and app print before the server's copy arrives. */
const { t } = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(CRM_MY_ACTIVITY_BUNDLE) });

/** A yyyy-MM-dd day on the device's calendar; blank is no day. */
const dayOf = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return value ? new Date(year, month - 1, day) : null;
};

interface WindowMock {
  /** today, date, month, last3Months, year or custom. */
  period: CrmActivityPeriod;
  /** The day, month or year shown, as any day inside it (yyyy-MM-dd). */
  anchor: string;
  /** Custom only: the From and To days (yyyy-MM-dd); blank is not picked yet. */
  from: string;
  to: string;
  /** What "today" is for this run (yyyy-MM-dd). */
  today: string;
}

interface TilesMock {
  calls: number;
  people_called: number;
  status_changes: number;
  manual_logs_added: number;
  manual_logs_edited: number;
  manual_logs_deleted: number;
}

export const crmMyActivityDemos: PackageDemo[] = [
  defineDemo<WindowMock>({
    id: 'crm-my-activity-window',
    title: 'crm-my-activity — the days a period counts',
    note:
      'Try period month with an anchor in a past month: the whole month. Put the anchor in this month: it stops at today. Pick custom with a blank To, or a To before From: nothing is asked for yet. Forward is offered only while it stays on or before today.',
    mock: { period: 'month', anchor: '2026-11-20', from: '', to: '', today: '2026-12-15' },
    compute: (mock) => {
      const now = dayOf(mock.today) ?? new Date();
      const pick = { period: mock.period, anchor: dayOf(mock.anchor) ?? now, from: dayOf(mock.from), to: dayOf(mock.to) };
      const window = crmActivityWindow(pick, now);
      return {
        Window: [window ? `${window.from} → ${window.to}` : t('crmMyActivity.pickBoth')],
        'Next step offered': [String(crmActivityCanStepForward(pick, now))],
      };
    },
  }),
  defineDemo<TilesMock>({
    id: 'crm-my-activity-tiles',
    title: 'crm-my-activity — the three tiles',
    note: 'Calls with how many different people, lead stage changes, and manual logs as added + edited + deleted.',
    mock: { calls: 12, people_called: 9, status_changes: 5, manual_logs_added: 4, manual_logs_edited: 2, manual_logs_deleted: 1 },
    compute: (mock) => {
      const tiles = crmActivityTiles({ ...mock, manual_logs: mock.manual_logs_added + mock.manual_logs_edited + mock.manual_logs_deleted });
      return { Tiles: tiles.map((tile) => `${t(`crmMyActivity.tile.${tile.key}`)}: ${tile.value} (${t(tile.hint.key, { vars: tile.hint.vars })})`) };
    },
  }),
];
