// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetailsValues } from '../src/details-schema';
import type { ContactCheck } from '../src/operations';
import { blockMessage, useContactCheck, type ContactCheckReporter } from '../src/react/useContactCheck';
import { copy, DETAILS, mockApi, ok, refused, URL } from '../src/testing';

afterEach(() => vi.unstubAllGlobals());

/** The hook as a form uses it: watching the form's own email and number boxes. */
function renderCheck(initial: DetailsValues, report: ContactCheckReporter = vi.fn()) {
  return renderHook(() => {
    const form = useForm<DetailsValues>({ defaultValues: initial });
    return { form, check: useContactCheck(URL, 'VENUE', form.control, copy, report) };
  });
}

/** Answers each ask from the email or number in it, the way the API would. */
function contactApi(byEmail: Record<string, ContactCheck['email_block']>, byPhone: Record<string, ContactCheck['phone_block']> = {}) {
  return mockApi({
    EarnRoleContactCheck: (v) =>
      ok({
        earnMeetingContactCheck: {
          email_block: typeof v.email === 'string' ? (byEmail[v.email] ?? null) : null,
          phone_block: typeof v.phone_number === 'string' ? (byPhone[`${String(v.phone_extension)} ${v.phone_number}`] ?? null) : null,
        },
      }),
  });
}

describe('useContactCheck', () => {
  it('asks once typing stops, holds Continue while it waits, and finds nothing wrong with a free contact', async () => {
    const api = contactApi({});
    const { result } = renderCheck(DETAILS);
    expect(result.current.check.checking).toBe(true);

    await waitFor(() => expect(result.current.check.checking).toBe(false));
    expect(result.current.check).toEqual({ emailError: null, phoneError: null, checking: false });
    expect(api.calls.map((call) => call.variables)).toEqual(
      expect.arrayContaining([
        { kind: 'VENUE', email: 'asha@example.com' },
        { kind: 'VENUE', phone_extension: '+91', phone_number: '9876543210' },
      ]),
    );
  });

  it('says why each box cannot book, in the copy the surface passed', async () => {
    contactApi({ 'asha@example.com': 'IN_PROCESS' }, { '+91 9876543210': 'ACTIVE_REQUEST' });
    const { result } = renderCheck(DETAILS);
    await waitFor(() => expect(result.current.check.emailError).toBe(copy.contactInProcess));
    await waitFor(() => expect(result.current.check.phoneError).toBe(copy.contactActiveRequest));
  });

  it('asks again when the email changes, and the newer answer wins', async () => {
    contactApi({ 'asha@example.com': 'ONBOARDED' });
    const { result } = renderCheck(DETAILS);
    await waitFor(() => expect(result.current.check.emailError).toBe(copy.contactOnboarded));

    act(() => result.current.form.setValue('email', 'new@example.com'));
    await waitFor(() => expect(result.current.check.emailError).toBeNull());
  });

  it('asks nothing and says nothing about a half-typed email or number', async () => {
    const api = contactApi({});
    const { result } = renderCheck({ ...DETAILS, email: 'asha@', phone_number: '98' });
    expect(result.current.check).toEqual({ emailError: null, phoneError: null, checking: false });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.calls).toEqual([]);
  });

  it('reports a failed ask to the surface and blocks nothing', async () => {
    mockApi({ EarnRoleContactCheck: () => refused('Server down') });
    const report = vi.fn<ContactCheckReporter>();
    const { result } = renderCheck(DETAILS, report);

    await waitFor(() => expect(report).toHaveBeenCalledTimes(2));
    expect(report.mock.calls.map(([, field, kind]) => `${field}:${kind}`).sort()).toEqual(['email:VENUE', 'phone_number:VENUE']);
    await waitFor(() => expect(result.current.check.checking).toBe(false));
    expect(result.current.check.emailError).toBeNull();
  });
});

describe('blockMessage', () => {
  it("says each block in the surface's own words, and nothing for a free contact", () => {
    expect(blockMessage('ACTIVE_REQUEST', copy)).toBe(copy.contactActiveRequest);
    expect(blockMessage('IN_PROCESS', copy)).toBe(copy.contactInProcess);
    expect(blockMessage('ONBOARDED', copy)).toBe(copy.contactOnboarded);
    expect(blockMessage('FREE', copy)).toBeNull();
    expect(blockMessage(null, copy)).toBeNull();
  });
});
