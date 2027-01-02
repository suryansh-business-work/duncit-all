import { existsSync } from 'node:fs';
import { join } from 'node:path';

import appJson from '../app.json';
import appConfig from '../app.config';
import { STUDIO_APPS, STUDIO_APP_IDS, studioAppOf } from '../variants';

type Plugin = string | [string, Record<string, unknown>];
const base = appJson.expo;
const build = (studio?: string) => {
  const before = process.env.STUDIO_APP;
  if (studio === undefined) delete process.env.STUDIO_APP;
  else process.env.STUDIO_APP = studio;
  try {
    return appConfig({ config: structuredClone(base) });
  } finally {
    process.env.STUDIO_APP = before;
    if (before === undefined) delete process.env.STUDIO_APP;
  }
};
const optionsOf = (plugins: Plugin[], name: string) =>
  plugins.find(
    (p): p is [string, Record<string, unknown>] => Array.isArray(p) && p[0] === name,
  )?.[1];

describe('studioAppOf', () => {
  it('is Venue Studio when STUDIO_APP is unset or blank', () => {
    expect(studioAppOf(undefined)).toMatchObject({ id: 'venue', scheme: 'duncitvenue' });
    expect(studioAppOf(null).id).toBe('venue');
    expect(studioAppOf('  ').id).toBe('venue');
  });

  it('reads an app regardless of case and spaces', () => {
    expect(studioAppOf(' GIG ')).toMatchObject({ id: 'gig', app: 'GIG', scheme: 'duncitgig' });
  });

  it('refuses an unknown app instead of quietly building Venue Studio', () => {
    expect(() => studioAppOf('crm')).toThrow(
      'STUDIO_APP must be one of venue, host, club, brand, gig (got "crm")',
    );
  });

  it('gives every app its own store identifiers', () => {
    const ids = STUDIO_APP_IDS.map((id) => STUDIO_APPS[id].storeId);
    const slugs = STUDIO_APP_IDS.map((id) => STUDIO_APPS[id].slug);
    expect(new Set(ids).size).toBe(STUDIO_APP_IDS.length);
    expect(new Set(slugs).size).toBe(STUDIO_APP_IDS.length);
  });
});

describe('app.config.js', () => {
  it('compiles in the Firebase file a CI build fetched, whichever studio it is', () => {
    process.env.GOOGLE_SERVICES_JSON = '/tmp/google-services.json';
    try {
      expect(build('host').android).toMatchObject({
        package: 'com.duncit.hoststudio',
        googleServicesFile: '/tmp/google-services.json',
      });
    } finally {
      delete process.env.GOOGLE_SERVICES_JSON;
    }
    expect(build('host').android).not.toHaveProperty('googleServicesFile');
  });

  it('builds Venue Studio exactly as app.json shipped it', () => {
    const config = build();
    const { extra, ...rest } = config;
    const { extra: baseExtra, ...baseRest } = base as typeof base & { extra?: object };
    expect(rest).toEqual(baseRest);
    expect(extra).toEqual({ ...baseExtra, studioApp: 'venue', storeApp: 'VENUE' });
  });

  it.each(STUDIO_APP_IDS.filter((id) => id !== 'venue').map((id) => [id]))(
    'builds %s under its own name, identifiers, scheme and icons',
    (id) => {
      const studio = STUDIO_APPS[id];
      const config = build(id);
      expect(config).toMatchObject({
        name: studio.name,
        slug: studio.slug,
        scheme: `duncit${id}`,
        icon: `./assets/${id}/icon.png`,
        ios: { bundleIdentifier: studio.storeId },
        android: {
          package: studio.storeId,
          adaptiveIcon: {
            foregroundImage: `./assets/${id}/adaptive-icon-foreground.png`,
            monochromeImage: `./assets/${id}/adaptive-icon-monochrome.png`,
            backgroundColor: base.android.adaptiveIcon.backgroundColor,
          },
        },
        extra: { studioApp: id, storeApp: studio.app },
      });
      expect(config.version).toBe(base.version);
    },
  );

  it.each(STUDIO_APP_IDS.map((id) => [id]))('ships every icon the %s build points at', (id) => {
    const config = build(id);
    const plugins = config.plugins as Plugin[];
    const files = [
      config.icon,
      config.android.adaptiveIcon.foregroundImage,
      config.android.adaptiveIcon.monochromeImage,
      optionsOf(plugins, 'expo-splash-screen')?.image,
      optionsOf(plugins, 'expo-notifications')?.icon,
    ];
    for (const file of files) {
      expect(existsSync(join(__dirname, '..', String(file)))).toBe(true);
    }
  });

  it('words each permission in the app’s own name and purpose', () => {
    const config = build('host');
    const plugins = config.plugins as Plugin[];
    expect(config.ios.infoPlist.NSLocationWhenInUseUsageDescription).toBe(
      'Allow Host Studio to use your location to find venues near you for your pods.',
    );
    expect(optionsOf(plugins, 'expo-camera')?.cameraPermission).toBe(
      "Allow Host Studio to use the camera to take pod photos and scan guests' tickets.",
    );
    expect(optionsOf(plugins, 'expo-contacts')?.contactsPermission).toBe(
      'Allow Host Studio to read your contacts so you can invite people you know to your pods.',
    );
  });

  it('asks for the local network in Venue Studio only (its camera search and stream check)', () => {
    const venue = build('venue');
    expect(venue.ios.infoPlist.NSLocalNetworkUsageDescription).toBe(
      "Allow Venue Studio to use your local network to find the cameras on your venue's Wi-Fi and check their video.",
    );
    expect(venue.android.permissions).toContain('android.permission.CHANGE_WIFI_MULTICAST_STATE');
    for (const id of STUDIO_APP_IDS.filter((app) => app !== 'venue')) {
      const config = build(id);
      expect(config.ios.infoPlist).not.toHaveProperty('NSLocalNetworkUsageDescription');
      expect(config.android.permissions).not.toContain(
        'android.permission.CHANGE_WIFI_MULTICAST_STATE',
      );
      expect(config.android.permissions).toEqual(
        base.android.permissions.filter((p) => !p.endsWith('CHANGE_WIFI_MULTICAST_STATE')),
      );
    }
  });

  it('keeps the other options of each plugin and leaves plain plugins alone', () => {
    const config = build('club');
    const plugins = config.plugins as Plugin[];
    const names = (list: Plugin[]) => list.map((p) => (Array.isArray(p) ? p[0] : p));
    expect(names(plugins)).toEqual(names(base.plugins as Plugin[]));
    for (const plugin of base.plugins as Plugin[]) {
      if (typeof plugin === 'string') expect(plugins).toContain(plugin);
      else
        expect(optionsOf(plugins, plugin[0])).toMatchObject(
          Object.fromEntries(
            Object.entries(plugin[1]).filter(([key]) => !/Permission$|^image$|^icon$/.test(key)),
          ),
        );
    }
  });
});
