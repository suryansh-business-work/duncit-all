import { useCallback, useState } from 'react';
import type { NamedRecord } from '../queries';
import type { Site, SiteDef } from '../types';
import type { PortalMessage, PreviewMode, PreviewTheme } from './bridge';
import { FIRST_CUSTOM, type PreviewSize, type Screen } from './sizes';
import type { FrameCommand } from './useSiteFrame';

/** One page, or the website as it is beside the website with the changes. */
export type PreviewView = PreviewMode | 'COMPARE';

export interface PreviewPage {
  path: string;
  label: string;
}

const HOME: PreviewPage = { path: '/', label: '/' };

/** The pages a preview opens: the ones with an address of their own, and the record's own page. */
export function pagesOf(site: SiteDef | undefined, own: PreviewPage | null): PreviewPage[] {
  const pages = (site?.pages ?? []).filter((page) => !page.dynamic).map(({ path, label }) => ({ path, label }));
  return own ? [...pages, own] : pages;
}

/** The choices of the panel: which website and page, on what screen, and what is shown with it. */
export function usePreviewControls(sites: readonly SiteDef[], own: PreviewPage | null) {
  const [site, setSite] = useState<Site | ''>('');
  const [path, setPath] = useState('/');
  const [size, setSize] = useState<PreviewSize>('DESKTOP');
  const [custom, setCustom] = useState<Screen>(FIRST_CUSTOM);
  const [theme, setTheme] = useState<PreviewTheme>('light');
  const [view, setView] = useState<PreviewView>('ENABLED');
  const [withActive, setWithActive] = useState(true);
  const [campaigns, setCampaigns] = useState<NamedRecord[]>([]);
  const [occasions, setOccasions] = useState<NamedRecord[]>([]);
  const [full, setFull] = useState(false);
  const [command, setCommand] = useState<FrameCommand | null>(null);

  // A website that was taken off is not stayed on, and neither is a page the website does not have.
  const current = sites.find((one) => one.site === site) ?? sites[0];
  const pages = pagesOf(current, own);
  const page = pages.find((one) => one.path === path) ?? pages[0] ?? HOME;

  const send = useCallback((message: PortalMessage) => setCommand((last) => ({ id: (last?.id ?? 0) + 1, message })), []);

  return {
    site: current,
    setSite,
    pages,
    page,
    setPath,
    size,
    setSize,
    custom,
    setCustom,
    theme,
    setTheme,
    view,
    setView,
    withActive,
    setWithActive,
    campaigns,
    setCampaigns,
    occasions,
    setOccasions,
    full,
    setFull,
    command,
    send,
  };
}

export type PreviewControls = ReturnType<typeof usePreviewControls>;
