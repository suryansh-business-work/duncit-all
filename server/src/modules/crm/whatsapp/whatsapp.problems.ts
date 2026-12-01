import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { classifyGatewayError, errorText } from './whatsapp.logs';

/**
 * What a person reads when WhatsApp could not do something: what is wrong and where to fix it, in
 * plain words. The gateway's own text (method, path, status) stays in the logs.
 */
const WHERE = 'In the CRM open Tools › WhatsApp Lead Generator.';

export const NOT_CONNECTED_HELP = `Connect the WhatsApp number first. ${WHERE} It starts connecting by itself. If a QR code shows, scan it with the phone (WhatsApp › Linked devices › Link a device). When it shows Connected, come back and try again.`;

const RELOADING_HELP = 'WhatsApp is refreshing itself. Wait about a minute, then try again.';

const HELP: Readonly<Record<string, string>> = {
  SESSION_NOT_READY: NOT_CONNECTED_HELP,
  RATE_LIMITED: 'WhatsApp got too many requests in a short time. Wait a few minutes, then try again.',
  KEY_REFUSED: 'The CRM could not sign in to its WhatsApp service. Please tell the Tech team.',
  ACCOUNT_RESTRICTED: 'WhatsApp has restricted this number. Stop sending from it and open WhatsApp on its phone to see why.',
  NUMBER_UNREACHABLE: 'This number is not on WhatsApp. Check the number and its country code.',
  GATEWAY_TIMEOUT: `WhatsApp took too long to answer. Wait a minute, then try again. If it keeps happening: ${WHERE} Check that the number shows Connected.`,
};
const UNKNOWN_HELP = 'WhatsApp could not do this. Try again in a minute. If it keeps happening, please tell the Tech team.';

/** How whatsapp.client.ts words a call the gateway refused. */
const RAW_REFUSAL = /OpenWA (?:GET|POST|PUT|PATCH|DELETE) \S+ failed \(\d{3}\)/;

/** A gateway's raw refusal in plain words; any other text stays as it is. */
export function plainProblem(text: string): string {
  if (!RAW_REFUSAL.test(text)) return text;
  if (/reloading its page/i.test(text)) return RELOADING_HELP;
  return HELP[classifyGatewayError(text).code] ?? UNKNOWN_HELP;
}

export const plainProblemOrNull = (text: string | null | undefined): string | null => (text ? plainProblem(text) : null);

type Resolver = (...args: never[]) => unknown;

function guarded(operation: string, resolve: Resolver): Resolver {
  return async (...args) => {
    try {
      return await resolve(...args);
    } catch (error) {
      const raw = errorText(error);
      const plain = plainProblem(raw);
      if (plain === raw) throw error;
      logs.server.warn('crm.whatsapp', operation, { error });
      throw new GraphQLError(plain, { extensions: { code: `WA_${classifyGatewayError(raw).code}` } });
    }
  };
}

/** The same operations, with a gateway refusal answered in plain words. */
export function withPlainProblems<T extends Record<string, Resolver>>(operations: T): T {
  return Object.fromEntries(Object.entries(operations).map(([name, resolve]) => [name, guarded(name, resolve)])) as T;
}
