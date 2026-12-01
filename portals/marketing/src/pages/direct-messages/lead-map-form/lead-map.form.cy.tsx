import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentNode } from 'graphql';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { answerQuery, resetApollo } from '../../../../__tests__/mocks/reel-apollo-mock';
import { makeLeadOption } from '../../../../__tests__/mocks';
import { SOCIAL_CHAT_LEAD_OPTIONS, type SocialChatLeadOption } from '../queries';
import { blankLeadMap, leadMapInput, leadMapSchema, LeadMapForm } from '.';

/** Every set of variables the leads were asked with, in order. */
const asked = vi.hoisted(() => vi.fn());
vi.mock('@apollo/client/react', async (importOriginal) => {
  const { hooks } = await import('../../../../__tests__/mocks/reel-apollo-mock');
  return {
    ...(await importOriginal<typeof import('@apollo/client/react')>()),
    ...hooks,
    useQuery: (document: DocumentNode, options?: { variables?: Record<string, unknown> }) => {
      asked(options?.variables);
      return hooks.useQuery(document, options);
    },
  };
});

const t = (key: string) => key;

const HALL = makeLeadOption({ matched_on: ['HANDLE', 'PHONE'] });
const RAVI = makeLeadOption({ type: 'HOST_LEAD', lead_id: 'h1', name: 'Ravi Jain', detail: '', matched_on: ['EMAIL', 'MARKETING_LEAD'] });
const CAFE = makeLeadOption({ lead_id: 'v2', name: 'Cafe Blue', detail: 'Goa' });

const answer = (options: SocialChatLeadOption[]) => answerQuery(SOCIAL_CHAT_LEAD_OPTIONS, { data: { socialChatLeadOptions: options } });

const renderForm = (over: Partial<Parameters<typeof LeadMapForm>[0]> = {}) => {
  const props = { conversationId: 'dm1', person: 'https://www.instagram.com/asha.k', busy: false, onCancel: vi.fn(), onSubmit: vi.fn(async () => undefined), ...over };
  renderWithProviders(<LeadMapForm {...props} />);
  return props;
};
const field = () => screen.getByRole('combobox', { name: 'Lead' });
/** Types into the field as somebody does: in it, and key after key. */
const type = (...words: string[]) => {
  act(() => field().focus());
  for (const value of words) fireEvent.change(field(), { target: { value } });
};
const listed = () => {
  fireEvent.mouseDown(field());
  return screen.getAllByRole('option');
};
const pick = (name: RegExp) => {
  fireEvent.mouseDown(field());
  fireEvent.click(screen.getByRole('option', { name }));
};
const save = () => fireEvent.click(screen.getByTestId('lead-map-save'));
const lastAsked = () => asked.mock.lastCall?.[0];

beforeEach(() => {
  resetApollo();
  asked.mockClear();
  answer([HALL, RAVI, CAFE]);
});

