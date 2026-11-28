import { useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { DuncitTabItem, DuncitTabsState } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';

export type LeaveTab = 'mine' | 'team';

/** The team view's own address — what a leave notification to a manager links to. */
export const TEAM_LEAVE_PATH = '/leave/team';
const MY_LEAVE_PATH = '/leave';

/**
 * My leave and, for a manager, Team requests. The PATH is the selection
 * (/leave or /leave/team), so a notification, a reload or Back lands on the
 * right view. Someone with no reports never sees the team tab, even at its URL.
 */
export function useLeaveTabs(isManager: boolean, teamPending: number): DuncitTabsState<LeaveTab> {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const items = useMemo<DuncitTabItem<LeaveTab>[]>(() => {
    const mine: DuncitTabItem<LeaveTab> = { value: 'mine', label: t('employeeSelf.leave.tabMine'), testId: 'leave-tab-mine' };
    if (!isManager) return [mine];
    const teamLabel =
      teamPending > 0 ? t('employeeSelf.leave.tabTeamCount', { vars: { count: teamPending } }) : t('employeeSelf.leave.tabTeam');
    return [mine, { value: 'team', label: teamLabel, testId: 'leave-tab-team' }];
  }, [t, isManager, teamPending]);

  const value: LeaveTab = isManager && pathname.startsWith(TEAM_LEAVE_PATH) ? 'team' : 'mine';
  const onChange = useCallback((next: LeaveTab) => navigate(next === 'team' ? TEAM_LEAVE_PATH : MY_LEAVE_PATH, { replace: true }), [navigate]);

  return { items, value, onChange };
}
