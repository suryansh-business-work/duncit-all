import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { PlanLock } from '../../src/plans';
import { q, sentAs, serverError, STAY_PENDING, VENUE } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { flagsOn } from '../pos/posData';
import { mountPlans, onSmart, status } from './planFixtures';

const { FOOTFALL, PHONE_CAMERAS, POS, REPORTS, TABLES } = VENUE_SMART_FLAGS;

type Flag = (typeof VENUE_SMART_FLAGS)[keyof typeof VENUE_SMART_FLAGS];

/** The tool, with every feature it needs switched on unless `on` says which are. */
const mount = (answer: ScriptedAnswer, flags: Flag[], on: Flag[] = flags) => {
  const onSeePlans = vi.fn();
  const view = mountPlans(
    () => (
      <PlanLock venueId={VENUE} flags={flags} onSeePlans={onSeePlans}>
        <p>The tool</p>
      </PlanLock>
    ),
    { VenuePlanStatus: answer, ...flagsOn(...on) },
  );
  return { ...view, onSeePlans };
};

describe('PlanLock', () => {
  it('opens a tool the venue’s plan has', async () => {
    const { sent } = mount(q({ venuePlanStatus: onSmart() }), [POS]);
    expect(await screen.findByText('The tool')).toBeInTheDocument();
    expect(sentAs(sent, 'VenuePlanStatus')[0]).toEqual({ venue_id: VENUE });
  });

  it('opens a tool when the plan has any of its features', async () => {
    mount(q({ venuePlanStatus: onSmart({ features: [TABLES, REPORTS] }) }), [FOOTFALL, REPORTS]);
    expect(await screen.findByText('The tool')).toBeInTheDocument();
  });

  it('names the plan that has it, and leads there', async () => {
    const { onSeePlans } = mount(q({ venuePlanStatus: status() }), [PHONE_CAMERAS]);
    expect(await screen.findByTestId('plan-locked')).toHaveTextContent('This is part of the AI Smart Plus planMove this venue to AI Smart Plus to use it.');
    expect(screen.queryByText('The tool')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'See plans' }));
    expect(onSeePlans).toHaveBeenCalledTimes(1);
  });

  it('opens a counter whose plan ended to finish its bills, and only a counter', async () => {
    const ended = status({ status: 'EXPIRED', last_plan: 'SMART' });
    const counter = mount(q({ venuePlanStatus: ended }), [POS]);
    fireEvent.click(await screen.findByRole('button', { name: 'Finish open bills' }));
    expect(screen.getByText('The tool')).toBeInTheDocument();
    expect(screen.queryByTestId('plan-locked')).toBeNull();
    counter.unmount();
    mount(q({ venuePlanStatus: ended }), [REPORTS]);
    expect(await screen.findByTestId('plan-locked')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish open bills' })).toBeNull();
  });

  it('leaves a tool Duncit has not switched on to its own notice, and asks for no plan', async () => {
    const { sent } = mount(q({ venuePlanStatus: status() }), [POS], []);
    expect(await screen.findByText('The tool')).toBeInTheDocument();
    expect(sentAs(sent, 'VenuePlanStatus')).toHaveLength(0);
  });

  it('never holds back a page that needs no switched feature', () => {
    mount(STAY_PENDING, []);
    expect(screen.getByText('The tool')).toBeInTheDocument();
  });

  it('shows neither the tool nor the lock while the switches and the plan are being read', async () => {
    const { sent } = mount(STAY_PENDING, [POS]);
    expect(screen.getByTestId('plan-lock-loading')).toBeInTheDocument();
    await waitFor(() => expect(sentAs(sent, 'VenuePlanStatus')).toHaveLength(1));
    expect(screen.getByTestId('plan-lock-loading')).toBeInTheDocument();
    expect(screen.queryByText('The tool')).toBeNull();
  });

  it('lets the server decide when the plan cannot be read: a paid venue is never shut out by a lost request', async () => {
    mount(serverError('Down'), [POS]);
    expect(await screen.findByText('The tool')).toBeInTheDocument();
  });
});
