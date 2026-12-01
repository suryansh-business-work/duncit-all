import { logs } from '@observability/log';
import { CITY, CURRENCY, SNAPSHOT_PROFILE } from '../mcp/askDuncit.quickTools.queries';
import { readAsPerson } from '../mcp/askDuncit.run';
import type { TurnContext } from '../turn/askDuncit.context';

/**
 * What the account says about the person asking, read as them once per turn:
 * the profile, the city they picked in the app's header ("near me") and the
 * currency prices are shown in.
 */

export interface SnapshotProfile {
  username: string | null;
  city: string | null;
  state: string | null;
  roles: string[];
  selected_location_id: string | null;
  is_email_verified: boolean | null;
  is_phone_verified: boolean | null;
  profile_visibility: string | null;
  followers_count: number;
  following_count: number;
}

export interface SelectedCity {
  id: string;
  name: string;
}

/** One read per turn, however many sections and tools ask for it. */
const profiles = new WeakMap<TurnContext, Promise<SnapshotProfile | null>>();
const cities = new WeakMap<TurnContext, Promise<SelectedCity | null>>();
const currencies = new WeakMap<TurnContext, Promise<string>>();

async function readProfile(ctx: TurnContext): Promise<SnapshotProfile | null> {
  try {
    const { data } = await readAsPerson(ctx, SNAPSHOT_PROFILE);
    return (data?.me as SnapshotProfile | null | undefined) ?? null;
  } catch (error) {
    logs.server.warn('askDuncit', 'snapshotProfile', { error, user_id: ctx.user.id });
    return null;
  }
}

async function readCity(ctx: TurnContext): Promise<SelectedCity | null> {
  const profile = await snapshotProfile(ctx);
  if (!profile?.selected_location_id) return null;
  try {
    const { data } = await readAsPerson(ctx, CITY, { id: profile.selected_location_id });
    const city = data?.location as { id: string; location_name: string; city: string } | null | undefined;
    return city ? { id: city.id, name: city.location_name || city.city } : null;
  } catch (error) {
    logs.server.warn('askDuncit', 'selectedCity', { error, user_id: ctx.user.id });
    return null;
  }
}

async function readCurrency(ctx: TurnContext): Promise<string> {
  try {
    const { data } = await readAsPerson(ctx, CURRENCY);
    return (data?.publicFinanceSettings as { currency_symbol: string } | null | undefined)?.currency_symbol ?? '';
  } catch (error) {
    logs.server.warn('askDuncit', 'currency', { error });
    return '';
  }
}

function once<T>(cache: WeakMap<TurnContext, Promise<T>>, ctx: TurnContext, load: (ctx: TurnContext) => Promise<T>): Promise<T> {
  const known = cache.get(ctx);
  if (known) return known;
  const loading = load(ctx);
  cache.set(ctx, loading);
  return loading;
}

export const snapshotProfile = (ctx: TurnContext): Promise<SnapshotProfile | null> => once(profiles, ctx, readProfile);

/** The admin-configured currency symbol; '' when it could not be read (the bare amount is still right). */
export const currencySymbol = (ctx: TurnContext): Promise<string> => once(currencies, ctx, readCurrency);

/** The city chosen in the header, or null when the person has not chosen one. */
export const selectedCity = (ctx: TurnContext): Promise<SelectedCity | null> => once(cities, ctx, readCity);
