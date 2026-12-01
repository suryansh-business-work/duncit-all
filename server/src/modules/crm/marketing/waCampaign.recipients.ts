import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';

/**
 * Who a WhatsApp campaign reaches, and what fills its template variables.
 *
 * Kept apart from the send loop because "who does this reach" is a question the
 * portal asks BEFORE sending — WhatsApp template messages are billed per
 * message, so nobody should have to send one to find out how many go out.
 */
const str = (v: unknown) => String(v ?? '').trim();
const digits = (v: unknown) => str(v).replaceAll(/\D/g, '');

type UserLike = Record<string, any>;

const fullNameOf = (u: UserLike) =>
  [str(u.profile?.first_name), str(u.profile?.last_name)].filter(Boolean).join(' ');

interface WaVariable {
  name: string;
  description: string;
  value: (u: UserLike) => string;
}

/** What every account may fill a variable with. */
export const WA_VARIABLES: WaVariable[] = [
  { name: 'first_name', description: "The recipient's first name.", value: (u) => str(u.profile?.first_name) },
  { name: 'last_name', description: "The recipient's last name.", value: (u) => str(u.profile?.last_name) },
  { name: 'full_name', description: 'First and last name together.', value: fullNameOf },
  { name: 'city', description: "The recipient's city.", value: (u) => str(u.profile?.city) },
  { name: 'state', description: "The recipient's state.", value: (u) => str(u.profile?.state) },
];

/** The variables a campaign's template parameter may carry, resolved per
 * recipient: an account's, and what only a CRM lead has. The portal renders
 * this list, so a new variable needs no client change. */
export const CAMPAIGN_VARIABLES: readonly WaVariable[] = [
  ...WA_VARIABLES,
  { name: 'area', description: 'The area of the city a CRM lead is in.', value: (u) => str(u.profile?.area) },
  {
    name: 'record_name',
    description: "The name on the record: a venue's or a brand's own, or the person's.",
    value: (u) => str(u.profile?.record_name),
  },
];

const VALUE_OF = new Map(CAMPAIGN_VARIABLES.map((v) => [v.name, v.value]));
/** {{first_name}}, or {{first_name|there}} with what stands in for an empty one, as a campaign email writes it. */
const TOKEN_RE = /\{\{(\w+)(?:\|([^{}|]*))?\}\}/g;

/** A parameter without its variables. Whatever braces are left would be sent as they are typed. */
export const withoutTokens = (param: string): string => param.replaceAll(TOKEN_RE, '');

/** A parameter as somebody with nothing on record reads it, for what its fallbacks say themselves. */
export const withFallbacks = (param: string): string =>
  param.replaceAll(TOKEN_RE, (token, _name: string, fallback?: string) => str(fallback) || token);

/** What somebody's variables are read from. */
export interface VariableSource {
  first_name: string;
  last_name: string;
  city: string;
  state: string;
  area?: string;
  record_name?: string;
}

/** The slice of an account the variables read. */
export const asAccount = ({ first_name, last_name, city, state, area, record_name }: VariableSource) => ({
  profile: { first_name, last_name, city, state, area, record_name },
});

/** Reject unknown {{tokens}} when the campaign is created rather than letting
 * every recipient silently receive the literal text `{{frist_name}}`. */
