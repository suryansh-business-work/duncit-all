/**
 * One-off: hosts who were onboarded before a pod could be at their own venue get
 * an own-venue commission equal to the Duncit venue commission they pay today.
 * Staff then edit either rate on its own. No existing pod's money moves: the
 * rate is only read for a new pod at the host's own venue.
 *
 * It runs ONCE (a stamp on Finance settings), so a rate staff later clear back to
 * "follow the default" stays cleared, and hosts onboarded afterwards are given
 * their two rates by whoever onboards them.
 */
import { commissionOverride } from '@modules/finance/finance/commissionOverride';
import { FinanceSettingsModel, getFinanceSettings } from '@modules/finance/finance/finance.model';
import { UserModel } from '@modules/access/user/user.model';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import { HostModel } from '@modules/venues/host/host.model';

const NOT_SET = { 'finance.own_venue_commission_pct': null } as const;

interface HostRates {
  _id: unknown;
  finance?: { host_commission_pct?: number | null; host_commission_zero?: boolean | null };
}

export async function backfillOwnVenueRates(): Promise<{ skipped: boolean; updated: number }> {
  const settings = await getFinanceSettings();
  if (settings.own_venue_rates_backfilled_at) return { skipped: true, updated: 0 };

  const hostIds = await HostModel.distinct('user_id', { status: 'APPROVED' });
  const hosts = await UserModel.find({ _id: { $in: hostIds }, ...NOT_SET })
    .select('finance.host_commission_pct finance.host_commission_zero')
    .lean<HostRates[]>();

  let updated = 0;
  for (const host of hosts) {
    const userId = String(host._id);
    const today =
      commissionOverride(host.finance?.host_commission_pct, host.finance?.host_commission_zero) ??
      settings.default_host_commission_pct;
    // Conditional: a rate saved while this runs is never written over.
    const before = await UserModel.findOneAndUpdate(
      { _id: host._id, ...NOT_SET },
      { $set: { 'finance.own_venue_commission_pct': today } }
    );
    if (!before) continue;
    updated += 1;
    await userAuditService.record({ userId, before, after: await UserModel.findById(userId).lean() });
  }

  await FinanceSettingsModel.updateOne(
    { singleton_key: 'finance', own_venue_rates_backfilled_at: null },
    { $set: { own_venue_rates_backfilled_at: new Date() } }
  );
  return { skipped: false, updated };
}
