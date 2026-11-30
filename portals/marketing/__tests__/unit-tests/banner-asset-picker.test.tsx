import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { renderWithProviders } from '../testkit';
import { makeAsset, pickerMock, pickerVariables } from '../mocks/banners.mock';
import { MEDIA_ASSETS_TABLE, type MediaAssetKind } from '../../src/pages/media-library-page/queries';
import AssetPickerField from '../../src/pages/banners-page/assets/AssetPickerField';

/** The field as a form holds it: the chosen ids in state, so every pick and removal is seen on screen. */
function Slot({ kind, max, label }: Readonly<{ kind: MediaAssetKind; max: number; label: string }>) {
  const [ids, setIds] = useState<string[]>([]);
  return <AssetPickerField label={label} hint="hint text" kind={kind} value={ids} onChange={setIds} max={max} disabled={false} testId="slot" />;
}

const background = makeAsset({ id: 'bg1', name: 'Dawn sky', kind: 'BACKGROUND' });
const logos = [1, 2, 3, 4].map((n) => makeAsset({ id: `l${n}`, name: `Logo ${n}`, kind: 'LOGO' }));
const closed = (name: string) => waitFor(() => expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument());

afterEach(() => {
  vi.clearAllMocks();
});

describe('Choosing Media Library images for a banner', () => {
  it('chooses one image for a single slot, shows it, offers Change, and takes it away again', async () => {
    renderWithProviders(<Slot kind="BACKGROUND" max={1} label="Background" />, { mocks: [pickerMock('BACKGROUND', [background])] });
    expect(screen.getByText('None chosen.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('slot-choose'));
    const dialog = await screen.findByRole('dialog', { name: 'Background' });
    fireEvent.click(await within(dialog).findByTestId('asset-tile-bg1'));
    await closed('Background');
    // The thumbnail is read from what the grid already held: no second request is mocked, so a network read would fail.
    expect(await screen.findByTestId('asset-bg1')).toHaveTextContent('Dawn sky');
    expect(screen.getByTestId('slot-choose')).toHaveTextContent('Change');
    fireEvent.click(screen.getByTestId('slot-remove-bg1'));
    expect(screen.queryByTestId('asset-bg1')).not.toBeInTheDocument();
    expect(screen.getByText('None chosen.')).toBeInTheDocument();
  });

  it('toggles logos up to the cap, says the cap is reached, and pages for more', async () => {
    const fifth = makeAsset({ id: 'l5', name: 'Logo 5' });
    const more: MockedResponse = {
      request: { query: MEDIA_ASSETS_TABLE, variables: pickerVariables('LOGO', 48) },
      result: { data: { mediaAssetsTable: { __typename: 'MediaAssetTablePage', rows: [...logos, fifth].map((asset) => ({ __typename: 'MediaAsset', ...asset })), total: 5, page: 1, page_size: 48 } } },
    };
    renderWithProviders(<Slot kind="LOGO" max={3} label="Logos" />, { mocks: [pickerMock('LOGO', logos, 5), more] });
    fireEvent.click(screen.getByTestId('slot-choose'));
    const dialog = await screen.findByRole('dialog', { name: 'Logos' });
    for (const id of ['l1', 'l2', 'l3', 'l4']) fireEvent.click(await within(dialog).findByTestId(`asset-tile-${id}`));
    expect(within(dialog).getByTestId('asset-tile-l1')).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByTestId('asset-tile-l4')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('That is 3 logos, the most a banner takes. Remove one to choose another.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('asset-tile-l2'));
    expect(within(dialog).getByTestId('asset-tile-l2')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(within(dialog).getByTestId('asset-picker-more'));
    expect(await within(dialog).findByTestId('asset-tile-l5')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('asset-picker-more')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('asset-picker-done'));
    await closed('Logos');
    expect(await screen.findByTestId('asset-l1')).toBeInTheDocument();
    expect(screen.getByTestId('asset-l3')).toBeInTheDocument();
    expect(screen.queryByTestId('asset-l2')).not.toBeInTheDocument();
    expect(screen.getByText('hint text')).toBeInTheDocument();
  });

  it('narrows the grid to the images whose name matches the search', async () => {
    const dusk = makeAsset({ id: 'bg2', name: 'Dusk sky', kind: 'BACKGROUND' });
    renderWithProviders(<Slot kind="BACKGROUND" max={1} label="Background" />, { mocks: [pickerMock('BACKGROUND', [background, dusk]), pickerMock('BACKGROUND', [dusk], 1, 24, 'dusk')] });
    fireEvent.click(screen.getByTestId('slot-choose'));
    const dialog = await screen.findByRole('dialog', { name: 'Background' });
    expect(await within(dialog).findByTestId('asset-tile-bg1')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByTestId('asset-picker-search'), { target: { value: ' dusk ' } });
    await waitFor(() => expect(within(dialog).queryByTestId('asset-tile-bg1')).not.toBeInTheDocument());
    expect(within(dialog).getByTestId('asset-tile-bg2')).toBeInTheDocument();
  });

  it('says when the library has none of the kind, linking to its tab', async () => {
    renderWithProviders(<Slot kind="STICKER" max={1} label="Sticker" />, { mocks: [pickerMock('STICKER', [])] });
    fireEvent.click(screen.getByTestId('slot-choose'));
    const dialog = await screen.findByRole('dialog', { name: 'Sticker' });
    expect(await within(dialog).findByTestId('asset-picker-empty')).toHaveTextContent('No Sticker images in the Media Library yet.');
    expect(within(dialog).getByRole('link', { name: 'Open the Media Library' })).toHaveAttribute('href', '/studio/media?selectedtab=stickers');
    fireEvent.click(within(dialog).getByTestId('asset-picker-done'));
    await closed('Sticker');
  });

  it('says why the library could not be read', async () => {
    const failing: MockedResponse = { request: { query: MEDIA_ASSETS_TABLE, variables: pickerVariables('PHOTO') }, result: { errors: [new GraphQLError('ImageKit is not configured.')] } };
    renderWithProviders(<Slot kind="PHOTO" max={1} label="Photo" />, { mocks: [failing] });
    fireEvent.click(screen.getByTestId('slot-choose'));
    const dialog = await screen.findByRole('dialog', { name: 'Photo' });
    expect(await within(dialog).findByText('ImageKit is not configured.')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('asset-picker-empty')).not.toBeInTheDocument();
  });
});
