import type { ExpoConfig } from 'expo/config';
import { withAndroidManifest, withGradleProperties } from 'expo/config-plugins';
import pkg from './package.json';

// The app version drives both the GitHub release tag and the in-app updater.
const version: string = pkg.version;
const [major, minor, patch] = version.split('.').map((n) => parseInt(n, 10) || 0);

const config: ExpoConfig = {
  name: 'Pokédeck',
  slug: 'pokedeck',
  scheme: 'pokedeck',
  version,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#0A0F1F',
  android: {
    package: 'com.marciosamuel.pokedeck',
    versionCode: major * 10000 + minor * 100 + patch,
    adaptiveIcon: {
      backgroundColor: '#0A0F1F',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_DATA_SYNC', 'android.permission.POST_NOTIFICATIONS', 'android.permission.WAKE_LOCK', 'android.permission.CAMERA', 'android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.VIBRATE'],
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  // The web build only serves the screen check: one page, no server.
  web: { output: 'single' },
  plugins: [
    // The name of the drawable it makes, notification_icon, is also the icon of the service in src/native/behind.ts.
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#FFCB05' }],
    'expo-router',
    'expo-image',
    'expo-font',
    'expo-sharing',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 180, backgroundColor: '#0A0F1F' }],
    [
      'expo-image-picker',
      {
        cameraPermission: 'O Pokédeck usa a câmera para escanear suas cartas.',
        photosPermission: 'O Pokédeck lê a foto que você escolher para identificar a carta.',
        microphonePermission: false,
      },
    ],
    ['react-native-share', { android: ['com.whatsapp', 'com.whatsapp.w4b'] }],
    [
      'expo-build-properties',
      {
        android: {
          buildArchs: ['arm64-v8a', 'armeabi-v7a'],
          // Release builds are shrunk by R8, which drops the constructors ML Kit finds by reflection:
          // the text recognizer then fails with "getClass() on a null object reference". These keep it whole.
          extraProguardRules: [
            '-keep class * implements com.google.firebase.components.ComponentRegistrar { *; }',
            '-keep class com.google.firebase.components.** { *; }',
            '-keep class com.google.mlkit.** { *; }',
            '-keep class com.google.android.gms.internal.mlkit_** { *; }',
            '-keep class com.google.android.libraries.vision.** { *; }',
            '-keep class com.google.android.odml.** { *; }',
            '-keep class com.rnmlkit.** { *; }',
          ].join('\n'),
        },
      },
    ],
  ],
};

// AsyncStorage on Android is a database that refuses to grow past 6 MB unless told otherwise. It
// holds the cache of the card searches, which passed that in a few days of use.
const sized = withGradleProperties(config, (cfg) => {
  const key = 'AsyncStorage_db_size_in_MB';
  cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === key));
  cfg.modResults.push({ type: 'property', key, value: '64' });
  return cfg;
});

// The service that keeps the quotes going with the app minimized. Android 14 and later only run it
// with its kind declared, which the library leaves to the app.
export default withAndroidManifest(sized, (cfg) => {
  const app = cfg.modResults.manifest.application?.[0];
  if (!app) return cfg;
  const name = 'com.asterinet.react.bgactions.RNBackgroundActionsTask';
  app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== name);
  app.service.push({ $: { 'android:name': name, 'android:exported': 'false', 'android:foregroundServiceType': 'dataSync' } });
  return cfg;
});
