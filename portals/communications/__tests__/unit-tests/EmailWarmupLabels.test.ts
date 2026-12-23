import type { DocumentNode, OperationDefinitionNode } from 'graphql';
import { describe, expect, it } from 'vitest';
import {
  KIND_KEYS,
  PLACEMENT_KEYS,
  STATUS_KEYS,
  healthColor,
  healthText,
  labelOf,
  optionsOf,
} from '../../src/pages/email-warmup/labels';
import { WARMUP_DASHBOARD, WARMUP_RUN_NOW, WARMUP_UPDATE_SETTINGS } from '../../src/pages/email-warmup/queries';

const t = (key: string) => `t:${key}`;
const opName = (doc: DocumentNode) => (doc.definitions[0] as OperationDefinitionNode).name?.value;

describe('warm-up labels', () => {
  it('translates a known server value and shows a value it does not know as it came', () => {
    expect(labelOf(t, STATUS_KEYS, 'NEEDS_RECOVERY')).toBe('t:emailWarmup.status.needsRecovery');
    expect(labelOf(t, PLACEMENT_KEYS, 'OTHER_TAB')).toBe('t:emailWarmup.placement.otherTab');
    expect(labelOf(t, STATUS_KEYS, 'ARCHIVED')).toBe('ARCHIVED');
  });

  it('offers every value as a filter option, or only the ones a column can hold', () => {
    expect(optionsOf(t, STATUS_KEYS).map((o) => o.value)).toEqual(['WARMING', 'READY', 'NEEDS_RECOVERY', 'PAUSED', 'ERROR']);
    expect(optionsOf(t, KIND_KEYS, ['SEND', 'REPLY'])).toEqual([
      { value: 'SEND', label: 't:emailWarmup.kind.send' },
      { value: 'REPLY', label: 't:emailWarmup.kind.reply' },
    ]);
  });

  it('shows health as a percentage, or a dash until there is enough mail to score', () => {
    expect(healthText(null)).toBe('—');
    expect(healthText(0)).toBe('0%');
    expect(healthText(97)).toBe('97%');
  });

  it('colours health green from 90, amber from 70 and red below', () => {
    expect(healthColor(null)).toBe('text.secondary');
    expect(healthColor(100)).toBe('success.main');
    expect(healthColor(90)).toBe('success.main');
    expect(healthColor(89)).toBe('warning.main');
    expect(healthColor(70)).toBe('warning.main');
    expect(healthColor(69)).toBe('error.main');
  });
});

describe('warm-up documents', () => {
  it('names each operation the server resolves', () => {
    expect(opName(WARMUP_DASHBOARD)).toBe('EmailWarmupDashboard');
    expect(opName(WARMUP_UPDATE_SETTINGS)).toBe('EmailWarmupUpdateSettings');
    expect(opName(WARMUP_RUN_NOW)).toBe('EmailWarmupRunNow');
  });

  it('asks for the domain fields inside the dashboard document', () => {
    expect(WARMUP_DASHBOARD.loc?.source.body).toContain('blacklisted_on');
  });
});
