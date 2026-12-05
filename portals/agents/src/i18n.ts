import { AGENTS_BUNDLE, AI_BUNDLE, CRM_WA_GEN_BUNDLE, flattenCatalogue, type FlatCatalogue } from '@duncit/app-settings';

/**
 * The shared slices this console renders beside its own copy: the automation
 * builder's words (`ai.automation.*`, the same bots the AI console builds) and
 * the CRM's WhatsApp linking steps (`crmWaGen.accounts.*`, one wording for
 * linking a number wherever it is done). Only those slices are layered in.
 */
const SHARED_PREFIXES = ['ai.automation.', 'crmWaGen.accounts.'] as const;

const sharedSlices = (): FlatCatalogue =>
  Object.fromEntries(
    Object.entries({ ...flattenCatalogue(AI_BUNDLE), ...flattenCatalogue(CRM_WA_GEN_BUNDLE) }).filter(([key]) =>
      SHARED_PREFIXES.some((prefix) => key.startsWith(prefix)),
    ),
  );

/** The local copy the console falls back to when the server has no translation for a key. */
export const agentsFallback = (): FlatCatalogue => ({ ...sharedSlices(), ...flattenCatalogue(AGENTS_BUNDLE) });
