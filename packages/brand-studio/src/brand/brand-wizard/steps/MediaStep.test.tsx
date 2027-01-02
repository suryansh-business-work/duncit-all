import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import MediaStep from './MediaStep';
import { renderWithProviders } from '../../../../__tests__/render';

afterEach(cleanup);

const mount = (appLayout: boolean, logo: string) => {
  const values: Record<string, string> = { logo_url: logo, cover_image_url: '' };
  const watch = ((name: string) => values[name]) as unknown as Parameters<typeof MediaStep>[0]['watch'];
  return renderWithProviders(
    <MediaStep
      appLayout={appLayout}
      watch={watch}
      setValue={vi.fn()}
      control={{} as Parameters<typeof MediaStep>[0]['control']}
      locked={false}
      onPickImage={vi.fn()}
    />,
  );
};

const button = (testId: string, name: string) => within(screen.getByTestId(testId)).getByRole('button', { name });

describe('MediaStep picture button', () => {
  it('is soft under a picked picture on the member apps, outlined while empty', () => {
    mount(true, 'https://cdn.example.com/logo.png');
    expect(button('brand-wizard-logo', 'Change').className).toContain('MuiButton-text');
    expect(button('brand-wizard-cover', 'Upload').className).toContain('MuiButton-outlined');
  });

  it('stays outlined on the portal once a picture is picked', () => {
    mount(false, 'https://cdn.example.com/logo.png');
    expect(button('brand-wizard-logo', 'Change').className).toContain('MuiButton-outlined');
  });
});
