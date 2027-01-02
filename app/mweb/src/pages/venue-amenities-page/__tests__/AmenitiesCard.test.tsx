import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { fallbackT } from '../../../i18n/fallback';
import { setupConfig, setupVenue } from '../../venue-setup-shared/__tests__/fixtures';
import type { SetupConfig } from '../../venue-setup-shared/queries';
import AmenitiesCard from '../AmenitiesCard';

const mount = (save = vi.fn().mockResolvedValue(undefined), config: Partial<SetupConfig> = {}) => {
  render(<AmenitiesCard venue={setupVenue()} config={setupConfig(config)} save={save} />);
  return save;
};

const chip = (id: string) => screen.getByTestId(id);
const search = (text: string) => fireEvent.change(screen.getByTestId('venue-amenities-search'), { target: { value: text } });
const addOwn = (group: string, text: string) => {
  fireEvent.click(screen.getByTestId(`amenity-${group}-add`));
  fireEvent.change(screen.getByTestId('field-entry'), { target: { value: text } });
  fireEvent.click(screen.getByTestId(`amenity-${group}-add-form-check`));
};
const saveNow = () => fireEvent.click(screen.getByTestId('venue-amenities-save'));

describe('AmenitiesCard', () => {
  it('shows the three lists with the venue’s picks and own entries, and Save off', () => {
    mount();
    expect(screen.getByText(fallbackT('partners.registerVenuePage.amenities'))).toBeInTheDocument();
    expect(chip('amenity-amenities-Wi-Fi')).toHaveAttribute('aria-checked', 'true');
    expect(chip('amenity-amenities-Parking')).toHaveAttribute('aria-checked', 'false');
    expect(chip('amenity-security-own-Bouncer on duty')).toHaveAccessibleName(
      fallbackT('partners.registerVenuePage.removeOwnEntry', { vars: { entry: 'Bouncer on duty' } }),
    );
    expect(screen.getByTestId('venue-amenities-search')).toHaveAccessibleName(fallbackT('partners.registerVenuePage.searchAmenities'));
    expect(screen.getByTestId('venue-amenities-save')).toBeDisabled();
  });

  it('puts each list’s Add in the same row as its choices', () => {
    mount();
    const row = screen.getByRole('group', { name: fallbackT('partners.registerVenuePage.amenities') });
    expect(row).toContainElement(chip('amenity-amenities-Wi-Fi'));
    expect(row).toContainElement(screen.getByTestId('amenity-amenities-add'));
  });

  it('picks and drops catalogue options, and saves the three lists only', async () => {
    const save = mount();
    fireEvent.click(chip('amenity-amenities-Parking'));
    fireEvent.click(chip('amenity-amenities-Wi-Fi'));
    fireEvent.click(chip('amenity-facilities-Stage'));
    expect(chip('amenity-amenities-Parking')).toHaveAttribute('aria-checked', 'true');
    saveNow();
    expect(await screen.findByTestId('venue-amenities-saved')).toHaveTextContent(fallbackT('partners.venueSetup.saved'));
    expect(save).toHaveBeenCalledWith({ amenities: ['Parking'], facilities: ['Stage'], security: ['CCTV', 'Bouncer on duty'] });
    await waitFor(() => expect(screen.getByTestId('venue-amenities-save')).toBeDisabled());
  });

  it('adds an entry of the venue’s own, and removes one', async () => {
    const save = mount();
    addOwn('facilities', 'Green room');
    expect(await screen.findByTestId('amenity-facilities-own-Green room')).toBeInTheDocument();
    const bouncer = chip('amenity-security-own-Bouncer on duty');
    fireEvent.click(bouncer.querySelector('.MuiChip-deleteIcon') as Element);
    expect(screen.queryByTestId('amenity-security-own-Bouncer on duty')).toBeNull();
    saveNow();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ amenities: ['Wi-Fi'], facilities: ['Green room'], security: ['CCTV'] }));
  });

  it('picks the catalogue option when a typed entry is one, in the catalogue’s spelling', async () => {
    mount();
    addOwn('facilities', 'projector');
    await waitFor(() => expect(chip('amenity-facilities-Projector')).toHaveAttribute('aria-checked', 'true'));
    expect(screen.queryByTestId('amenity-facilities-own-projector')).toBeNull();
  });

  it('stops offering “+” once a list holds the server’s limit of own entries', async () => {
    mount();
    expect(screen.queryByTestId('amenity-security-limit')).toBeNull();
    addOwn('security', 'Guard');
    expect(await screen.findByTestId('amenity-security-limit')).toHaveTextContent(
      fallbackT('partners.registerVenuePage.ownEntryLimitReached', { vars: { limit: 2 } }),
    );
    expect(screen.queryByTestId('amenity-security-add')).toBeNull();
  });

  it('narrows every list to the search, says which found nothing, and clears it', () => {
    mount();
    search('park');
    const amenities = screen.getByTestId('amenity-group-amenities');
    expect(within(amenities).getByTestId('amenity-amenities-Parking')).toBeInTheDocument();
    expect(within(amenities).queryByTestId('amenity-amenities-Wi-Fi')).toBeNull();
    expect(screen.queryByTestId('amenity-amenities-no-match')).toBeNull();
    expect(screen.getByTestId('amenity-facilities-no-match')).toHaveTextContent(
      fallbackT('partners.registerVenuePage.amenitySearchNoMatch', { vars: { term: 'park' } }),
    );
    search('bouncer');
    expect(screen.getByTestId('amenity-security-own-Bouncer on duty')).toBeInTheDocument();
    expect(screen.queryByTestId('amenity-security-no-match')).toBeNull();
    fireEvent.click(screen.getByTestId('venue-amenities-search-clear'));
    expect(screen.getByTestId('venue-amenities-search')).toHaveValue('');
    expect(screen.queryByTestId('amenity-facilities-no-match')).toBeNull();
  });

  it('offers a search that found nothing as a new entry', () => {
    mount();
    search('Hookah');
    fireEvent.click(screen.getByTestId('amenity-amenities-add'));
    expect(screen.getByTestId('field-entry')).toHaveValue('Hookah');
  });

  it('lets any number of own entries in while the server sets no limit', () => {
    mount(undefined, { own_option_limit: null, own_option_max_length: null });
    expect(screen.getByTestId('amenity-security-add')).toBeInTheDocument();
  });

  it('shows the server’s reason when it refuses the save', async () => {
    mount(vi.fn().mockRejectedValue(new Error('Too many entries')));
    fireEvent.click(chip('amenity-amenities-Parking'));
    saveNow();
    expect(await screen.findByTestId('venue-amenities-error')).toHaveTextContent('Too many entries');
    expect(screen.getByTestId('venue-amenities-save')).toBeEnabled();
  });
});
