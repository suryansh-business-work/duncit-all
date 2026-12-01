/** A field of the form, and the step it stands on. */
export interface FieldPlace {
  field: string;
  step: string;
}

/** Fields by what the server calls them. */
export type FieldPlaces = Readonly<Record<string, FieldPlace>>;

/** What every message's form has. */
const SHARED: FieldPlaces = {
  audience: { field: 'audience', step: 'audience' },
  exclude_list_ids: { field: 'audience', step: 'audience' },
  removed: { field: 'audience', step: 'audience' },
  forced: { field: 'audience', step: 'audience' },
  devices: { field: 'devices', step: 'audience' },
  name: { field: 'name', step: 'details' },
  description: { field: 'description', step: 'details' },
  schedule: { field: 'at', step: 'review' },
};

/**
 * Where the server's word on a value belongs. It calls the value what its input
 * does, after whatever that is part of: "notification.title" is the form's title.
 * One that is listed nowhere stands where the message is written. Null for what
 * is none of the form's own.
 */
export function placeOf(named: unknown, values: object, own: FieldPlaces, contentStep: string): FieldPlace | null {
  if (typeof named !== 'string') return null;
  const name = named.slice(named.lastIndexOf('.') + 1);
  const place = own[name] ?? SHARED[name] ?? { field: name, step: contentStep };
  return Object.hasOwn(values, place.field) ? place : null;
}
