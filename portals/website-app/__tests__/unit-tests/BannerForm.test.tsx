import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import BannerDialog from '../../src/pages/website/banners/BannerDialog';
import { CREATE_WEBSITE_BANNER, UPDATE_WEBSITE_BANNER, type BannerKind, type BannerRow } from '../../src/pages/website/banners/queries';
import { renderWithProviders } from '../testkit';
import { en, label } from '../en';
import { mutationOf, resetApollo, setMutationBusy } from '../hooks-mock';
import { bannerSites, makeBanner, makePageBanner } from '../mocks/banners.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: vi.fn() }));
const h = vi.hoisted(() => ({ next: '' }));
// The media library is @duncit/media-picker's own; here it hands back `h.next` or a picture.
vi.mock('@duncit/media-picker', () => ({
  MediaPickerDialog: (props: { open: boolean; onPicked: (url: string) => void; onClose: () => void }) =>
    props.open ? (
      <div data-testid="media-picker">
        <button type="button" onClick={() => props.onPicked(h.next || 'https://ik.imagekit.io/duncit/offer.jpg')}>
          pick file
        </button>
        <button type="button" onClick={props.onClose}>
          close picker
        </button>
      </div>
    ) : null,
}));

const F = 'websiteApp.banners.form';
const E = `${F}.errors`;
const onClose = vi.fn();
const onSaved = vi.fn();

const open = (kind: BannerKind, editing: BannerRow | 'new' = 'new') =>
  renderWithProviders(<BannerDialog kind={kind} editing={editing} allSites={bannerSites()} onClose={onClose} onSaved={onSaved} />);
const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(label(name)), { target: { value } });
const pick = async (name: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: en(name) }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
const save = () => fireEvent.click(screen.getByTestId('banner-save'));

