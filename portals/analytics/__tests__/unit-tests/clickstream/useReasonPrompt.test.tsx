import { describe, expect, it, vi } from 'vitest';
import { useReasonPrompt, type ReasonRequest } from '../../../src/pages/clickstream/common/useReasonPrompt';
import { byTestId, click, mount, queryTestId, waitUntil } from '../../dom';
import { copy, typeText } from '../../mocks/clickstream';

function Harness({ request }: Readonly<{ request: Omit<ReasonRequest, 'title'> }>) {
  const { ask, dialog } = useReasonPrompt();
  return (
    <>
      <button type="button" data-testid="open" onClick={() => ask({ title: 'Why?', ...request })} />
      {dialog}
    </>
  );
}

const submit = () => click(byTestId('clickstream-reason-submit'));
const type = (text: string) => typeText(byTestId('clickstream-reason-input'), text);

describe('asking for a reason', () => {
  it('will not go on without a reason the server accepts', async () => {
    const onReason = vi.fn();
    await mount(<Harness request={{ onReason }} />);
    await click(byTestId('open'));
    await type('ab');
    await submit();
    await waitUntil(() => expect(document.body.textContent).toContain(copy('analytics.clickstream.reason.required', { min: 3 })));
    expect(onReason).not.toHaveBeenCalled();
  });

  it('passes the trimmed reason on and closes', async () => {
    const onReason = vi.fn();
    await mount(<Harness request={{ onReason }} />);
    await click(byTestId('open'));
    await type('  checking a refund complaint  ');
    await submit();
    await waitUntil(() => expect(onReason).toHaveBeenCalledWith('checking a refund complaint'));
    await waitUntil(() => expect(queryTestId('clickstream-reason-form')).toBeNull());
  });

  it('stays open when the work behind it did not succeed', async () => {
    const onReason = vi.fn().mockResolvedValue(false);
    await mount(<Harness request={{ onReason }} />);
    await click(byTestId('open'));
    await type('rolling back a bad change');
    await submit();
    await waitUntil(() => expect(onReason).toHaveBeenCalledTimes(1));
    expect(queryTestId('clickstream-reason-form')).not.toBeNull();
  });

  it('stays open when the work behind it threw', async () => {
    const onReason = vi.fn().mockRejectedValue(new Error('network'));
    await mount(<Harness request={{ onReason }} />);
    await click(byTestId('open'));
    await type('export for an audit');
    await submit();
    await waitUntil(() => expect(onReason).toHaveBeenCalledTimes(1));
    expect(queryTestId('clickstream-reason-form')).not.toBeNull();
  });
});
