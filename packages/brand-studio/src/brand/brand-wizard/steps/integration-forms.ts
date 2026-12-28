/**
 * The Integration step's fields, defaults, rules and mutation inputs live in
 * `@duncit/forms/schemas` — the native Brand Studio connects the same accounts
 * with them. Re-exported here under the names the wizard already uses.
 */
export {
  integrationDefaults,
  integrationFields,
  integrationIntro,
  integrationTitle,
  makeIntegrationSchema,
  sandboxFields,
  toRazorpayInput,
  toShiprocketInput,
  type IntegrationFieldDef,
  type IntegrationFormValues,
} from '@duncit/forms/schemas';
