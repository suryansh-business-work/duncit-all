/* eslint-env node */
const { studioAppOf } = require('./variants');

/** The words iOS and Android show when the app asks for a permission, in this app's name. */
function purposeTexts(studio) {
  const { name, purposes } = studio;
  return {
    location: `Allow ${name} to use your location to ${purposes.location}.`,
    photos: `Allow ${name} to use your photos for ${purposes.photos}.`,
    camera: `Allow ${name} to use the camera to ${purposes.camera}.`,
    contacts: `Allow ${name} to read your contacts so you can ${purposes.contacts}.`,
    microphone: `Allow ${name} to use the microphone so you can speak your message to Ask Duncit.`,
    speech: `Allow ${name} to turn what you say into text while you speak to Ask Duncit.`,
  };
}

/** Each config plugin's own options, re-worded for this app. Plugins without options pass through. */
function pluginOptions(studio, texts) {
  const asset = (file) => `${studio.assets}/${file}`;
  return {
    'expo-splash-screen': { image: asset('splash-icon.png') },
    'expo-image-picker': { photosPermission: texts.photos },
    'expo-camera': { cameraPermission: texts.camera },
    'expo-location': { locationAlwaysAndWhenInUsePermission: texts.location },
    'expo-contacts': { contactsPermission: texts.contacts },
    'expo-notifications': { icon: asset('notification-icon.png') },
    'expo-speech-recognition': {
      microphonePermission: texts.microphone,
      speechRecognitionPermission: texts.speech,
    },
  };
}

function withPlugins(plugins, overrides) {
  return plugins.map((plugin) => {
    if (!Array.isArray(plugin)) return plugin;
    const [name, options] = plugin;
    return overrides[name] ? [name, { ...options, ...overrides[name] }] : plugin;
  });
}

/**
 * One Expo project, five store apps: STUDIO_APP (venue, host, club, brand,
 * gig; unset is venue) picks whose name, store identifiers, URL scheme, icons
 * and permission words go over app.json. app.json stays the base — its version
 * is what the commit hook bumps, and it is Venue Studio as it always shipped.
 * The app reads which studio it is from `extra.studioApp`.
 */
module.exports = ({ config }) => {
  const studio = studioAppOf(process.env.STUDIO_APP);
  const texts = purposeTexts(studio);
  const asset = (file) => `${studio.assets}/${file}`;
  return {
    ...config,
    name: studio.name,
    slug: studio.slug,
    scheme: studio.scheme,
    icon: asset('icon.png'),
    ios: {
      ...config.ios,
      bundleIdentifier: studio.storeId,
      infoPlist: { ...config.ios.infoPlist, NSLocationWhenInUseUsageDescription: texts.location },
    },
    android: {
      ...config.android,
      package: studio.storeId,
      adaptiveIcon: {
        ...config.android.adaptiveIcon,
        foregroundImage: asset('adaptive-icon-foreground.png'),
        monochromeImage: asset('adaptive-icon-monochrome.png'),
      },
    },
    plugins: withPlugins(config.plugins, pluginOptions(studio, texts)),
    extra: { ...config.extra, studioApp: studio.id, storeApp: studio.app },
  };
};