beforeEach(() => {
  resetApollo();
  h.next = '';
  onClose.mockClear();
  onSaved.mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('a new top strip', () => {
  it('is made switched off with what was typed, its websites and its marquee', async () => {
    open('STRIP');
    expect(screen.getByRole('dialog', { name: en(`${F}.newStripTitle`) })).toBeInTheDocument();
    type(`${F}.name`, 'Launch offer');
    type(`${F}.text`, 'First 3 months free, 0% commission');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Duncit Partners' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'duncit.com' }));
    fireEvent.change(screen.getByLabelText(en(`${F}.priority`)), { target: { value: '7' } });
    await pick(`${F}.animation`, en('websiteApp.banners.animation.MARQUEE'));
    expect(screen.getByText(en(`${F}.motionNote`))).toBeInTheDocument();
    await pick(`${F}.marqueeSpeed`, en('websiteApp.banners.speed.FAST'));
    await pick(`${F}.marqueeDirection`, en('websiteApp.banners.direction.RIGHT'));
    await pick(`${F}.icon`, en('websiteApp.banners.icon.NONE'));
    await pick(`${F}.theme`, en('websiteApp.banners.theme.MIDNIGHT'));
    type(`${F}.termsUrl`, '/terms');
    type(`${F}.termsLabel`, 'T&C apply');
    save();
    await waitFor(() => expect(mutationOf(CREATE_WEBSITE_BANNER)).toHaveBeenCalled());
    expect(mutationOf(CREATE_WEBSITE_BANNER).mock.calls[0][0]?.variables?.input).toMatchObject({
      kind: 'STRIP',
      name: 'Launch offer',
      sites: ['PARTNERS'],
      priority: 7,
      enabled: false,
      animation: 'MARQUEE',
      marquee_speed: 'FAST',
      marquee_direction: 'RIGHT',
      icon: 'NONE',
      theme: 'MIDNIGHT',
      terms_url: '/terms',
      terms_label: 'T&C apply',
    });
    expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.banners.saved'));
    expect(onClose).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it('says what is missing or wrong, and sends nothing', async () => {
    open('STRIP');
    fireEvent.click(screen.getByRole('checkbox', { name: 'duncit.com' }));
    fireEvent.change(screen.getByLabelText(en(`${F}.priority`)), { target: { value: '' } });
    type(`${F}.linkUrl`, 'join us');
    type(`${F}.termsLabel`, 'T&C apply');
    save();
    expect(await screen.findByText(en(`${E}.nameRequired`))).toBeInTheDocument();
    expect(screen.getByText(en(`${E}.sitesRequired`))).toBeInTheDocument();
    expect(screen.getByText(en(`${E}.priority`, { max: 9999 }))).toBeInTheDocument();
    expect(screen.getByText(en(`${E}.link`))).toBeInTheDocument();
    // What depends on other fields is checked once each field is right on its own, as on the server.
    type(`${F}.name`, 'Launch offer');
    fireEvent.click(screen.getByRole('checkbox', { name: 'duncit.com' }));
    fireEvent.change(screen.getByLabelText(en(`${F}.priority`)), { target: { value: '1' } });
    type(`${F}.linkUrl`, '/join');
    save();
    expect(await screen.findByText(en(`${E}.textRequired`))).toBeInTheDocument();
    expect(screen.getByText(en(`${E}.termsUrlRequired`))).toBeInTheDocument();
    expect(mutationOf(CREATE_WEBSITE_BANNER)).not.toHaveBeenCalled();
  });
});

describe('editing a banner', () => {
  it('saves the whole banner under its id', async () => {
    open('STRIP', makeBanner({ animation: 'PULSE' }));
    expect(screen.getByRole('dialog', { name: en(`${F}.editStripTitle`) })).toBeInTheDocument();
    expect(screen.getByText(en(`${F}.motionNote`))).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: en(`${F}.marqueeSpeed`) })).not.toBeInTheDocument();
    type(`${F}.text`, 'Now 6 months free');
    save();
    await waitFor(() => expect(mutationOf(UPDATE_WEBSITE_BANNER)).toHaveBeenCalled());
    const { variables } = mutationOf(UPDATE_WEBSITE_BANNER).mock.calls[0][0] ?? {};
    expect(variables).toMatchObject({ id: 'b1', input: { text: 'Now 6 months free', name: 'Launch offer' } });
    expect(variables?.input).not.toHaveProperty('__typename');
    expect(mutationOf(CREATE_WEBSITE_BANNER)).not.toHaveBeenCalled();
  });

  it('shows why the server refused, keeps the dialog open, and closes on cancel', async () => {
    mutationOf(UPDATE_WEBSITE_BANNER).mockRejectedValueOnce(new Error('Links to example.com are not allowed here.'));
    open('PAGE', makePageBanner());
    expect(screen.getByRole('dialog', { name: en(`${F}.editPageTitle`) })).toBeInTheDocument();
    save();
    expect(await screen.findByText('Links to example.com are not allowed here.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en('shell.common.cancel') }));
    expect(onClose).toHaveBeenCalled();
  });

  it('cannot be saved twice while a save is on its way', () => {
    setMutationBusy(UPDATE_WEBSITE_BANNER, true);
    open('STRIP', makeBanner());
    expect(screen.getByTestId('banner-save')).toBeDisabled();
  });
});

describe('a new page banner', () => {
  it('takes its pages from the websites picked or typed, its position and its words', async () => {
    open('PAGE');
    expect(screen.getByRole('dialog', { name: en(`${F}.newPageTitle`) })).toBeInTheDocument();
    type(`${F}.name`, 'Blog banner');
    type(`${F}.heading`, 'Host with Duncit');
    type(`${F}.body`, 'Earn from your events.');
    const pages = screen.getByRole('combobox', { name: en(`${F}.pages`) });
    fireEvent.mouseDown(pages);
    fireEvent.click(await screen.findByRole('option', { name: 'Blog posts (/blog/*)' }));
    fireEvent.change(pages, { target: { value: '/careers' } });
    fireEvent.keyDown(pages, { key: 'Enter' });
    expect(screen.getByText('Blog posts (/blog/*)')).toBeInTheDocument();
    expect(screen.getByText('/careers')).toBeInTheDocument();
    await pick(`${F}.position`, en('websiteApp.banners.position.BOTTOM'));
    type(`${F}.linkUrl`, '/host');
    save();
    expect(await screen.findByText(en(`${E}.linkLabelRequired`))).toBeInTheDocument();
    type(`${F}.linkLabel`, 'Start');
    save();
    await waitFor(() => expect(mutationOf(CREATE_WEBSITE_BANNER)).toHaveBeenCalled());
    expect(mutationOf(CREATE_WEBSITE_BANNER).mock.calls[0][0]?.variables?.input).toMatchObject({ kind: 'PAGE', pages: ['/blog/*', '/careers'], position: 'BOTTOM', style: 'PLAIN', heading: 'Host with Duncit', link_label: 'Start' });
  });

  it('refuses a page that is not a path', async () => {
    open('PAGE');
    const pages = screen.getByRole('combobox', { name: en(`${F}.pages`) });
    fireEvent.change(pages, { target: { value: 'blog' } });
    fireEvent.keyDown(pages, { key: 'Enter' });
    save();
    expect(await screen.findByText(en(`${E}.page`))).toBeInTheDocument();
  });

  it('a picture banner takes a picture from the media library, and its words for it', async () => {
    open('PAGE');
    type(`${F}.name`, 'Diwali');
    await pick(`${F}.style`, en('websiteApp.banners.style.IMAGE'));
    expect(screen.queryByLabelText(label(`${F}.heading`))).not.toBeInTheDocument();
    expect(screen.queryByLabelText(label(`${F}.linkLabel`))).not.toBeInTheDocument();
    save();
    expect(await screen.findByText(en(`${E}.imageRequired`))).toBeInTheDocument();
    expect(screen.getByText(en(`${E}.altRequired`))).toBeInTheDocument();
    const [desktop, phone] = screen.getAllByRole('button', { name: new RegExp(`^${en(`${F}.chooseImage`)}`) });
    fireEvent.click(desktop);
    fireEvent.click(within(screen.getByTestId('media-picker')).getByText('close picker'));
    expect(screen.queryByTestId('media-picker')).not.toBeInTheDocument();
    fireEvent.click(desktop);
    fireEvent.click(screen.getByText('pick file'));
    h.next = 'http://ik.imagekit.io/duncit/phone.jpg';
    fireEvent.click(phone);
    fireEvent.click(screen.getByText('pick file'));
    type(`${F}.imageAlt`, 'Diwali offer');
    save();
    expect(await screen.findByText(en(`${E}.image`))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `${en(`${F}.removeImage`)}: ${en(`${F}.imageMobile`)}` }));
    expect(screen.getByRole('button', { name: `${en(`${F}.replaceImage`)}: ${en(`${F}.imageDesktop`)}` })).toBeInTheDocument();
    save();
    await waitFor(() => expect(mutationOf(CREATE_WEBSITE_BANNER)).toHaveBeenCalled());
    expect(mutationOf(CREATE_WEBSITE_BANNER).mock.calls[0][0]?.variables?.input).toMatchObject({
      style: 'IMAGE',
      image_desktop: 'https://ik.imagekit.io/duncit/offer.jpg',
      image_mobile: '',
      image_alt: 'Diwali offer',
    });
  });
});
