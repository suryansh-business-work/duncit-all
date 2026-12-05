import { AppInstallModel } from './appInstall.model';
import { loadCoverage, type DownloadPlatform } from './appDownloads.coverage';
import { appZone, instantsOf, type DayRange } from './appDownloads.days';
import { emptyObserved, observedFigures, OBSERVED_TOTAL } from './appDownloads.observed';
import { loadStoreDays, storeFigure, type StoreFigure } from './appDownloads.store';

/**
 * Conversion estimates over a range, each a plain ratio with its parts:
 *
 * download → registration — registrations by people who have used the app
 *   (per platform) ÷ the stores' first-time downloads on the same dates. Only
 *   given when every store asked for has published every day (REPORTED);
 *   otherwise null. An estimate: a registration may come days after its
 *   download, and an account may use both apps.
 * first open → sign-in — of the installs first seen in the range, the share a
 *   member has signed in on.
 * registration → phone verified — of the range's registrations, the share
 *   whose phone number is verified now.
 */

export const ratio = (part: number, whole: number | null): number | null =>
  whole && whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

async function signedInInstalls(range: DayRange, platforms: readonly DownloadPlatform[], zone: string): Promise<number> {
  const { start, end } = instantsOf(range, zone);
  return AppInstallModel.countDocuments({
    first_seen_at: { $gte: start, $lt: end },
    platform: { $in: platforms.map((p) => p.toLowerCase()) },
    user_id: { $ne: null },
  });
}

/** Both stores' first-time downloads, only when every figure is fully reported. */
export function reportedFirstTime(figures: readonly StoreFigure[]): number | null {
  if (figures.length === 0 || figures.some((figure) => figure.state !== 'REPORTED')) return null;
  return figures.reduce((sum, figure) => sum + (figure.first_time ?? 0), 0);
}

export async function downloadConversion(range: DayRange, platforms: readonly DownloadPlatform[]) {
  const zone = appZone();
  const [coverage, rows, observed, signedIn] = await Promise.all([
    loadCoverage(),
    loadStoreDays(platforms, range),
    observedFigures(range, platforms, zone),
    signedInInstalls(range, platforms, zone),
  ]);
  const stores = coverage.filter((cov) => platforms.includes(cov.platform)).map((cov) => storeFigure(cov, rows.get(cov.platform) ?? [], range));
  const seen = observed.get(OBSERVED_TOTAL) ?? emptyObserved();
  let appRegistrations = seen.registrations_app;
  if (platforms.length === 1) appRegistrations = platforms[0] === 'IOS' ? seen.registrations_ios : seen.registrations_android;
  const firstTime = reportedFirstTime(stores);
  return {
    from: range.from,
    to: range.to,
    zone,
    stores,
    store_first_time: firstTime,
    app_registrations: appRegistrations,
    registrations: seen.registrations,
    first_opens: seen.first_opens,
    signed_in_installs: signedIn,
    phone_verified: seen.phone_verified,
    download_to_registration_pct: ratio(appRegistrations, firstTime),
    first_open_to_sign_in_pct: ratio(signedIn, seen.first_opens),
    registration_to_phone_verified_pct: ratio(seen.phone_verified, seen.registrations),
  };
}
