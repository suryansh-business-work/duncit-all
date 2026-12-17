import type { ComponentType } from 'react';
import type { WalletStatementDateFieldProps } from '@duncit/forms';

export { makeWalletStatementSchema as makeCustomPeriodSchema, type WalletStatementValues as CustomPeriodValues } from '@duncit/forms/schemas';

/** The host's own date picker (its standard `DateField`), so this package ships no picker of its own. */
export type PeriodDateField = ComponentType<WalletStatementDateFieldProps>;

/** A custom report period's two days, checked with the wallet statement's rules, as the Venue Studio app does. */
export const customPeriodDefaults = (from: string, to: string) => ({ preset: 'CUSTOM' as const, from, to, format: 'PDF' as const });