export function assertKnownTokens(params: string[]) {
  for (const param of params) {
    for (const [, token] of param.matchAll(TOKEN_RE)) {
      if (!VALUE_OF.has(token)) {
        throw new GraphQLError(`Unknown variable {{${token}}} in a template parameter`, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
    }
  }
}

export interface FilledParams {
  params: string[];
  /** Set when the message could not be completed for this person — it is shown
   * against them as the reason they were skipped. */
  missingReason?: string;
  /** A fallback stands in for something this person has nothing for. */
  fellBack: boolean;
}

/**
 * Fill the template parameters for one recipient. A variable that is empty for
 * that person says its fallback. With none it stops the send for them: WhatsApp
 * takes no blank value, and a half-written message is worse than no message.
 */
export function fillParams(raw: string[], user: UserLike): FilledParams {
  let missingReason: string | undefined;
  let fellBack = false;
  const params = raw.map((param) => {
    const filled = param.replaceAll(TOKEN_RE, (_match, token: string, fallback?: string) => {
      const value = VALUE_OF.get(token)?.(user) ?? '';
      if (value) return value;
      const instead = str(fallback);
      if (instead) fellBack = true;
      else missingReason ??= `No value for {{${token}}}`;
      return instead;
    });
    return filled.trim();
  });
  if (!missingReason && params.some((param) => !param)) {
    missingReason = 'A template parameter came out empty';
  }
  return { params, missingReason, fellBack };
}

/**
 * The number AiSensy is given: country code + number, digits only. The saved
 * WhatsApp number wins over the login phone. A number long enough to already
 * carry its country code is used as-is — prefixing the extension again would
 * produce 9191…; a short number with no extension has no country code to send
 * with, so that recipient is not reachable.
 *
 * The leading zero is a trunk prefix, not a country code. People type their
 * number the way they dial it at home (0 98765 43210) while the extension
 * dropdown already says +91, and `91` + `09876543210` dials a real but wrong
 * 13-digit number that AiSensy accepts and bills for.
 */
export function destinationFor(user: UserLike): string {
  const whatsapp = user.communication?.whatsapp;
  const source = digits(whatsapp?.number) ? whatsapp : user.auth?.phone;
  const number = digits(source?.number).replace(/^0+/, '');
  const extension = digits(source?.extension);
  if (!number) return '';
  // With no extension the only sendable number is one already long enough to
  // carry its own country code. Written as its own branch because the length
  // check below reads as if it compared against the extension, and
  // `''.startsWith` is true for every string.
  if (!extension) return number.length > 10 ? number : '';
  if (number.length > 10 && number.startsWith(extension)) return number;
  const full = `${extension}${number}`;
  return full.length >= 10 && full.length <= 15 ? full : '';
}

/** The name AiSensy records for the contact. */
export const userNameFor = (user: UserLike) => fullNameOf(user) || str(user.profile?.first_name);

/** Live accounts that carry some phone number at all. Whether that number is
 * actually sendable is decided per recipient by {@link destinationFor}. */
const HAS_A_NUMBER = {
  'metadata.status': 'ACTIVE',
  'metadata.deleted_at': null,
  $or: [
    { 'communication.whatsapp.number': { $nin: ['', null] } },
    { 'auth.phone.number': { $nin: ['', null] } },
  ],
};

/** Who a send resolves against, beyond the audience kind itself. */
export interface RecipientScope {
  audience_list_id?: unknown;
  /** SPECIFIC_USERS — the accounts that were picked. */
  user_ids?: readonly unknown[];
  /** MANUAL_NUMBERS — numbers typed in, which may belong to no account. */
  contacts?: readonly ManualContact[];
}

export interface ManualContact {
  name: string;
  extension: string;
  number: string;
}

/**
 * A typed-in contact as the send loop sees a person. Shaped like the slice of a
 * user document `destinationFor` and `fillParams` read, so one delivery path
 * serves both — an account and a number somebody pasted in.
 *
 * Only the name resolves as a variable here: there is no account behind these,
 * so a template that wants {{city}} skips them, exactly as it would skip an
 * account with no city.
 */
export function manualUsers(contacts: readonly ManualContact[]) {
  return contacts.map((contact) => {
    const name = str(contact.name);
    const [first = '', ...rest] = name.split(/\s+/);
    return {
      _id: null,
      profile: { first_name: first, last_name: rest.join(' ') },
      auth: { phone: { extension: digits(contact.extension), number: digits(contact.number) } },
    };
  });
}

/** Only the fields a send reads — a campaign has no business loading whole
 * user documents for an audience of thousands. */
const SEND_FIELDS =
  'profile.first_name profile.last_name profile.city profile.state communication.whatsapp auth.phone';

/** The accounts a "send to these people" picker offers: live users who carry a
 * number WhatsApp can be given, matched on name, email or number. Capped —
 * a picker is for choosing a few, and an audience list is for choosing many. */
export async function searchReachableUsers(search: string, limit = 20) {
  const term = str(search);
  if (term.length < 2) return [];
  const like = new RegExp(term.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i');
  const users = await UserModel.find({
    ...HAS_A_NUMBER,
    $and: [
      {
        $or: [
          { 'profile.first_name': like },
          { 'profile.last_name': like },
          { 'auth.email': like },
          { 'auth.phone.number': like },
          { 'communication.whatsapp.number': like },
        ],
      },
    ],
  })
    .select(SEND_FIELDS)
    .limit(limit)
    .lean()
    .exec();
  return users
    .map((user: any) => ({
      id: String(user._id),
      name: userNameFor(user),
      destination: destinationFor(user),
    }))
    .filter((option) => option.destination);
}
