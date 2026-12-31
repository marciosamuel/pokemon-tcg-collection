import React from 'react';
import { WebView } from './webview';

/** Web stand-in for the screen check: the same page the stub of the browser answers with. */
export function HiddenPage({ uri, onMessage }: { uri: string; script: string; onMessage: (data: string) => void }) {
  return <WebView source={{ uri }} onMessage={(e) => onMessage(e.nativeEvent.data)} style={{ height: 0, overflow: 'hidden', padding: 0 }} />;
}
