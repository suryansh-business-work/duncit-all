import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import PlatformSelect from '../../../src/pages/app-downloads/PlatformSelect';
import { usePlatformParam } from '../../../src/pages/app-downloads/usePlatformParam';
import { byTestId, chooseOption, mount } from '../../dom';
import { AD } from '../../mocks/app-downloads';

const selected = () => {
  const input = byTestId('app-downloads-platform');
  if (!(input instanceof HTMLInputElement)) throw new Error('the platform select has no input');
  return input.value;
};

describe('PlatformSelect', () => {
  it('offers both platforms, Android and iOS, and hands back the pick — null for both', async () => {
    const onChange = vi.fn();
    await mount(<PlatformSelect value="IOS" onChange={onChange} />);
    expect(selected()).toBe('IOS');

    await chooseOption('app-downloads-platform', AD['analytics.appDownloads.platform.android']);
    expect(onChange).toHaveBeenLastCalledWith('ANDROID');
    await chooseOption('app-downloads-platform', AD['analytics.appDownloads.platform.both']);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('shows Both platforms when none is picked', async () => {
    await mount(<PlatformSelect value={null} onChange={() => undefined} />);
    expect(selected()).toBe('BOTH');
  });
});

describe('usePlatformParam with PlatformSelect', () => {
  function Wired() {
    const { platform, choose } = usePlatformParam();
    const { search } = useLocation();
    return (
      <>
        <PlatformSelect value={platform} onChange={choose} />
        <span data-testid="search">{search}</span>
        <span data-testid="platform">{platform ?? 'BOTH'}</span>
      </>
    );
  }
  const renderAt = (url: string) =>
    mount(
      <MemoryRouter initialEntries={[url]}>
        <Wired />
      </MemoryRouter>,
    );

  it('reads the platform from the URL, writes a pick to ?platform= and removes it for both, keeping other parameters', async () => {
    await renderAt('/app-downloads?platform=IOS&days=30');
    expect(byTestId('platform').textContent).toBe('IOS');

    await chooseOption('app-downloads-platform', AD['analytics.appDownloads.platform.android']);
    expect(byTestId('search').textContent).toBe('?platform=ANDROID&days=30');
    expect(byTestId('platform').textContent).toBe('ANDROID');

    await chooseOption('app-downloads-platform', AD['analytics.appDownloads.platform.both']);
    expect(byTestId('search').textContent).toBe('?days=30');
    expect(byTestId('platform').textContent).toBe('BOTH');
  });

  it('treats a platform it does not know in the URL as both', async () => {
    await renderAt('/app-downloads?platform=WINDOWS');
    expect(byTestId('platform').textContent).toBe('BOTH');
    expect(selected()).toBe('BOTH');
  });
});
