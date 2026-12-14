import React, { useEffect } from 'react';
import { Text, View } from 'react-native';

// Web stub so the app can run in a browser for automated UI checks: there is no embedded browser
// here, so it answers with the page text the check left in `__PAGE_TEXT__`, if any.
export type WebViewMessageEvent = { nativeEvent: { data: string } };

type Props = { source: { uri: string }; onMessage?: (e: WebViewMessageEvent) => void; style?: object };

export const WebView = React.forwardRef<unknown, Props>(function WebView({ source, onMessage, style }, _ref) {
  useEffect(() => {
    // `__PAGE_TEXT_FOR__` answers by address, for the pages that are not the one of a card.
    const g = globalThis as { __PAGE_TEXT__?: string; __PAGE_TEXT_FOR__?: (uri: string) => string | undefined };
    const text = g.__PAGE_TEXT_FOR__?.(source.uri) ?? g.__PAGE_TEXT__;
    if (!text) return;
    // A moment later, as a real page would: after whoever shows this one is ready to listen.
    const t = setTimeout(() => onMessage?.({ nativeEvent: { data: JSON.stringify({ text, url: source.uri }) } }), 30);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.uri]);
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', padding: 24 }, style]}>
      <Text style={{ color: '#888' }}>{source.uri}</Text>
    </View>
  );
});
