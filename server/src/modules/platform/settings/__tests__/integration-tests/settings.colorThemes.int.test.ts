/**
 * Branding → Colour themes and the "Host your own pod" picture: saved by an
 * admin, read back by the public `branding` query the apps theme from.
 */
import { settingsService } from '../../settings.service';
import { BrandingModel } from '../../settings.model';

describe('Branding colour themes', () => {
  it('opens on violet, dark, every theme offered and no host-card picture', async () => {
    await expect(settingsService.getBranding()).resolves.toMatchObject({
      default_color_theme: 'violet',
      default_color_mode: 'DARK',
      enabled_color_themes: [],
      home_host_cta_image_url: '',
      home_discover_card_image_url: '',
    });
  });

  it('saves the defaults, the offered list and the picture, and reads them back', async () => {
    const saved = await settingsService.updateBranding({
      default_color_theme: 'ocean',
      default_color_mode: 'SYSTEM',
      enabled_color_themes: ['ocean', 'violet', 'ocean'],
      home_host_cta_image_url: 'https://ik.imagekit.io/x/branding/host-cta.webp',
      home_discover_card_image_url: 'https://ik.imagekit.io/x/branding/discover-map.webp',
    });
    expect(saved).toMatchObject({
      default_color_theme: 'ocean',
      default_color_mode: 'SYSTEM',
      enabled_color_themes: ['violet', 'ocean'],
      home_host_cta_image_url: 'https://ik.imagekit.io/x/branding/host-cta.webp',
      home_discover_card_image_url: 'https://ik.imagekit.io/x/branding/discover-map.webp',
    });
    await expect(settingsService.getBranding()).resolves.toMatchObject({ default_color_theme: 'ocean' });
  });

  it('leaves the colour themes alone when another branding field is saved', async () => {
    await settingsService.updateBranding({ default_color_theme: 'teal', enabled_color_themes: ['teal'] });
    await settingsService.updateBranding({ support_phone: '+911234567890' });
    await expect(settingsService.getBranding()).resolves.toMatchObject({
      default_color_theme: 'teal',
      enabled_color_themes: ['teal'],
    });
  });

  it('refuses an unknown theme and stores nothing from that save', async () => {
    await settingsService.updateBranding({ default_color_theme: 'berry' });
    await expect(
      settingsService.updateBranding({ default_color_theme: 'rose', support_phone: '+910000000000' }),
    ).rejects.toThrow('Unknown colour theme "rose"');
    await expect(
      settingsService.updateBranding({ enabled_color_themes: ['berry', 'rose'] }),
    ).rejects.toThrow('Unknown colour theme "rose"');
    const branding = await settingsService.getBranding();
    expect(branding.default_color_theme).toBe('berry');
    expect(branding.support_phone).not.toBe('+910000000000');
  });

  it('resets to violet / DARK / every theme when cleared', async () => {
    await settingsService.updateBranding({ default_color_theme: 'coral', default_color_mode: 'LIGHT', enabled_color_themes: ['coral'] });
    await expect(
      settingsService.updateBranding({ default_color_theme: '', default_color_mode: null, enabled_color_themes: [] }),
    ).resolves.toMatchObject({ default_color_theme: 'violet', default_color_mode: 'DARK', enabled_color_themes: [] });
  });

  it('answers the defaults for a branding document saved before colour themes existed', async () => {
    await settingsService.updateBranding({ app_name: 'Duncit' });
    await BrandingModel.collection.updateOne(
      { singleton_key: 'branding' },
      { $unset: { default_color_theme: '', default_color_mode: '', enabled_color_themes: '', home_host_cta_image_url: '', home_discover_card_image_url: '' } },
    );
    await expect(settingsService.getBranding()).resolves.toMatchObject({
      default_color_theme: 'violet',
      default_color_mode: 'DARK',
      enabled_color_themes: [],
      home_discover_card_image_url: '',
    });
  });
});
