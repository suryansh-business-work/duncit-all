/**
 * Branding → the Home "All" tab's light- and dark-mode icons: saved by an
 * admin, read back by the public `branding` query the apps draw the tab from.
 */
import { settingsService } from '../../settings.service';
import { BrandingModel } from '../../settings.model';

const LIGHT = 'https://ik.imagekit.io/x/categories/all-light.png';
const DARK = 'https://ik.imagekit.io/x/categories/all-dark.png';

describe('Branding All tab icons', () => {
  it('opens with no dark-mode icon', async () => {
    await expect(settingsService.getBranding()).resolves.toMatchObject({ home_all_vibe_icon_dark_url: '' });
  });

  it('saves both icons, keeps them when another field is saved, and clears the dark one alone', async () => {
    await expect(
      settingsService.updateBranding({ home_all_vibe_icon_url: LIGHT, home_all_vibe_icon_dark_url: DARK }),
    ).resolves.toMatchObject({ home_all_vibe_icon_url: LIGHT, home_all_vibe_icon_dark_url: DARK });

    await settingsService.updateBranding({ support_phone: '+911234567890' });
    await expect(settingsService.getBranding()).resolves.toMatchObject({
      home_all_vibe_icon_url: LIGHT,
      home_all_vibe_icon_dark_url: DARK,
    });

    await expect(settingsService.updateBranding({ home_all_vibe_icon_dark_url: '' })).resolves.toMatchObject({
      home_all_vibe_icon_url: LIGHT,
      home_all_vibe_icon_dark_url: '',
    });
  });

  it('answers blank for a branding document saved before the dark-mode icon existed', async () => {
    await settingsService.updateBranding({ home_all_vibe_icon_url: LIGHT });
    await BrandingModel.collection.updateOne({ singleton_key: 'branding' }, { $unset: { home_all_vibe_icon_dark_url: '' } });
    await expect(settingsService.getBranding()).resolves.toMatchObject({
      home_all_vibe_icon_url: LIGHT,
      home_all_vibe_icon_dark_url: '',
    });
  });
});
