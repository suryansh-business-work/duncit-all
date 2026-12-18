import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ContactDrawer from '../src/drawers/ContactDrawer';
import ScoreDrawer from '../src/drawers/ScoreDrawer';
import { CALCULATE_STRATEGIC_COMPATIBILITY, STRATEGIC_CONTACT, STRATEGIC_SCORE_EVIDENCE } from '../src/queries';
import { compatibility, contact, contacts, factor, scores, venue } from './fixtures';
import { answer, asked, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);

beforeEach(resetApollo);
const link = (key: string) => screen.queryByRole('link', { name: en(key) });

describe('ContactDrawer', () => {
  const open = (details = contacts(), props: Partial<Parameters<typeof ContactDrawer>[0]> = {}) => {
    answer(STRATEGIC_CONTACT, { data: { strategicContact: details } });
    return renderWithProviders(<ContactDrawer entityId="venue-1" onClose={vi.fn()} {...props} />);
  };

  it('reads nothing while it is closed: every read is logged', () => {
    renderWithProviders(<ContactDrawer entityId={null} onClose={vi.fn()} />);
    expect(asked.has(STRATEGIC_CONTACT)).toBe(false);
  });

  it('keeps contacts out of the cache and names who they belong to', () => {
    open();
    expect(asked.get(STRATEGIC_CONTACT)).toMatchObject({ variables: { id: 'venue-1' }, fetchPolicy: 'no-cache' });
    expect(screen.getByText('Clay Cafe')).toBeInTheDocument();
    expect(screen.getByText(en('strategic.contact.audited'))).toBeInTheDocument();
  });

  it('shows the person, numbers, where they came from and every link', () => {
    open();
    const row = screen.getByTestId('strategic-contact-row');
    expect(row).toHaveTextContent('Ravi, Manager');
    expect(row).toHaveTextContent(`9000000001 (${en('strategic.contact.whatsappVerified')})`);
    expect(row).toHaveTextContent(en('strategic.contact.source', { vars: { source: en('strategic.contact.sources.CRM') } }));
    expect(within(row).getByRole('link', { name: en('strategic.contact.openWhatsapp') })).toHaveAttribute('href', 'https://wa.me/919000000001');
    expect(within(row).getByRole('link', { name: en('strategic.contact.openSource') })).toHaveAttribute('href', 'https://claycafe.example.com/contact');
    expect(link('strategic.contact.openInstagram')).toHaveAttribute('href', 'https://instagram.com/claycafe.example');
    expect(link('strategic.contact.openWebsite')).toHaveAttribute('href', 'https://claycafe.example.com');
    expect(link('strategic.contact.openMaps')).toBeInTheDocument();
    expect(screen.getByTestId('strategic-contact-crm')).toHaveAttribute('href', 'https://crm.example.com/leads/1');
    expect(screen.getByRole('link', { name: 'https://book.example.com/clay' })).toBeInTheDocument();
  });

  it('never turns text off a public page into a link that is not a web address', () => {
    open(contacts({ website: 'javascript:alert(1)', instagram_url: null, booking_links: ['data:text/html,x'], last_verified_at: null, contacts: [contact({ source_url: 'javascript:alert(2)', whatsapp: '', phone: '', email: '', whatsapp_verified: false })] }));
    expect(link('strategic.contact.openWebsite')).toBeNull();
    expect(link('strategic.contact.openInstagram')).toBeNull();
    expect(link('strategic.contact.openSource')).toBeNull();
    expect(link('strategic.contact.openWhatsapp')).toBeNull();
    expect(screen.queryByText(en('strategic.contact.booking'))).toBeNull();
    expect(screen.queryByText(en('strategic.contact.lastVerified'))).toBeNull();
    expect(screen.queryByRole('button', { name: en('strategic.contact.copyPhone') })).toBeNull();
    expect(screen.queryByRole('button', { name: en('strategic.contact.copyEmail') })).toBeNull();
  });

  it('says a WhatsApp number is not verified, and that an address is not known', () => {
    open(contacts({ contacts: [contact({ whatsapp_verified: false })], entity: venue({ address: '', area: '', city: '' }) }));
    expect(screen.getByTestId('strategic-contact-row')).toHaveTextContent(en('strategic.contact.whatsappUnverified'));
    expect(screen.getByText(en('strategic.notKnown'))).toBeInTheDocument();
  });

  it('falls back to the area when there is no street address, and says when there are no contacts', () => {
    open(contacts({ contacts: [], entity: venue({ address: '' }) }));
    expect(screen.getByText('Gomti Nagar, Lucknow')).toBeInTheDocument();
    expect(screen.getByText(en('strategic.contact.empty'))).toBeInTheDocument();
  });

  it('copies a number, and says so when the browser refuses', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: en('strategic.contact.copyPhone') }));
    expect(await screen.findByText(en('strategic.contact.copied'))).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('+91 90000 00001');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: en('strategic.contact.copyEmail') }));
    expect(await screen.findByText(en('strategic.contact.copyFailed'))).toBeInTheDocument();
  });

  it("shows a portal's own call and message buttons, and only says where they are when it has none", () => {
    const { unmount } = open();
    expect(screen.getByText(en('strategic.contact.actionsHint'))).toBeInTheDocument();
    unmount();
    open(contacts(), { actions: ({ entity }) => <button type="button">{`Call ${entity.name}`}</button> });
    expect(screen.getByRole('button', { name: 'Call Clay Cafe' })).toBeInTheDocument();
    expect(screen.queryByText(en('strategic.contact.actionsHint'))).toBeNull();
  });

  it('shows why the contacts could not be opened, under its plain title', async () => {
    answer(STRATEGIC_CONTACT, { error: new Error('You do not have access to contacts') });
    const onClose = vi.fn();
    renderWithProviders(<ContactDrawer entityId="venue-1" onClose={onClose} />);
    expect(screen.getByText(/You do not have access to contacts/)).toBeInTheDocument();
    expect(screen.getByText(en('strategic.contact.title'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en('strategic.close') }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('ScoreDrawer', () => {
  const open = (pair = scores(), onChanged = vi.fn()) => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: pair } });
    renderWithProviders(<ScoreDrawer anchorId="anchor-1" targetId="venue-1" onClose={vi.fn()} onChanged={onChanged} />);
    return onChanged;
  };
  const section = (key: string) => screen.getByRole('region', { name: en(key, { vars: { target: 'Clay Cafe', anchor: 'Asha Pottery' } }) });

  it('explains each direction on its own, with what nobody has proven kept apart', () => {
    open();
    const forward = within(section('strategic.scores.forward'));
    expect(forward.getByText('72')).toBeInTheDocument();
    expect(within(section('strategic.scores.backward')).getByText('51')).toBeInTheDocument();
    const proven = forward.getByTestId('strategic-factor-category');
    expect(proven).toHaveTextContent(`${en('strategic.reasons.CATEGORY_SAME')}: Pottery`);
    expect(within(proven).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(forward.getByText(en('strategic.scores.missing')).compareDocumentPosition(forward.getByTestId('strategic-factor-events'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('copes with a factor weighted to nothing and a pair nobody has scored', () => {
    open(scores({ forward: compatibility({ breakdown: [factor({ points: 0, max: 0 })] }), backward: null }));
    expect(within(section('strategic.scores.forward')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(within(section('strategic.scores.forward')).queryByText(en('strategic.scores.missing'))).toBeNull();
    expect(within(section('strategic.scores.backward')).getByText(en('strategic.scores.notScored'))).toBeInTheDocument();
  });

  it('quotes the pages behind the score, linking only to web addresses', () => {
    const [proof] = scores().evidence;
    open(scores({ evidence: [proof, { ...proof, field: 'capacity_max', value: '40', quote: '', source_url: 'javascript:x' }] }));
    const proofs = within(screen.getByRole('region', { name: en('strategic.scores.proofs') }));
    expect(proofs.getByText('hourly charge: 1200')).toBeInTheDocument();
    expect(proofs.getByText('“Rs 1200 an hour”')).toBeInTheDocument();
    expect(proofs.getByText('capacity max: 40')).toBeInTheDocument();
    expect(proofs.getAllByRole('link')).toHaveLength(1);
  });

  it('says when no page was kept', () => {
    open(scores({ evidence: [] }));
    expect(screen.getByText(en('strategic.scores.noProofs'))).toBeInTheDocument();
  });

  it('calculates again, reads the answer back and tells the page', async () => {
    const onChanged = open();
    await userEvent.click(screen.getByTestId('strategic-rescore'));
    expect(await screen.findByText(en('strategic.scores.recalculated'))).toBeInTheDocument();
    expect(mutationOf(CALCULATE_STRATEGIC_COMPATIBILITY)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', target_id: 'venue-1' } });
    expect(refetchOf(STRATEGIC_SCORE_EVIDENCE)).toHaveBeenCalledOnce();
    await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  });

  it('shows a first read that failed, but keeps what it has when a later one does', () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { error: new Error('Not found') });
    const { unmount } = renderWithProviders(<ScoreDrawer anchorId="anchor-1" targetId="venue-1" onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText(/Not found/)).toBeInTheDocument();
    unmount();
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores() }, loading: true, error: new Error('Not found') });
    renderWithProviders(<ScoreDrawer anchorId="anchor-1" targetId="venue-1" onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.queryByText(/Not found/)).toBeNull();
    expect(section('strategic.scores.forward')).toBeInTheDocument();
  });
});
