import React from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { HEADING, usePalette } from '../../ui/theme';
import { Muted } from '../../ui/ui';

/** A labeled field of a sheet. `big` for the one number the sheet is about. */
export function Field({ label, big, error, style, ...rest }: TextInputProps & { label: string; big?: boolean; error?: string }) {
  const p = usePalette();
  return (
    <View style={[{ gap: 6 }, style]}>
      <Muted style={{ fontSize: 14 }}>{label}</Muted>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={p.muted}
        style={{ minHeight: big ? 60 : 48, borderRadius: 14, paddingHorizontal: 14, backgroundColor: p.surface2, color: p.text, fontSize: big ? 26 : 16, fontFamily: big ? HEADING : undefined, borderWidth: 1, borderColor: error ? p.danger : p.surface2 }}
        {...rest}
      />
      {error ? <Text style={{ color: p.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}
