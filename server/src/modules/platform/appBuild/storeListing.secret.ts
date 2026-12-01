import { openVaultValue, sealVaultValue, vaultKeyIdOf } from '@modules/platform/simulator/vault/simulatorVault.crypto';

/**
 * The App Review sign-in password at rest. Sealed with the credential vault's
 * cipher before it is written, opened only where a push hands it to Apple, and
 * never returned by the API. A listing keeps it when it is copied to another
 * one, so it is bound to what it is for rather than to one document.
 */
const PURPOSE = 'store_listing';
const FIELD = 'demo_account_password';

const isSealed = (stored: string): boolean => vaultKeyIdOf(stored) !== '';

export const sealDemoPassword = (plain: string): string => sealVaultValue(plain, PURPOSE, FIELD);

/** The password as Apple needs it. One saved before passwords were sealed comes back as it is. */
export const openDemoPassword = (stored: string): string => (isSealed(stored) ? openVaultValue(stored, PURPOSE, FIELD) : stored);

/** The stored form of what is already stored: one saved before passwords were sealed is sealed. */
export const resealDemoPassword = (stored: string): string => (isSealed(stored) ? stored : sealDemoPassword(stored));
