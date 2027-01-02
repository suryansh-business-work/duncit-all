import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import ReportProblemSettingsPage from '../../src/pages/reported-problems/ReportProblemSettingsPage';
import { renderWithProviders } from '../testkit';
import {
  makeProblemCategory,
  makeProblemConfig,
  makeProblemSlack,
  problemConfigErrorMock,
  problemConfigMock,
  problemSlackErrorMock,
  problemSlackMock,
  updateProblemConfigMock,
  updateProblemSlackMock,
} from '../mocks';

/**
 * Everything Support decides about Report a Problem: what the app asks the
 * reporter, and which Slack channel hears about each report. Slack is only a
 * notification: the report is saved either way.
 */
const renderPage = (mocks: MockedResponse[] = []) =>
  renderWithProviders(<ReportProblemSettingsPage />, {
    mocks: [problemConfigMock(), problemSlackMock(), ...mocks],
  });

const nameInputs = () => screen.queryAllByTestId('problem-settings-category-name') as HTMLInputElement[];
const loaded = () => waitFor(() => expect(nameInputs()).toHaveLength(2));
const saveButtons = () => screen.getAllByRole('button', { name: 'Save' });
/** The first Save belongs to the form-fields card, the second to Slack routing. */
const saveForm = () => saveButtons()[0];
const saveSlack = () => saveButtons()[1];

