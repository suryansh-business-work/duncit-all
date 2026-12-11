import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { flush, renderWithProviders } from '../../../../__tests__/testkit';
import { makeProfileLinkSettings } from '../../../../__tests__/mocks';
import { ProfileLinksForm, profileLinkIssueText, profileLinksFormValues, profileLinksInput, profileLinksSchema } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const parse = (rows: Partial<ReturnType<typeof profileLinksFormValues>['links'][number]>[]) => {
  const values = profileLinksFormValues([]);
  rows.forEach((row) => {
    const at = values.links.findIndex((link) => link.platform === row.platform);
    values.links[at] = { ...values.links[at], ...row };
  });
  const result = profileLinksSchema(t).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
};

describe('profile links values', () => {
  it('starts from every network in order, filling the ones the server sent', () => {
    const values = profileLinksFormValues([{ platform: 'YOUTUBE', enabled: true, url: 'https://youtube.com/@duncit', tooltip: 'Watch' }]);
    expect(values.links.map((row) => row.platform)).toEqual(['FACEBOOK', 'INSTAGRAM', 'YOUTUBE', 'THREADS', 'X', 'SNAPCHAT', 'LINKEDIN', 'WHATSAPP', 'TELEGRAM', 'PINTEREST']);
    expect(values.links[2]).toEqual({ platform: 'YOUTUBE', enabled: true, url: 'https://youtube.com/@duncit', tooltip: 'Watch' });
    expect(values.links[0]).toEqual({ platform: 'FACEBOOK', enabled: false, url: '', tooltip: '' });
  });

  it('reads a row the server sent without its optional parts as off and blank', () => {
    expect(profileLinksFormValues([{ platform: 'X' }]).links[4]).toEqual({ platform: 'X', enabled: false, url: '', tooltip: '' });
  });

  it('sends every row trimmed', () => {
    const values = profileLinksFormValues([]);
    values.links[1] = { platform: 'INSTAGRAM', enabled: true, url: '  https://instagram.com/duncit  ', tooltip: ' Hi ' };
    const input = profileLinksInput(values);
    expect(input).toHaveLength(10);
    expect(input[1]).toEqual({ platform: 'INSTAGRAM', enabled: true, url: 'https://instagram.com/duncit', tooltip: 'Hi' });
  });

  it('words each refusal with the network and its sites', () => {
    expect(profileLinkIssueText(t, 'X', 'URL_REQUIRED')).toBe('marketing.profileLinks.urlRequired:{"name":"ui.brandSocial.platforms.x"}');
    expect(profileLinkIssueText(t, 'X', 'NOT_HTTPS')).toBe('marketing.profileLinks.notHttps');
    expect(profileLinkIssueText(t, 'X', 'WRONG_SITE')).toBe('marketing.profileLinks.wrongSite:{"name":"ui.brandSocial.platforms.x","sites":"x.com / twitter.com"}');
    expect(profileLinkIssueText(t, 'X', 'URL_TOO_LONG')).toBe('marketing.profileLinks.urlTooLong:{"max":300}');
  });
});

describe('profileLinksSchema', () => {
  it('takes networks that are off with no link, and ones that are on with their own site', () => {
    expect(parse([{ platform: 'FACEBOOK', enabled: true, url: 'https://www.facebook.com/duncitapp' }])).toEqual([]);
  });

  it('refuses a network switched on without a link, on the link field', () => {
    expect(parse([{ platform: 'THREADS', enabled: true, url: '' }])).toEqual(['links.3.url marketing.profileLinks.urlRequired:{"name":"ui.brandSocial.platforms.threads"}']);
  });

  it('refuses a link that is not https, on another site, or too long, even while off', () => {
    expect(parse([{ platform: 'X', url: 'http://x.com/duncit' }])).toEqual(['links.4.url marketing.profileLinks.notHttps']);
    expect(parse([{ platform: 'X', url: 'https://instagram.com/duncit' }])).toEqual([
      'links.4.url marketing.profileLinks.wrongSite:{"name":"ui.brandSocial.platforms.x","sites":"x.com / twitter.com"}',
    ]);
    expect(parse([{ platform: 'X', url: `https://x.com/${'a'.repeat(300)}` }])).toEqual(['links.4.url marketing.profileLinks.urlTooLong:{"max":300}']);
  });

  it('takes hover text of 80 characters and refuses 81', () => {
    expect(parse([{ platform: 'X', tooltip: 'h'.repeat(80) }])).toEqual([]);
    expect(parse([{ platform: 'X', tooltip: 'h'.repeat(81) }])).toEqual(['links.4.tooltip marketing.profileLinks.tooltipTooLong:{"max":80}']);
  });
});