describe('the values', () => {
  const schema = leadMapSchema(t);

  it('start with any kind, no lead, and the person’s profile going onto it', () => {
    expect(blankLeadMap()).toEqual({ type: '', lead: null, update_social: true });
  });

  it('need a lead from the list', () => {
    const refused = schema.safeParse(blankLeadMap());
    expect(refused.error?.issues.map(({ path, message }) => [path.join('.'), message])).toEqual([['lead', 'marketing.chats.leadRequired']]);
    expect(schema.safeParse({ ...blankLeadMap(), lead: HALL }).success).toBe(true);
  });

  it('know the six kinds of lead and no other', () => {
    for (const type of ['', 'VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'WA_LEAD']) expect(schema.safeParse({ ...blankLeadMap(), type, lead: HALL }).success).toBe(true);
    expect(schema.safeParse({ ...blankLeadMap(), type: 'USER', lead: HALL }).success).toBe(false);
  });

  it('send the lead’s own kind, not the one the list is narrowed to, and nothing without a lead', () => {
    expect(leadMapInput({ type: 'HOST_LEAD', lead: HALL, update_social: false })).toEqual({ type: 'VENUE_LEAD', lead_id: 'v1', update_social: false });
    expect(leadMapInput(blankLeadMap())).toBeNull();
  });
});

describe('the list', () => {
  it('asks for the leads that fit this chat as it opens', () => {
    renderForm();
    expect(lastAsked()).toEqual({ conversation_id: 'dm1', type: null, search: '' });
  });

  it('keeps the server’s order, those that already are this person first, each saying how', () => {
    renderForm();
    const [hall, ravi, cafe] = listed();
    const chips = (option: HTMLElement) => [...option.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent);
    expect(hall).toHaveTextContent('Grand HallVenue lead · Pune');
    expect(chips(hall)).toEqual(['Same handle', 'Same phone']);
    expect(ravi).toHaveTextContent('Ravi JainHost lead');
    expect(ravi).not.toHaveTextContent('·');
    expect(chips(ravi)).toEqual(['Same email', 'Same pipeline lead']);
    expect(cafe).toHaveTextContent('Cafe BlueVenue lead · Goa');
    expect(chips(cafe)).toEqual([]);
  });

  it('searches on the server once the typing stops, trimmed, and shows all it sent back', async () => {
    renderForm();
    type('9', '98', ' 98110 ');
    expect(lastAsked()).toEqual({ conversation_id: 'dm1', type: null, search: '' });
    await waitFor(() => expect(lastAsked()).toEqual({ conversation_id: 'dm1', type: null, search: '98110' }));
    // Only the last of them was asked for.
    expect(new Set(asked.mock.calls.map(([variables]) => variables.search))).toEqual(new Set(['', '98110']));
    // Matched on a phone number the words do not show: none of them is dropped here.
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('goes back to every match once one is picked', async () => {
    renderForm();
    type('grand');
    await waitFor(() => expect(lastAsked()).toMatchObject({ search: 'grand' }));
    fireEvent.click(screen.getByRole('option', { name: /Grand Hall/ }));
    expect(field()).toHaveValue('Grand Hall');
    await waitFor(() => expect(lastAsked()).toMatchObject({ search: '' }));
  });

  it('is narrowed by the kind of lead', async () => {
    renderForm();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Kind of lead' }));
    const kinds = within(await screen.findByRole('listbox'));
    expect(kinds.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Any lead',
      'Venue lead',
      'Host lead',
      'Ecomm lead',
      'Creator lead',
      'Community lead',
      'WhatsApp lead',
    ]);
    fireEvent.click(kinds.getByRole('option', { name: 'Host lead' }));
    await waitFor(() => expect(lastAsked()).toEqual({ conversation_id: 'dm1', type: 'HOST_LEAD', search: '' }));
  });

  it('says it is searching', () => {
    answerQuery(SOCIAL_CHAT_LEAD_OPTIONS, { loading: true });
    renderForm();
    fireEvent.mouseDown(field());
    expect(screen.getByText('Searching leads')).toBeInTheDocument();
  });

  it('says there is no such lead', () => {
    answer([]);
    renderForm();
    fireEvent.mouseDown(field());
    expect(screen.getByText('No lead found.')).toBeInTheDocument();
  });

  it('says why the leads could not be read, in place of the hint', () => {
    answerQuery(SOCIAL_CHAT_LEAD_OPTIONS, { error: new Error('Leads are down') });
    renderForm();
    expect(field()).toHaveAccessibleDescription('Leads are down');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('LeadMapForm', () => {
  it('says what the search reads, and which profile goes on the lead', () => {
    renderForm();
    expect(field()).toHaveAccessibleDescription('Search by name, city, phone, email or Instagram. Leads that match this chat come first.');
    expect(field()).toBeRequired();
    const social = screen.getByRole('switch', { name: 'Add their profile to the lead' });
    expect(social).toBeChecked();
    expect(social).toHaveAccessibleDescription('https://www.instagram.com/asha.k is saved on the lead. Nothing already there is replaced.');
  });

  it('maps the lead picked, with the profile unless it is switched off', async () => {
    const { onSubmit } = renderForm();
    pick(/Ravi Jain/);
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ type: 'HOST_LEAD', lead_id: 'h1', update_social: true }));
    fireEvent.click(screen.getByRole('switch', { name: 'Add their profile to the lead' }));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ type: 'HOST_LEAD', lead_id: 'h1', update_social: false }));
  });

  it('asks for a lead instead of mapping none, and takes the one then picked', async () => {
    const { onSubmit } = renderForm();
    save();
    await waitFor(() => expect(field()).toHaveAccessibleDescription('Pick a lead from the list.'));
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    pick(/Cafe Blue/);
    await waitFor(() => expect(field()).toHaveAccessibleDescription(/Search by name/));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ type: 'VENUE_LEAD', lead_id: 'v2', update_social: true }));
  });

  it('asks again once the lead picked is cleared', async () => {
    const { onSubmit } = renderForm();
    pick(/Cafe Blue/);
    act(() => field().focus());
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(field()).toHaveValue('');
    save();
    await waitFor(() => expect(field()).toHaveAccessibleDescription('Pick a lead from the list.'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('takes no words that are not a lead of the list', async () => {
    const { onSubmit } = renderForm();
    type('Somebody else');
    expect(field()).toHaveValue('Somebody else');
    act(() => field().blur());
    expect(field()).toHaveValue('');
    save();
    await waitFor(() => expect(field()).toHaveAccessibleDescription('Pick a lead from the list.'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels without mapping', () => {
    const { onCancel, onSubmit } = renderForm();
    pick(/Grand Hall/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('waits while it is being mapped', () => {
    renderForm({ busy: true });
    expect(screen.getByTestId('lead-map-save')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
