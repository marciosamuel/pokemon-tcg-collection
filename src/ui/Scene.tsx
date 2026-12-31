import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ColorGradient } from './Gradient';
import { sceneOf, type SceneKey } from './scenes';

const SOURCES: Record<SceneKey, number> = {
  Grass: require('../../assets/scenes/grass.webp'),
  Fire: require('../../assets/scenes/fire.webp'),
  Water: require('../../assets/scenes/water.webp'),
  Lightning: require('../../assets/scenes/lightning.webp'),
  Psychic: require('../../assets/scenes/psychic.webp'),
  Fighting: require('../../assets/scenes/fighting.webp'),
  Darkness: require('../../assets/scenes/dark.webp'),
  Metal: require('../../assets/scenes/metal.webp'),
  Dragon: require('../../assets/scenes/dragon.webp'),
  Fairy: require('../../assets/scenes/fairy.webp'),
  Colorless: require('../../assets/scenes/colorless.webp'),
};
const SCRIM: number = require('../../assets/scenes/scrim.png');

/**
 * The place of an energy type, filling its parent. It is a ready picture and not a drawing, so it
 * costs one small bitmap however tall the parent is. `scrim` darkens the lower part, where the
 * text goes: text over a scene is always white.
 */
export const Scene = React.memo(function Scene({ scene, scrim, dim }: { scene: SceneKey; scrim?: boolean; /** A veil over all of it, where text starts near the top. */ dim?: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={SOURCES[scene]} style={StyleSheet.absoluteFill} contentFit="cover" />
      {dim ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,16,36,0.34)' }]} /> : null}
      {scrim ? <Image source={SCRIM} style={StyleSheet.absoluteFill} contentFit="fill" /> : null}
    </View>
  );
});

/** The background of a cover: the scene of its type, or the wash of a color that belongs to no type. */
export function CoverBack({ color, type, dim }: { color?: string; type?: string; dim?: boolean }) {
  const scene = sceneOf(color, type);
  return scene ? <Scene scene={scene} scrim dim={dim} /> : <ColorGradient color={color!} />;
}
