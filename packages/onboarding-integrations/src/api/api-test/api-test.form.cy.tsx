import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { fallbackT } from '../../i18n';
import ApiTestForm from './api-test.form';
import { isJsonObject, makeApiTestSchema, paramsTemplate } from './api-test.types';

const invalid = fallbackT('onboardingIntegrations.api.paramsInvalid');

describe('Test API schema', () => {
  it('accepts one JSON object, or nothing at all', () => {
    const schema = makeApiTestSchema(fallbackT);
    expect(schema.safeParse({ params: '{"request_no":"DUN-1"}' }).success).toBe(true);
    expect(schema.safeParse({ params: '   ' }).success).toBe(true);
  });

  it.each([['[1,2]'], ['{oops'], ['"text"'], ['null'], ['42']])('refuses %s the way the server does', (params) => {
    const result = makeApiTestSchema(fallbackT).safeParse({ params });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(invalid);
  });

  it('tells a JSON object from every other JSON value', () => {
    expect(isJsonObject('{}')).toBe(true);
    expect(isJsonObject('[]')).toBe(false);
    expect(isJsonObject('null')).toBe(false);
    expect(isJsonObject('')).toBe(false);
  });

  it('starts the tester with each parameter named and empty', () => {
    expect(paramsTemplate([])).toBe('{}');
    const template = paramsTemplate([
      { name: 'date', in: 'query', type: 'string', required: true, description: '' },
      { name: 'kind', in: 'query', type: 'string', required: false, description: '' },
    ]);
    expect(JSON.parse(template)).toEqual({ date: '', kind: '' });
  });
});

describe('ApiTestForm', () => {
  it('sends the parameters it was given', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<ApiTestForm endpointId="slots" initialParams='{"date":"2026-12-10"}' onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('api-test-run-slots'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]).toEqual([{ params: '{"date":"2026-12-10"}' }, expect.anything()]);
  });

  it('shows the error on the field and sends nothing when the JSON is broken', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<ApiTestForm endpointId="slots" initialParams="{}" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('api-test-params-slots'), { target: { value: '{oops' } });
    fireEvent.click(screen.getByTestId('api-test-run-slots'));
    expect(await screen.findByText(invalid)).toBeInTheDocument();
    expect(screen.getByTestId('api-test-params-slots')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('says it is testing while the request is out', async () => {
    let finish: () => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<ApiTestForm endpointId="types" initialParams="{}" onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('api-test-run-types'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(screen.getByTestId('api-test-run-types')).toHaveTextContent(fallbackT('onboardingIntegrations.api.testing'));
    finish();
    await waitFor(() => expect(screen.getByTestId('api-test-run-types')).toHaveTextContent(fallbackT('onboardingIntegrations.api.test')));
  });
});
