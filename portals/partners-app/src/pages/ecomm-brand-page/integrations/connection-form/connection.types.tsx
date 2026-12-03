import { connectionToValues as sharedConnectionToValues, toConnectionInput } from '@duncit/forms/schemas';
import type { MutationSavePartnerIntegrationArgs } from '@duncit/gql-types';
import type { BrandIntegrationProvider } from '../../queries';
import type { PartnerIntegration } from '../integrations.queries';

/** A saved connection's form — the shape and rules are shared with the native Brand Studio. */
export { CONNECTION_LABEL_MAX, type ConnectionFormValues } from '@duncit/forms/schemas';

/** What the form opens with — the connection's public half, never a secret. */
export const connectionToValues = (connection: PartnerIntegration | null) => sharedConnectionToValues(connection);

/** The save mutation's variables. A blank secret is omitted so the server keeps the saved one. */
export const toSaveConnectionVariables = (
  provider: BrandIntegrationProvider,
  id: string | null,
  values: Parameters<typeof toConnectionInput>[1],
): MutationSavePartnerIntegrationArgs => ({ id, provider, input: toConnectionInput(provider, values) });
