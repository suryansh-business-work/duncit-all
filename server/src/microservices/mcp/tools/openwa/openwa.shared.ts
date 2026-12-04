import { parse } from 'graphql';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import type { ToolContext } from '../tool.types';
import { runCrm as runOperation } from '../crm/lead-tools.shared';

/** Where every OpenWA tool is listed: the gateway, the OpenWA connector and Tech's. */
export const OPENWA_LISTING: readonly string[] = [GATEWAY_ENDPOINT, 'openwa', 'tech'];

const EVIDENCE_FIELDS = /* GraphQL */ `
  status
  verification
  source
  live
  synced_at
  timezone
  scope {
    account_id
    account_phone
    chat_id
    chat_kind
  }
  capability {
    op
    tool
    access
    engines
    engine
    supported
  }
  evidence_ids
  page {
    limit
    offset
    returned
    has_more
    complete
  }
  error {
    code
    message
    http_status
  }
  reasons
  data_json
`;

export const READ_DOC = parse(/* GraphQL */ `
  query McpOpenwaRead($capability: String!, $input_json: String, $reason: String) {
    openwaRead(capability: $capability, input_json: $input_json, reason: $reason) {
      ${EVIDENCE_FIELDS}
    }
  }
`);

export const WRITE_DOC = parse(/* GraphQL */ `
  mutation McpOpenwaWrite($capability: String!, $input_json: String, $reason: String!) {
    openwaWrite(capability: $capability, input_json: $input_json, reason: $reason) {
      ${EVIDENCE_FIELDS}
    }
  }
`);

export interface EvidenceAnswer {
  data_json: string | null;
  [field: string]: unknown;
}

/** The evidence with the gateway's answer as data again, not JSON text. */
export function present(evidence: EvidenceAnswer): Record<string, unknown> {
  const { data_json, ...rest } = evidence;
  return { ...rest, data: data_json ? (JSON.parse(data_json) as unknown) : null };
}

export async function runOpenwa(context: ToolContext, mode: 'READ' | 'WRITE', capability: string, args: Record<string, unknown>) {
  const variables = { capability, input_json: JSON.stringify(args), reason: context.reason?.trim() || `${capability} from an AI client` };
  const evidence =
    mode === 'READ'
      ? await runOperation<EvidenceAnswer>(context, READ_DOC, variables, 'openwaRead')
      : await runOperation<EvidenceAnswer>(context, WRITE_DOC, variables, 'openwaWrite');
  return present(evidence);
}