describe('ReportProblemSettingsPage — the form the app shows', () => {
  it('seeds the categories, the prompt and the screenshot rules from the saved config', async () => {
    renderPage();
    await loaded();

    expect(screen.getByText('Configure Report a Problem')).toBeInTheDocument();
    expect(nameInputs().map((input) => input.value)).toEqual(['Payments', 'Bugs']);
    expect(screen.getByText('PAYMENTS')).toBeInTheDocument();
    expect(screen.getByLabelText('Question')).toHaveValue('What went wrong?');
    expect(screen.getByLabelText('Helper text')).toHaveValue('Tell us what you were doing.');
    expect(screen.getByLabelText('Minimum characters')).toHaveValue(10);
    expect(screen.getByLabelText('Max screenshots')).toHaveValue(5);
    expect(screen.getByLabelText('Question')).toHaveAccessibleDescription('The label above the message box on the report form.');
    expect(screen.getByLabelText('Helper text')).toHaveAccessibleDescription('The guidance shown under the message box.');
    expect(screen.getByLabelText('Minimum characters')).toHaveAccessibleDescription('A shorter message cannot be sent.');
    expect(screen.getByLabelText('Max screenshots')).toHaveAccessibleDescription('The most screenshots one report can carry.');
    expect(screen.getByRole('switch', { name: 'Let reporters attach screenshots' })).toHaveAccessibleDescription('When off, the report form has no screenshot upload.');
    const shown = screen.getAllByRole('switch', { name: 'Shown' });
    expect(shown[0]).toBeChecked();
    expect(shown[1]).not.toBeChecked();
  });

  it('saves renamed, switched and added categories in order, leaving new ones to get a server key', async () => {
    renderPage([
      updateProblemConfigMock((variables) => {
        const input = variables.input as Record<string, unknown>;
        return (
          JSON.stringify(input.categories) ===
            JSON.stringify([
              { key: 'PAYMENTS', label: 'Payments and refunds', is_active: true, sort_order: 0 },
              { key: 'BUGS', label: 'Bugs', is_active: true, sort_order: 1 },
              { label: 'Safety', is_active: true, sort_order: 2 },
            ]) &&
          input.message_label === 'What went wrong?' &&
          input.message_min_length === 10 &&
          input.allow_media === true &&
          input.max_media === 5
        );
      }),
    ]);
    await loaded();

    fireEvent.change(nameInputs()[0], { target: { value: 'Payments and refunds' } });
    fireEvent.click(screen.getAllByRole('switch', { name: 'Shown' })[1]);
    fireEvent.change(screen.getByLabelText('New category'), { target: { value: '  Safety  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('New category')).toHaveValue('');
    expect(nameInputs()).toHaveLength(3);

    fireEvent.click(saveForm());
    expect(await screen.findByText('Saved — the app picks this up on its next open.')).toBeInTheDocument();
  });

  it('adds a category with the Enter key and ignores a blank one', async () => {
    renderPage();
    await loaded();
    const draft = screen.getByLabelText('New category');
    const add = screen.getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();

    fireEvent.change(draft, { target: { value: '   ' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(nameInputs()).toHaveLength(2);

    fireEvent.change(draft, { target: { value: 'Delivery' } });
    fireEvent.keyDown(draft, { key: 'a' });
    expect(nameInputs()).toHaveLength(2);
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(nameInputs()).toHaveLength(3);
    expect(nameInputs()[2].value).toBe('Delivery');
  });

  it('removes a category, and will not save with none left', async () => {
    renderPage();
    await loaded();
    fireEvent.click(screen.getByRole('button', { name: 'Remove category: Payments' }));
    expect(nameInputs().map((input) => input.value)).toEqual(['Bugs']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove category: Bugs' }));

    expect(nameInputs()).toHaveLength(0);
    expect(saveForm()).toBeDisabled();
  });

  it('keeps screenshots off the limit field when they are switched off, and coerces blanks to 1', async () => {
    renderPage([
      updateProblemConfigMock((variables) => {
        const input = variables.input as Record<string, unknown>;
        return (
          input.allow_media === false &&
          input.message_min_length === 1 &&
          input.max_media === 5 &&
          input.message_label === 'What happened?' &&
          input.message_hint === 'Describe the steps.'
        );
      }),
    ]);
    await loaded();
    fireEvent.change(screen.getByLabelText('Minimum characters'), { target: { value: '' } });
    expect(screen.getByLabelText('Minimum characters')).toHaveValue(1);

    fireEvent.change(screen.getByLabelText('Max screenshots'), { target: { value: '' } });
    expect(screen.getByLabelText('Max screenshots')).toHaveValue(1);
    fireEvent.change(screen.getByLabelText('Max screenshots'), { target: { value: '5' } });

    fireEvent.click(screen.getByRole('switch', { name: 'Let reporters attach screenshots' }));
    expect(screen.getByLabelText('Max screenshots')).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'What happened?' } });
    fireEvent.change(screen.getByLabelText('Helper text'), { target: { value: 'Describe the steps.' } });
    fireEvent.click(saveForm());
    expect(await screen.findByText('Saved — the app picks this up on its next open.')).toBeInTheDocument();
  });

  it("shows the server's reason when the save is refused and does not claim success", async () => {
    renderPage([updateProblemConfigMock(() => true, 'Category labels must be unique')]);
    await loaded();
    fireEvent.click(saveForm());

    expect(await screen.findByText('Category labels must be unique')).toBeInTheDocument();
    expect(screen.queryByText('Saved — the app picks this up on its next open.')).not.toBeInTheDocument();
  });

  it('closes the saved notice from its own button', async () => {
    renderPage([updateProblemConfigMock()]);
    await loaded();
    fireEvent.click(saveForm());
    const notice = await screen.findByText('Saved — the app picks this up on its next open.');
    fireEvent.click(within(notice.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: /close/i }));

    await waitFor(() =>
      expect(screen.queryByText('Saved — the app picks this up on its next open.')).not.toBeInTheDocument(),
    );
  });

  it('dismisses the saved notice when the agent clicks elsewhere', async () => {
    renderPage([updateProblemConfigMock()]);
    await loaded();
    fireEvent.click(saveForm());
    await screen.findByText('Saved — the app picks this up on its next open.');
    fireEvent.click(document.body);

    await waitFor(() =>
      expect(screen.queryByText('Saved — the app picks this up on its next open.')).not.toBeInTheDocument(),
    );
  });

  it("shows the server's reason when the config cannot be read", async () => {
    renderWithProviders(<ReportProblemSettingsPage />, {
      mocks: [problemConfigErrorMock('Config service is down'), problemSlackMock()],
    });
    expect(await screen.findByText('Config service is down')).toBeInTheDocument();
  });

  it('opens with no categories while the config has not arrived and a saved one has none', async () => {
    renderPage();
    expect(screen.queryAllByTestId('problem-settings-category-name')).toHaveLength(0);
    expect(saveForm()).toBeDisabled();
    await loaded();
    expect(saveForm()).toBeEnabled();
  });

  it('seeds a config whose categories are all hidden', async () => {
    renderWithProviders(<ReportProblemSettingsPage />, {
      mocks: [
        problemConfigMock(
          makeProblemConfig({
            categories: [makeProblemCategory({ is_active: false })],
          }),
        ),
        problemSlackMock(),
      ],
    });
    await waitFor(() => expect(nameInputs()).toHaveLength(1));
    expect(screen.getByRole('switch', { name: 'Shown' })).not.toBeChecked();
  });
});

describe('ReportProblemSettingsPage — where it is announced', () => {
  const channelField = () => screen.getByRole('combobox', { name: 'Slack channel' });
  const slackLoaded = () =>
    waitFor(() => expect(channelField()).toHaveTextContent('#support-alerts'));

  it('shows only this queue on Slack, with its saved channel, and marks private channels', async () => {
    renderPage();
    await slackLoaded();

    expect(screen.getByText('Reported Problems')).toBeInTheDocument();
    // The other five queues live on Support › Slack alerts, not here.
    expect(screen.queryByText('SOS Alerts')).not.toBeInTheDocument();
    expect(screen.getAllByRole('combobox', { name: 'Slack channel' })).toHaveLength(1);
    fireEvent.mouseDown(channelField());
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: 'Off (not posted)' })).toBeInTheDocument();
    expect(within(listbox).getByRole('option', { name: /#leadership/ })).toHaveTextContent('Private');
  });

  it('saves the chosen channel for reported problems only', async () => {
    renderPage([
      updateProblemSlackMock((variables) =>
        JSON.stringify(variables) ===
        JSON.stringify({ portal: 'SUPPORT', routes: [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: 'C0LEADERS1' }] }),
      ),
    ]);
    await slackLoaded();
    fireEvent.mouseDown(channelField());
    fireEvent.click(await screen.findByRole('option', { name: /#leadership/ }));
    fireEvent.click(saveSlack());

    expect(await screen.findByText('Slack alerts saved.')).toBeInTheDocument();
  });

  it('turns the Slack post off with an empty channel', async () => {
    renderPage([
      updateProblemSlackMock((variables) =>
        JSON.stringify(variables) ===
        JSON.stringify({ portal: 'SUPPORT', routes: [{ event: 'SUPPORT_REPORTED_PROBLEM', channel_id: '' }] }),
      ),
    ]);
    await slackLoaded();
    fireEvent.mouseDown(channelField());
    fireEvent.click(await screen.findByRole('option', { name: 'Off (not posted)' }));
    fireEvent.click(saveSlack());

    expect(await screen.findByText('Slack alerts saved.')).toBeInTheDocument();
  });

  it("shows the server's reason when the save is refused, without claiming it saved", async () => {
    renderPage([updateProblemSlackMock(() => true, 'Pick a channel the Duncit Slack bot can see.')]);
    await slackLoaded();
    fireEvent.mouseDown(channelField());
    fireEvent.click(await screen.findByRole('option', { name: /#leadership/ }));
    fireEvent.click(saveSlack());

    expect(await screen.findByText('Pick a channel the Duncit Slack bot can see.')).toBeInTheDocument();
    expect(screen.queryByText('Slack alerts saved.')).not.toBeInTheDocument();
  });

  it("shows the server's reason when the Slack settings cannot be read", async () => {
    renderWithProviders(<ReportProblemSettingsPage />, {
      mocks: [problemConfigMock(), problemSlackErrorMock('Slack settings are unavailable')],
    });
    expect(await screen.findByText('Slack settings are unavailable')).toBeInTheDocument();
  });

  it('keeps the form-fields card working when Slack is not connected', async () => {
    renderWithProviders(<ReportProblemSettingsPage />, {
      mocks: [problemConfigMock(), problemSlackMock(makeProblemSlack({ slack_configured: false, channels: [], routes: [] }))],
    });
    expect(await screen.findByText(/Slack is not connected yet/)).toBeInTheDocument();
    await loaded();
    expect(saveForm()).toBeEnabled();
  });
});
