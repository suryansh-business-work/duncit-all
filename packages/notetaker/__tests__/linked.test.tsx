import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LeadMeetingsPanel, OnboardingMeetingNotetaker } from '../src';
import { NOTETAKER_MEETINGS_TABLE, SCHEDULE_NOTETAKER_MEETING } from '../src/operations';
import { client, mutationOf, resetApollo } from './hooks-mock';
import { fetchArgs, reloadRows, rows, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';
import { row } from './fixtures';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

beforeEach(() => {
  resetApollo();
  rows.current = [];
  reloadRows.mockReset();
  fetchArgs.mockReset();
});

describe('LeadMeetingsPanel', () => {
  it('lists every CRM meeting about this lead', () => {
    renderWithProviders(<LeadMeetingsPanel entityType="HOST_LEAD" entityId="lead-9" label="Asha Kapoor" />);
    expect(screen.getByRole('heading', { name: en('notetaker.linked.title') })).toBeInTheDocument();
    expect(screen.getByText(en('notetaker.linked.subtitle', { vars: { label: 'Asha Kapoor' } }))).toBeInTheDocument();
    expect(seen.current?.tableId).toBe('notetaker.CRM.linked');
    expect(fetchArgs).toHaveBeenLastCalledWith(client, NOTETAKER_MEETINGS_TABLE, 'notetakerMeetingsTable', { extraVariables: { source: 'CRM', bucket: null, link_entity_id: 'lead-9' } }, ['CRM', undefined, 'lead-9']);
  });

  it('opens a meeting in the CRM console', async () => {
    rows.current = [row({ id: 'm3', title: 'Intro call' })];
    renderWithProviders(<LeadMeetingsPanel entityType="VENUE_LEAD" entityId="lead-1" label="Cafe Aroma" basePath="/crm-notes" />, { route: '/leads/lead-1' });
    await userEvent.click(screen.getByRole('button', { name: 'open Intro call' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/crm-notes/m3');
  });

  it('sends the note taker about this lead, titled after it, and re-reads the list', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LeadMeetingsPanel entityType="VENUE_LEAD" entityId="lead-1" label="Cafe Aroma" />);
    await user.click(screen.getByTestId('notetaker-send'));
    const form = screen.getByTestId('notetaker-schedule-form');
    expect(within(form).getByText(en('notetaker.schedule.about', { vars: { label: 'Cafe Aroma' } }))).toBeInTheDocument();
    expect(within(form).getByLabelText(new RegExp(en('notetaker.schedule.titleLabel')))).toHaveValue('Cafe Aroma');
    await user.type(within(form).getByLabelText(new RegExp(en('notetaker.schedule.meetUrl'))), 'https://meet.google.com/abc-defg-hij');
    await user.click(within(form).getByRole('checkbox'));
    await user.click(within(form).getByRole('button', { name: en('notetaker.schedule.submit') }));
    await waitFor(() => expect(mutationOf(SCHEDULE_NOTETAKER_MEETING)).toHaveBeenCalledTimes(1));
    expect(mutationOf(SCHEDULE_NOTETAKER_MEETING).mock.calls[0][0].variables.input).toMatchObject({
      source: 'CRM',
      title: 'Cafe Aroma',
      link_kind: 'CRM_LEAD',
      link_entity_type: 'VENUE_LEAD',
      link_entity_id: 'lead-1',
    });
    await waitFor(() => expect(reloadRows).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('notetaker-schedule-form')).not.toBeInTheDocument());
  });

  it('closes the form on Cancel without sending', async () => {
    renderWithProviders(<LeadMeetingsPanel entityType="ECOMM_LEAD" entityId="lead-2" label="Brand X" />);
    await userEvent.click(screen.getByTestId('notetaker-send'));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('notetaker-schedule-form')).not.toBeInTheDocument());
    expect(mutationOf(SCHEDULE_NOTETAKER_MEETING)).not.toHaveBeenCalled();
  });
});

describe('OnboardingMeetingNotetaker', () => {
  it('sends the note taker to the meeting’s own Meet link', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OnboardingMeetingNotetaker meetingId="om-1" meetingLink=" https://meet.google.com/abc-defg-hij " label="Host onboarding: Asha" />);
    expect(screen.getByRole('heading', { name: en('notetaker.linked.onboardingTitle') })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('notetaker-send'));
    const form = screen.getByTestId('notetaker-schedule-form');
    expect(within(form).getByLabelText(new RegExp(en('notetaker.schedule.meetUrl')))).toHaveValue('https://meet.google.com/abc-defg-hij');
    await user.click(within(form).getByRole('checkbox'));
    await user.click(within(form).getByRole('button', { name: en('notetaker.schedule.submit') }));
    await waitFor(() => expect(mutationOf(SCHEDULE_NOTETAKER_MEETING)).toHaveBeenCalledTimes(1));
    expect(mutationOf(SCHEDULE_NOTETAKER_MEETING).mock.calls[0][0].variables.input).toMatchObject({
      source: 'ONBOARDING',
      link_kind: 'ONBOARDING_MEETING',
      link_entity_type: '',
      link_entity_id: 'om-1',
    });
  });

  it.each([
    ['a Zoom link', 'https://zoom.us/j/123'],
    ['no link', null],
  ])('cannot send the note taker to %s, and says why', (_, link) => {
    renderWithProviders(<OnboardingMeetingNotetaker meetingId="om-2" meetingLink={link} label="Venue onboarding" />);
    expect(screen.getByTestId('notetaker-send')).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(en('notetaker.linked.notMeet'));
  });
});
