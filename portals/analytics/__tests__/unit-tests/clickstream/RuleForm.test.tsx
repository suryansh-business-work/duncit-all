import { describe, expect, it, vi } from 'vitest';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import RuleForm from '../../../src/pages/clickstream/configuration/rule-form/rule-form.form';
import { emptyRule, type RuleValues } from '../../../src/pages/clickstream/configuration/rule-form/rule-form.types';
import { byTestId, click, waitUntil } from '../../dom';
import { copy, mountWith } from '../../mocks/clickstream';

const render = async (values: RuleValues) => {
  const onSubmit = vi.fn();
  await mountWith(
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <RuleForm defaultValues={values} switchKeys={['heatmaps']} busy={false} onCancel={vi.fn()} onSubmit={onSubmit} />
    </LocalizationProvider>,
    [],
  );
  return onSubmit;
};

const HINTS = ['scopeHint', 'platformHint', 'turnOnHint', 'turnOffHint', 'startsAtHint', 'expiresAtHint', 'enabledHint'];
const hint = (name: string) => copy(`analytics.clickstream.rules.${name}`);

describe('Rule form hints', () => {
  it('says what each setting of a rule does', async () => {
    await render(emptyRule('PLATFORM'));
    for (const name of HINTS) {
      expect(hint(name)).not.toBe(`analytics.clickstream.rules.${name}`);
      expect(document.body.textContent).toContain(hint(name));
    }
  });

  it('shows what is wrong with the end date in place of its hint', async () => {
    const onSubmit = await render({ ...emptyRule('USER'), match: 'u1', turn_on: ['heatmaps'], reason: 'pilot on one person' });
    await click(byTestId('clickstream-rule-save'));
    await waitUntil(() => expect(document.body.textContent).toContain(copy('analytics.clickstream.rules.personEnd', { days: 30 })));
    expect(document.body.textContent).not.toContain(hint('expiresAtHint'));
    expect(document.body.textContent).toContain(hint('startsAtHint'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
