import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fill, type SignupPolicy } from '@duncit/earn-meeting';
import { copy, POLICIES } from '@duncit/earn-meeting/testing';
import { PolicyConsent } from '../policies/PolicyConsent';
import { PolicyDrawer } from '../policies/PolicyDrawer';
import { click, layOut, scrollTextTo } from './booking-harness';

const label = (title: string) => fill(copy.policyLabel, { title });

/** The form field's role: holds the accepted ids and reports every change. */
function Harness({ initial = [], policies = POLICIES, onChange }: Readonly<{ initial?: string[]; policies?: SignupPolicy[]; onChange: (ids: string[]) => void }>) {
  const [value, setValue] = useState<string[]>(initial);
  return (
    <PolicyConsent
      policies={policies}
      value={value}
      copy={copy}
      onChange={(ids) => {
        setValue(ids);
        onChange(ids);
      }}
    />
  );
}

const renderConsent = (props: { initial?: string[]; policies?: SignupPolicy[] } = {}) => {
  const onChange = vi.fn();
  render(<Harness {...props} onChange={onChange} />);
  return onChange;
};

const scrollTo = vi.fn();
beforeEach(() => {
  HTMLElement.prototype.scrollTo = scrollTo;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  scrollTo.mockReset();
});

describe('PolicyConsent', () => {
  it('opens a ticked row in the drawer instead of ticking it, and Accept waits for the end of the text', async () => {
    layOut(1000, 400);
    const onChange = renderConsent();
    const opener = screen.getByRole('checkbox', { name: label('Terms of Service') });
    expect(opener).toHaveAccessibleDescription(copy.policyOpenHint);

    fireEvent.click(opener);
    expect(opener).not.toBeChecked();
    const drawer = await screen.findByRole('dialog', { name: 'Terms of Service' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    // The text has focus, so the keyboard scrolls it straight away.
    await waitFor(() => expect(screen.getByTestId('policy-drawer-text')).toHaveFocus());
    expect(within(drawer).getByText('Be kind to every member.')).toBeInTheDocument();
    expect(within(drawer).queryByText('We keep your data safe.')).not.toBeInTheDocument();
    expect(within(drawer).queryByRole('navigation')).not.toBeInTheDocument();
    expect(within(drawer).getByText(copy.policyScrollHint)).toBeInTheDocument();
    const accept = within(drawer).getByRole('button', { name: copy.policyAccept });
    expect(accept).toBeDisabled();

    scrollTextTo(300);
    expect(accept).toBeDisabled();
    scrollTextTo(600);
    await waitFor(() => expect(accept).toBeEnabled());
    expect(within(drawer).getByText(copy.policyReadDone)).toBeInTheDocument();
    // Scrolling back up does not lock it again.
    scrollTextTo(0);
    expect(accept).toBeEnabled();

    fireEvent.click(accept);
    expect(onChange).toHaveBeenLastCalledWith(['p1']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: label('Terms of Service') })).toBeChecked();
    expect(screen.getByText(fill(copy.policyAcceptedCount, { done: 1, total: 2 }))).toBeInTheDocument();
  });

  it('Deny takes an accepted policy back out and closes', async () => {
    const onChange = renderConsent({ initial: ['p1', 'p2'] });
    click(label('Privacy Policy'));
    const drawer = await screen.findByRole('dialog', { name: 'Privacy Policy' });
    fireEvent.click(within(drawer).getByRole('button', { name: copy.policyDeny }));

    expect(onChange).toHaveBeenLastCalledWith(['p1']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: label('Privacy Policy') })).not.toBeChecked();
  });

  it('unticks a row straight away, with no reading needed', () => {
    const onChange = renderConsent({ initial: ['p1', 'p2'] });
    fireEvent.click(screen.getByRole('checkbox', { name: label('Terms of Service') }));
    expect(onChange).toHaveBeenLastCalledWith(['p2']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Accept all stacks every policy with a side list that follows the text and jumps to a policy', async () => {
    layOut(1000, 400);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('aria-labelledby') === 'policy-p2' ? 500 : 0;
    });
    const onChange = renderConsent();
    click(copy.policyAcceptAll);

    const drawer = await screen.findByRole('dialog', { name: copy.policyDrawerAllTitle });
    expect(within(drawer).getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
    expect(within(drawer).getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    const nav = within(drawer).getByRole('navigation', { name: copy.policyNavLabel });
    await waitFor(() => expect(within(nav).getByRole('button', { name: 'Terms of Service' })).toHaveAttribute('aria-current', 'true'));

    scrollTextTo(520);
    expect(within(nav).getByRole('button', { name: 'Privacy Policy' })).toHaveAttribute('aria-current', 'true');
    expect(within(nav).getByRole('button', { name: 'Terms of Service' })).not.toHaveAttribute('aria-current');

    fireEvent.click(within(nav).getByRole('button', { name: 'Terms of Service' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    const acceptAll = within(drawer).getByRole('button', { name: copy.policyAcceptAllClose });
    expect(acceptAll).toBeDisabled();
    scrollTextTo(600);
    await waitFor(() => expect(acceptAll).toBeEnabled());
    fireEvent.click(acceptAll);
    expect(onChange).toHaveBeenLastCalledWith(['p1', 'p2']);
    expect(await screen.findByText(fill(copy.policyAcceptedCount, { done: 2, total: 2 }))).toBeInTheDocument();
  });

  it('closes on Escape or the close button without changing anything', async () => {
    const onChange = renderConsent();
    click(label('Terms of Service'));
    const drawer = await screen.findByRole('dialog');
    fireEvent.keyDown(drawer, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    click(label('Terms of Service'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: copy.policyClose }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says so when a policy has no text, and lets it be accepted since there is nothing to scroll', async () => {
    const onChange = renderConsent({ policies: [{ id: 'p9', slug: 'blank', title: 'Blank Policy', content: '' }] });
    click(label('Blank Policy'));
    const drawer = await screen.findByRole('dialog', { name: 'Blank Policy' });
    expect(within(drawer).getByText(copy.policyEmpty)).toBeInTheDocument();
    const accept = within(drawer).getByRole('button', { name: copy.policyAccept });
    await waitFor(() => expect(accept).toBeEnabled());
    fireEvent.click(accept);
    expect(onChange).toHaveBeenLastCalledWith(['p9']);
  });

  it('opens a single policy with no side list under Accept all', async () => {
    renderConsent({ policies: [POLICIES[0]] });
    click(copy.policyAcceptAll);
    const drawer = await screen.findByRole('dialog', { name: copy.policyDrawerAllTitle });
    expect(within(drawer).queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows no Accept all bar when there are no policies', () => {
    renderConsent({ policies: [] });
    expect(screen.queryByRole('button', { name: copy.policyAcceptAll })).not.toBeInTheDocument();
  });
});

describe('PolicyDrawer', () => {
  it('shows nothing to accept for a policy id the server no longer lists', async () => {
    const onAccept = vi.fn();
    render(<PolicyDrawer mode={{ kind: 'one', id: 'gone' }} policies={POLICIES} copy={copy} onAccept={onAccept} onDeny={vi.fn()} onClose={vi.fn()} />);
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByRole('heading', { level: 2 })).toHaveTextContent('');
    const accept = within(drawer).getByRole('button', { name: copy.policyAccept });
    await waitFor(() => expect(accept).toBeEnabled());
    fireEvent.click(accept);
    expect(onAccept).toHaveBeenCalledWith([]);
  });
});
