import type { ReactElement } from 'react';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';

import { OPTIONS_ROUTES, OWN_ROUTES, memberScreens } from '../memberScreens';

// A stand-in for Stack.Screen: memberScreens only reads `props.name`.
function MockScreen(_props: { name: string }) {
  return null;
}

jest.mock('@/navigation/RootNavigator/coreScreens', () => ({
  renderCoreScreens: () => (
    <>
      <MockScreen name="Home" />
      <MockScreen name="Menu" />
      <MockScreen name="PodDetails" />
      {null}
      {false}
    </>
  ),
}));
jest.mock('@/navigation/RootNavigator/discoveryScreens', () => ({
  renderDiscoveryScreens: () => (
    <>
      <MockScreen name="Faqs" />
      <span>not a screen</span>
    </>
  ),
}));
jest.mock('@/navigation/RootNavigator/studioScreens', () => ({
  renderStudioScreens: () => (
    <>
      <MockScreen name="VenueOptions" />
      <MockScreen name="HostOptions" />
      <MockScreen name="VenueManage" />
    </>
  ),
}));
jest.mock('@/navigation/RootNavigator/brandScreens', () => ({
  renderBrandScreens: () => (
    <>
      <MockScreen name="BrandOptions" />
      <MockScreen name="ProductsManage" />
    </>
  ),
}));

const names = (screens: ReactElement<{ name: string }>[]) => screens.map((s) => s.props.name);

it('lists the options route of every studio', () => {
  expect(OPTIONS_ROUTES).toEqual(Object.values(STUDIO_OPTIONS_ENTRY).map((e) => e.route));
  expect(OPTIONS_ROUTES).toEqual(
    expect.arrayContaining(['VenueOptions', 'HostOptions', 'ClubOptions', 'BrandOptions']),
  );
});

it('keeps Home, Menu and the options routes for the studio app itself', () => {
  expect([...OWN_ROUTES]).toEqual(['Home', 'Menu', ...OPTIONS_ROUTES]);
});

it('takes every member screen in order, less the routes the app answers itself', () => {
  expect(names(memberScreens())).toEqual(['PodDetails', 'Faqs', 'VenueManage', 'ProductsManage']);
});

it('drops children that are not screens', () => {
  const screens = memberScreens();
  expect(screens.every((s) => s.type === MockScreen)).toBe(true);
});

it('keys each screen by its route name so React keeps them stable', () => {
  expect(memberScreens().map((s) => s.key)).toEqual(
    expect.arrayContaining(['PodDetails', 'Faqs', 'VenueManage', 'ProductsManage']),
  );
});