describe('ProfileLinksForm', () => {
  const renderForm = (over: Partial<Parameters<typeof ProfileLinksForm>[0]> = {}) => {
    const onSubmit = vi.fn(async () => undefined);
    renderWithProviders(<ProfileLinksForm links={makeProfileLinkSettings().links} lastSaved="10 Dec 2026, 3:30 pm" canEdit onSubmit={onSubmit} {...over} />);
    return onSubmit;
  };

  it('shows each network with its switch, link and hover text, a live preview and when it was saved', async () => {
    renderForm();
    expect(screen.getAllByRole('switch')).toHaveLength(10);
    expect(screen.getByRole('switch', { name: 'Show Instagram' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Instagram link' })).toHaveValue('https://www.instagram.com/duncit_app/');
    expect(screen.getByRole('textbox', { name: 'Instagram link' })).toHaveAccessibleDescription('Duncit’s profile, as a full link on instagram.com.');
    expect(within(screen.getByTestId('profile-links-preview')).getByRole('link', { name: 'Instagram (opens in a new tab)' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/duncit_app/'
    );
    expect(screen.getByTestId('profile-links-last-saved')).toHaveTextContent('Last saved 10 Dec 2026, 3:30 pm');
    expect(screen.getByTestId('profile-links-save')).toBeDisabled();
    expect(screen.queryByTestId('profile-links-read-only')).not.toBeInTheDocument();
  });

  it('switches a network on, previews it as it is typed, and saves every row', async () => {
    const onSubmit = renderForm();
    await act(flush);
    fireEvent.click(screen.getByRole('switch', { name: 'Show YouTube' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'YouTube link' }), { target: { value: 'https://youtube.com/@duncit' } });
    fireEvent.change(within(screen.getByTestId('profile-link-YOUTUBE')).getByRole('textbox', { name: 'Hover text' }), { target: { value: 'Watch us' } });
    expect(await within(screen.getByTestId('profile-links-preview')).findByRole('link', { name: 'YouTube (opens in a new tab)' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('profile-links-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('profile-links-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const sent = (onSubmit.mock.calls[0] as unknown[])[0] as ReturnType<typeof profileLinksInput>;
    expect(sent).toHaveLength(10);
    expect(sent[2]).toEqual({ platform: 'YOUTUBE', enabled: true, url: 'https://youtube.com/@duncit', tooltip: 'Watch us' });
  });

  it('says what is wrong with a link and does not save it', async () => {
    const onSubmit = renderForm();
    await act(flush);
    fireEvent.click(screen.getByRole('switch', { name: 'Show Facebook' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Facebook link' }), { target: { value: 'https://instagram.com/duncit' } });
    expect(await screen.findByText('This must be a Facebook link, on facebook.com / fb.com / fb.me.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('profile-links-save'));
    await act(flush);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('notes an empty preview when nothing is switched on, and hides the save time when never saved', () => {
    renderForm({ links: makeProfileLinkSettings().links.map((link) => ({ ...link, enabled: false })), lastSaved: null });
    expect(screen.getByTestId('profile-links-preview-empty')).toHaveTextContent('Every network is switched off');
    expect(screen.queryByTestId('profile-links-last-saved')).not.toBeInTheDocument();
  });

  it('is read-only, with no save button, for someone who may not change it', () => {
    renderForm({ canEdit: false });
    expect(screen.getByTestId('profile-links-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-links-save')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Show Instagram' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Instagram link' })).toBeDisabled();
  });
});
