import { fromZonedTime } from 'date-fns-tz';
import { Types } from 'mongoose';
import { getAppTimeZone, startOfAppDay } from '@utils/app-time';
import { escapedSearchRegex } from '@utils/table-query';
import type { FieldDef } from './crmAudience.fields';
import { CUSTOM_PREFIX } from './crmAudience.fields';
import { FILLED, NONE_OPTION, anyOf, daysAgo, daysAhead, not, type CrmAudienceRule, type Filter } from './crmAudience.types';

/** The fragment for a field that is one stored path on the lead. */

const on = (path: string, condition: unknown): Filter => ({ [path]: condition });

/** A day picked in the portal (yyyy-MM-dd), from its first moment to its last on the admin's clock. */
const dayStart = (day: string): Date => fromZonedTime(`${day.slice(0, 10)}T00:00:00`, getAppTimeZone());
const dayEnd = (day: string): Date => fromZonedTime(`${day.slice(0, 10)}T23:59:59.999`, getAppTimeZone());

function enumFilter(def: FieldDef, path: string, rule: CrmAudienceRule): Filter {
  const asked = rule.values ?? [];
  const picked = asked.filter((value) => value !== NONE_OPTION);
  const matches: Filter[] = [];
  if (picked.length > 0) matches.push(on(path, { $in: def.objectId ? picked.map((id) => new Types.ObjectId(id)) : picked }));
  if (asked.includes(NONE_OPTION)) matches.push(on(path, { $in: ['', null] }));
  const any = anyOf(matches);
  return rule.op === 'in' ? any : not(any);
}

function textFilter(path: string, rule: CrmAudienceRule): Filter {
  if (rule.op === 'set') return on(path, FILLED);
  if (rule.op === 'not_set') return not(on(path, FILLED));
  const found = on(path, escapedSearchRegex(rule.value ?? ''));
  return rule.op === 'contains' ? found : not(found);
}

/** A custom number may have been stored as text by an older form, so it is read as a number either way. */
function customNumber(path: string, bounds: { $gte?: number; $lte?: number }): Filter {
  const asNumber = { $convert: { input: `$${path}`, to: 'double', onError: null, onNull: null } };
  const parts: unknown[] = [{ $ne: [asNumber, null] }];
  if (bounds.$gte !== undefined) parts.push({ $gte: [asNumber, bounds.$gte] });
  if (bounds.$lte !== undefined) parts.push({ $lte: [asNumber, bounds.$lte] });
  return { $expr: { $and: parts } };
}

function numberFilter(def: FieldDef, path: string, rule: CrmAudienceRule): Filter {
  if (rule.op === 'set') return on(path, FILLED);
  if (rule.op === 'not_set') return not(on(path, FILLED));
  const bounds: { $gte?: number; $lte?: number } = {};
  if (rule.op === 'between') {
    bounds.$gte = Number(rule.values?.[0]);
    bounds.$lte = Number(rule.values?.[1]);
  } else if (rule.op === 'gte') bounds.$gte = Number(rule.value);
  else bounds.$lte = Number(rule.value);
  return def.key.startsWith(CUSTOM_PREFIX) ? customNumber(path, bounds) : on(path, bounds);
}

const between = (path: string, rule: CrmAudienceRule): Filter =>
  on(path, { $gte: dayStart(rule.values?.[0] ?? ''), $lte: dayEnd(rule.values?.[1] ?? '') });

function dateFilter(path: string, rule: CrmAudienceRule): Filter {
  switch (rule.op) {
    case 'between':
      return between(path, rule);
    case 'last_days':
      return on(path, { $gte: daysAgo(Number(rule.value)) });
    case 'not_last_days':
      return not(on(path, { $gte: daysAgo(Number(rule.value)) }));
    case 'set':
      return on(path, { $ne: null });
    default:
      return on(path, null);
  }
}

/** The next follow-up, against today on the admin's clock. */
function followUpFilter(path: string, rule: CrmAudienceRule): Filter {
  const today = startOfAppDay();
  switch (rule.op) {
    case 'overdue':
      return on(path, { $ne: null, $lt: today });
    case 'today':
      return on(path, { $gte: today, $lt: daysAhead(1, today) });
    case 'next_days':
      return on(path, { $gte: today, $lt: daysAhead(Number(rule.value) + 1, today) });
    case 'between':
      return between(path, rule);
    case 'set':
      return on(path, { $ne: null });
    default:
      return on(path, null);
  }
}

export function plainFilter(def: FieldDef, rule: CrmAudienceRule): Filter {
  const path = def.path ?? def.key;
  switch (def.kind) {
    case 'ENUM':
      return enumFilter(def, path, rule);
    case 'TEXT':
      return textFilter(path, rule);
    case 'NUMBER':
      return numberFilter(def, path, rule);
    case 'DATE':
      return dateFilter(path, rule);
    case 'FOLLOW_UP':
      return followUpFilter(path, rule);
    default:
      // A yes/no field: false and never-answered both read as no.
      return rule.op === 'is_true' ? on(path, true) : on(path, { $ne: true });
  }
}
