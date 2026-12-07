// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fill, type SignupPolicy } from '@duncit/earn-meeting';
import { PolicyConsent } from '../policies/PolicyConsent';
import { copy, POLICIES } from '@duncit/earn-meeting/testing';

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
  return { onChange, user: userEvent.setup() };
};

/** jsdom lays nothing out; give the drawer's text box a real height so reading to the end means scrolling. */
function layOut(scrollHeight: number, clientHeight: number) {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
}

function scrollTextTo(scrollTop: number) {
  const box = screen.getByTestId('policy-drawer-text');
  box.scrollTop = scrollTop;
  fireEvent.scroll(box);
}

const scrollTo = vi.fn();
beforeEach(() => {
  HTMLElement.prototype.scrollTo = scrollTo;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  scrollTo.mockReset();
});

/** Text that fits the box is read once it lays out (the next frame). */
const enabledSoon = (button: HTMLElement) => waitFor(() => expect(button).toBeEnabled());

describe('PolicyConsent', () => {
  it('opens a ticked row in the drawer instead of ticking it, and Accept waits for the end of the text', async () => {
    layOut(1000, 400);
    const { onChange, user } = renderConsent();
    const opener = screen.getByRole('checkbox', { name: label('Terms of Service') });
    expect(opener).toHaveAccessibleDescription(copy.policyOpenHint);

    await user.click(opener);
    expect(opener).not.toBeChecked();
    const drawer = await screen.findByRole('dialog', { name: 'Terms of Service' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(within(drawer).getByText('Be kind to every member.')).toBeInTheDocument();
    expect(within(drawer).queryByText('We keep your data safe.')).not.toBeInTheDocument();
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

    await user.click(accept);
    expect(onChange).toHaveBeenLastCalledWith(['p1']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: label('Terms of Service') })).toBeChecked();
    expect(screen.getByText(fill(copy.policyAcceptedCount, { done: 1, total: 2 }))).toBeInTheDocument();
  });

  it('Deny takes an accepted policy back out and closes', async () => {
    const { onChange, user } = renderConsent({ initial: ['p1', 'p2'] });
    await user.click(screen.getByRole('button', { name: label('Privacy Policy') }));
    const drawer = await screen.findByRole('dialog', { name: 'Privacy Policy' });
    await user.click(within(drawer).getByRole('button', { name: copy.policyDeny }));

    expect(onChange).toHaveBeenLastCalledWith(['p1']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: label('Privacy Policy') })).not.toBeChecked();
  });

  it('unticks a row straight away, with no reading needed', async () => {
    const { onChange, user } = renderConsent({ initial: ['p1', 'p2'] });
    await user.click(screen.getByRole('checkbox', { name: label('Terms of Service') }));
    expect(onChange).toHaveBeenLastCalledWith(['p2']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Accept all stacks every policy with a side list that follows the text and jumps to a policy', async () => {
    layOut(1000, 400);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('aria-labelledby') === 'policy-p2' ? 500 : 0;
    });
    const { onChange, user } = renderConsent();
    await user.click(screen.getByRole('button', { name: copy.policyAcceptAll }));

    const drawer = await screen.findByRole('dialog', { name: copy.policyDrawerAllTitle });
    expect(within(drawer).getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
    expect(within(drawer).getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    const nav = within(drawer).getByRole('navigation', { name: copy.policyNavLabel });
    await waitFor(() => expect(within(nav).getByRole('button', { name: 'Terms of Service' })).toHaveAttribute('aria-current', 'true'));

    scrollTextTo(520);
    expect(within(nav).getByRole('button', { name: 'Privacy Policy' })).toHaveAttribute('aria-current', 'true');
    expect(within(nav).getByRole('button', { name: 'Terms of Service' })).not.toHaveAttribute('aria-current');

    await user.click(within(nav).getByRole('button', { name: 'Terms of Service' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    const acceptAll = within(drawer).getByRole('button', { name: copy.policyAcceptAllClose });
    expect(acceptAll).toBeDisabled();
    scrollTextTo(600);
    await waitFor(() => expect(acceptAll).toBeEnabled());
    await user.click(acceptAll);
    expect(onChange).toHaveBeenLastCalledWith(['p1', 'p2']);
    expect(await screen.findByText(fill(copy.policyAcceptedCount, { done: 2, total: 2 }))).toBeInTheDocument();
  });

  it('jumps without animation for a visitor who asked for reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const { user } = renderConsent();
    await user.click(screen.getByRole('button', { name: copy.policyAcceptAll }));
    const nav = await screen.findByRole('navigation', { name: copy.policyNavLabel });
    await user.click(within(nav).getByRole('button', { name: 'Privacy Policy' }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('closes on Escape or the backdrop without changing anything, and gives focus back', async () => {
    const { onChange, user } = renderConsent();
    const row = screen.getByRole('button', { name: label('Terms of Service') });
    await user.click(row);
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('button', { name: copy.policyClose })).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(row).toHaveFocus();

    await user.click(row);
    await screen.findByRole('dialog');
    const [backdrop] = screen.getAllByRole('button', { name: copy.policyClose });
    await user.click(backdrop);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps Tab inside the drawer', async () => {
    const { user } = renderConsent();
    await user.click(screen.getByRole('button', { name: label('Privacy Policy') }));
    const drawer = await screen.findByRole('dialog');
    const close = within(drawer).getByRole('button', { name: copy.policyClose });
    const accept = within(drawer).getByRole('button', { name: copy.policyAccept });
    await enabledSoon(accept);

    await user.tab({ shift: true });
    expect(accept).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
  });

  it('says so when a policy has no text, and lets it be accepted since there is nothing to scroll', async () => {
    const { onChange, user } = renderConsent({ policies: [{ id: 'p9', slug: 'blank', title: 'Blank Policy', content: '' }] });
    await user.click(screen.getByRole('button', { name: label('Blank Policy') }));
    const drawer = await screen.findByRole('dialog', { name: 'Blank Policy' });
    expect(within(drawer).getByText(copy.policyEmpty)).toBeInTheDocument();
    expect(within(drawer).queryByRole('navigation')).not.toBeInTheDocument();
    const accept = within(drawer).getByRole('button', { name: copy.policyAccept });
    await enabledSoon(accept);
    await user.click(accept);
    expect(onChange).toHaveBeenLastCalledWith(['p9']);
  });

  it('shows no Accept all bar when there are no policies', () => {
    renderConsent({ policies: [] });
    expect(screen.queryByRole('button', { name: copy.policyAcceptAll })).not.toBeInTheDocument();
  });
});
