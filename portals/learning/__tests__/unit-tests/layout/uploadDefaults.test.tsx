import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { UploadDefaultsProvider, useRegisterUploadDefaults, useUploadDefaults } from '../../../src/layout/uploadDefaults';

function Page({ portal, playlist }: Readonly<{ portal?: string | null; playlist?: string | null }>) {
  useRegisterUploadDefaults(portal, playlist);
  return <p>a page</p>;
}

function Readout() {
  return <output data-testid="defaults">{JSON.stringify(useUploadDefaults())}</output>;
}

/** Shows one page at a time, the way the router does. */
function Pages() {
  const [shown, setShown] = useState<'portal' | 'watch' | 'none'>('portal');
  return (
    <UploadDefaultsProvider>
      {shown === 'portal' && <Page portal="crm" />}
      {shown === 'watch' && <Page portal="finance" playlist="Month end" />}
      <Readout />
      <button type="button" onClick={() => setShown('watch')}>
        watch
      </button>
      <button type="button" onClick={() => setShown('none')}>
        dashboard
      </button>
    </UploadDefaultsProvider>
  );
}

const defaults = () => screen.getByTestId('defaults').textContent;

describe('Upload defaults', () => {
  it('knows nothing until a page says what it shows', () => {
    render(
      <UploadDefaultsProvider>
        <Readout />
      </UploadDefaultsProvider>,
    );

    expect(defaults()).toBe('{}');
  });

  it('holds the console and the playlist of the open page, and follows the next page', () => {
    render(<Pages />);
    expect(defaults()).toBe('{"portal":"crm"}');

    fireEvent.click(screen.getByRole('button', { name: 'watch' }));

    expect(defaults()).toBe('{"portal":"finance","playlist":"Month end"}');
  });

  it('forgets the page when it goes away', () => {
    render(<Pages />);

    fireEvent.click(screen.getByRole('button', { name: 'dashboard' }));

    expect(defaults()).toBe('{}');
  });

  it('leaves out what a page does not know (no console, no playlist)', () => {
    render(
      <UploadDefaultsProvider>
        <Page portal={null} playlist={undefined} />
        <Readout />
      </UploadDefaultsProvider>,
    );

    expect(defaults()).toBe('{}');
  });

  it('lets a page tell nobody when it is shown outside the shell', () => {
    render(<Page portal="crm" playlist="Calling basics" />);

    expect(screen.getByText('a page')).toBeTruthy();
  });
});
