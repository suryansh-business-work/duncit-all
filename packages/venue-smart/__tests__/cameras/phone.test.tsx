import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { asPhone } from '../common/phoneWidth';
import { list, mountCameras } from './camerasMount';

afterEach(() => vi.unstubAllGlobals());

describe('Cameras on a phone', () => {
  it('gives each camera row its icon disc, as the app lists them', async () => {
    asPhone();
    mountCameras({ answers: { VenueSmartCameras: list() } });
    expect(within(await screen.findByTestId('camera-cam-1')).getByTestId('VideocamIcon')).toBeTruthy();
  });
});
