import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import LegalLinksSection from '../LegalLinksSection';
import PlatformAssetsSection from '../PlatformAssetsSection';
import WebsiteAssetsSection from '../WebsiteAssetsSection';
import { PLATFORM_SECTIONS } from '../sizeGuides';
import type { BrandingFormState } from '../queries';
import { FormHarness } from './form-harness';

vi.mock('../../../components/MediaPickerField', async () => ({
  default: (await import('./form-harness')).MediaPickerFieldStub,
}));

/** The last form a section wrote. */
const lastForm = (onForm: ReturnType<typeof vi.fn>) => onForm.mock.lastCall?.[0] as BrandingFormState;

const typeInto = (name: string, value: string) => {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
};

describe('LegalLinksSection', () => {
  it('stores both legal links with surrounding spaces trimmed', () => {
    const onForm = vi.fn();
    render(
      <FormHarness onForm={onForm}>
        {(form, setForm) => <LegalLinksSection form={form} setForm={setForm} />}
      </FormHarness>,
    );

    typeInto('Terms & Conditions URL', '  https://duncit.com/terms  ');
    expect(lastForm(onForm).terms_url).toBe('https://duncit.com/terms');

    typeInto('Privacy Policy URL', 'https://duncit.com/privacy ');
    expect(lastForm(onForm)).toMatchObject({
      terms_url: 'https://duncit.com/terms',
      privacy_url: 'https://duncit.com/privacy',
    });
  });
});

describe('WebsiteAssetsSection', () => {
  it('writes every website asset and store link to its own field', () => {
    const onForm = vi.fn();
    render(
      <FormHarness onForm={onForm}>
        {(form, setForm) => <WebsiteAssetsSection form={form} setForm={setForm} />}
      </FormHarness>,
    );

    typeInto('Header logo', 'https://cdn.duncit.com/web/header.svg');
    typeInto('Footer logo', 'https://cdn.duncit.com/web/footer.svg');
    typeInto('Favicon', 'https://cdn.duncit.com/web/favicon.png');
    typeInto('Android app URL (Google Play)', 'https://play.google.com/store/apps/details?id=com.duncit');
    typeInto('iOS app URL (App Store)', 'https://apps.apple.com/app/duncit/id1');
    typeInto('Minimum supported app version', '1.50.0');

    expect(lastForm(onForm)).toMatchObject({
      website_header_logo_url: 'https://cdn.duncit.com/web/header.svg',
      website_footer_logo_url: 'https://cdn.duncit.com/web/footer.svg',
      website_favicon_url: 'https://cdn.duncit.com/web/favicon.png',
      android_app_url: 'https://play.google.com/store/apps/details?id=com.duncit',
      ios_app_url: 'https://apps.apple.com/app/duncit/id1',
      app_min_supported_version: '1.50.0',
    });
  });
});

const splash = () => screen.getByRole('group', { name: 'Splash screen' });
const foldSplash = () => screen.getByRole('group', { name: 'Splash screen for fold phones and tablets' });

