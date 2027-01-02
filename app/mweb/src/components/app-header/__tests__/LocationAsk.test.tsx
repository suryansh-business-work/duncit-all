import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import LocationAsk from '../LocationAsk';
import { fallbackT } from '../../../i18n/fallback';

const t = (key: string) => fallbackT(`mweb.locationAsk.${key}`);
const ask = (over: Partial<Parameters<typeof LocationAsk>[0]> = {}) => {
  const props = { open: true, locating: false, onAllow: vi.fn(), onManual: vi.fn(), ...over };
  render(<LocationAsk {...props} />);
  return props;
};

describe('the full-screen location ask', () => {
  it('is a named dialog with the two ways on', () => {
    const props = ask();
    expect(screen.getByRole('dialog', { name: t('title') })).toHaveAccessibleDescription(t('body'));
    fireEvent.click(screen.getByRole('button', { name: t('allow') }));
    expect(props.onAllow).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: t('manual') }));
    expect(props.onManual).toHaveBeenCalledTimes(1);
  });

  it('takes Escape as choosing by hand', () => {
    const props = ask();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(props.onManual).toHaveBeenCalledTimes(1);
  });

  it('keeps the choice by hand open while the browser is being asked', () => {
    ask({ locating: true });
    expect(screen.getByTestId('location-ask-allow')).toBeDisabled();
    expect(screen.getByTestId('location-ask-manual')).toBeEnabled();
  });

  it('draws the map as a decoration, not as a named picture', () => {
    ask();
    const art = screen.getByTestId('location-ask-art');
    expect(art).toHaveAttribute('alt', '');
    expect(decodeURIComponent(art.getAttribute('src') ?? '')).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
  });

  it('is nothing while closed', () => {
    ask({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
