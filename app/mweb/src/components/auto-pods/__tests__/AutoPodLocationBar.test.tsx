import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { mwebAutoPodLabels } from '@duncit/utils';

import AutoPodLocationBar from '../AutoPodLocationBar';
import { OPEN_LOCATION_PICKER_EVENT } from '../../app-header/queries';

const labels = mwebAutoPodLabels((key) => key);

describe('AutoPodLocationBar', () => {
  const opened = vi.fn();
  afterEach(() => {
    globalThis.removeEventListener(OPEN_LOCATION_PICKER_EVENT, opened);
    opened.mockClear();
  });

  it('draws the chosen city and Change on one pill that opens the header picker', () => {
    globalThis.addEventListener(OPEN_LOCATION_PICKER_EVENT, opened);
    render(<AutoPodLocationBar locationId="loc-1" cityLabel="Lucknow" labels={labels} />);

    const pill = screen.getByTestId('auto-pod-location-bar');
    expect(pill).toHaveTextContent(`Lucknow · ${labels.changeLocation}`);
    expect(pill).toHaveAccessibleName(
      `${labels.locationLabel}: Lucknow · ${labels.changeLocation}`,
    );
    fireEvent.click(pill);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['', 'Lucknow'],
    ['loc-1', undefined],
  ])('reads as every city for id %j and label %j', (locationId, cityLabel) => {
    render(<AutoPodLocationBar locationId={locationId} cityLabel={cityLabel} labels={labels} />);
    expect(screen.getByTestId('auto-pod-location-bar')).toHaveTextContent(
      `${labels.allLocations} · ${labels.changeLocation}`,
    );
  });
});
