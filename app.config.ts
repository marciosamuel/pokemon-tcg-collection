import type { ExpoConfig } from 'expo/config';
import pkg from './package.json';

// The app version drives both the GitHub release tag and the in-app updater.
const version: string = pkg.version;
const [major, minor, patch] = version.split('.').map((n) => parseInt(n, 10) || 0);

const config: ExpoConfig = {
  name: 'Pokédeck',
  slug: 'pokedeck',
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
    permissions: ['android.permission.CAMERA', 'android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.VIBRATE'],
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
  },
  plugins: [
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

export default config;