describe('PlatformAssetsSection', () => {
  const [mweb] = PLATFORM_SECTIONS;

  it('reads a stored empty splash type as Image and stores favicon, logo and splash per platform', () => {
    const onForm = vi.fn();
    render(
      <FormHarness onForm={onForm} initial={{ mweb_splash_type: '' }}>
        {(form, setForm) => <PlatformAssetsSection prefix="mweb" sizes={mweb.sizes} form={form} setForm={setForm} />}
      </FormHarness>,
    );

    expect(within(splash()).getByRole('button', { name: 'Image' })).toHaveAttribute('aria-pressed', 'true');
    typeInto('Favicon', 'https://cdn.duncit.com/mweb/favicon.png');
    typeInto('Logo', 'https://cdn.duncit.com/mweb/logo.svg');
    typeInto('Splash image', 'https://cdn.duncit.com/mweb/splash.jpg');

    expect(lastForm(onForm)).toMatchObject({
      mweb_favicon_url: 'https://cdn.duncit.com/mweb/favicon.png',
      mweb_logo_url: 'https://cdn.duncit.com/mweb/logo.svg',
      mweb_splash_url: 'https://cdn.duncit.com/mweb/splash.jpg',
    });
  });

  it('switches the splash to a video with a live preview, and ignores re-pressing the active choice', () => {
    const onForm = vi.fn();
    const { container } = render(
      <FormHarness onForm={onForm}>
        {(form, setForm) => (
          <PlatformAssetsSection prefix="mobile" sizes={PLATFORM_SECTIONS[1].sizes} form={form} setForm={setForm} />
        )}
      </FormHarness>,
    );

    fireEvent.click(within(splash()).getByRole('button', { name: 'Video' }));
    expect(lastForm(onForm).mobile_splash_type).toBe('VIDEO');
    expect(screen.getByText(PLATFORM_SECTIONS[1].sizes.splashVideo)).toBeInTheDocument();

    typeInto('Splash video', 'https://cdn.duncit.com/mobile/splash.mp4');
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://cdn.duncit.com/mobile/splash.mp4');

    const writes = onForm.mock.calls.length;
    fireEvent.click(within(splash()).getByRole('button', { name: 'Video' }));
    expect(onForm).toHaveBeenCalledTimes(writes);
  });

  it.each([['mweb', 0], ['mobile', 1]] as const)('keeps a separate fold splash for %s, with its own type', (prefix, index) => {
    const onForm = vi.fn();
    const { container } = render(
      <FormHarness onForm={onForm} initial={{ [`${prefix}_splash_url`]: 'https://cdn.duncit.com/phone.jpg' }}>
        {(form, setForm) => (
          <PlatformAssetsSection prefix={prefix} sizes={PLATFORM_SECTIONS[index].sizes} form={form} setForm={setForm} />
        )}
      </FormHarness>,
    );

    expect(screen.getByText(/2160×2400 px JPG\/PNG/)).toBeInTheDocument();
    typeInto('Fold splash image', 'https://cdn.duncit.com/fold.jpg');
    fireEvent.click(within(foldSplash()).getByRole('button', { name: 'Video' }));
    typeInto('Fold splash video', 'https://cdn.duncit.com/fold.mp4');

    expect(lastForm(onForm)).toMatchObject({
      [`${prefix}_splash_url`]: 'https://cdn.duncit.com/phone.jpg',
      [`${prefix}_splash_type`]: 'IMAGE',
      [`${prefix}_splash_fold_url`]: 'https://cdn.duncit.com/fold.mp4',
      [`${prefix}_splash_fold_type`]: 'VIDEO',
    });
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://cdn.duncit.com/fold.mp4');
  });

  it('offers no fold splash for the portals', () => {
    render(
      <FormHarness onForm={vi.fn()}>
        {(form, setForm) => (
          <PlatformAssetsSection prefix="portals" sizes={PLATFORM_SECTIONS[2].sizes} form={form} setForm={setForm} />
        )}
      </FormHarness>,
    );
    expect(splash()).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /fold/ })).toBeNull();
  });

  it('shows the size note only for the platforms that carry one', () => {
    const noted = { ...mweb.sizes, note: 'Upload once — every portal shares it.' };
    const { unmount } = render(
      <FormHarness onForm={vi.fn()}>
        {(form, setForm) => <PlatformAssetsSection prefix="portals" sizes={noted} form={form} setForm={setForm} />}
      </FormHarness>,
    );
    expect(screen.getByText('Upload once — every portal shares it.')).toBeInTheDocument();
    unmount();

    render(
      <FormHarness onForm={vi.fn()}>
        {(form, setForm) => (
          <PlatformAssetsSection prefix="portals" sizes={{ ...mweb.sizes, note: undefined }} form={form} setForm={setForm} />
        )}
      </FormHarness>,
    );
    expect(screen.queryByText('Upload once — every portal shares it.')).toBeNull();
  });
});
