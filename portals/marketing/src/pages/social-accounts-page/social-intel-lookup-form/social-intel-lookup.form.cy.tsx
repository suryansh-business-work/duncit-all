import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { handleOf, lookupDefaults, lookupSchema, SocialIntelLookupForm } from '.';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const messages = (result: ReturnType<ReturnType<typeof lookupSchema>['safeParse']>) => (result.success ? '' : result.error.issues.map((issue) => issue.message).join(' | '));

describe('handleOf', () => {
  it('reads a handle from a profile link, an @handle or a bare username', () => {
    expect(handleOf('https://www.instagram.com/LucknowTheatre/?hl=en')).toBe('lucknowtheatre');
    expect(handleOf('instagram.com/lucknow.theatre')).toBe('lucknow.theatre');
    expect(handleOf('@Lucknow_Theatre')).toBe('lucknow_theatre');
    expect(handleOf('  lucknowtheatre ')).toBe('lucknowtheatre');
  });
});

describe('lookupSchema', () => {
  const schema = lookupSchema(t);

  it('takes a username or link with an optional place', () => {
    expect(schema.safeParse({ ...lookupDefaults, username: 'https://www.instagram.com/lucknowtheatre/', city: 'Lucknow' }).success).toBe(true);
  });

  it('refuses a missing or malformed username and an overlong place', () => {
    expect(messages(schema.safeParse(lookupDefaults))).toBe('marketing.socialIntel.usernameRequired');
    expect(messages(schema.safeParse({ ...lookupDefaults, username: 'not a handle!' }))).toBe('marketing.socialIntel.usernameInvalid');
    expect(messages(schema.safeParse({ ...lookupDefaults, username: '.dotfirst' }))).toBe('marketing.socialIntel.usernameInvalid');
    expect(messages(schema.safeParse({ ...lookupDefaults, username: 'ok', city: 'c'.repeat(81) }))).toBe('marketing.socialIntel.placeTooLong:{"max":80}');
  });
});

describe('SocialIntelLookupForm', () => {
  it('sends the username, place and refresh choice', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<SocialIntelLookupForm busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('social-intel-username'), { target: { value: '@lucknowtheatre' } });
    fireEvent.change(screen.getByTestId('social-intel-city'), { target: { value: 'Lucknow' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Read again from Instagram (uses a request)' }));
    fireEvent.click(screen.getByTestId('social-intel-lookup'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ username: '@lucknowtheatre', city: 'Lucknow', area: '', refresh: true }));
  });

  it('says what is wrong instead of looking up', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<SocialIntelLookupForm busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('social-intel-lookup'));
    expect(await screen.findByText('Enter an Instagram username or profile link.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
