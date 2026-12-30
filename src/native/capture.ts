import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** Writes what a view shows to a JPEG file and gives its address. */
export const captureJpeg = (view: RefObject<React.ComponentRef<typeof View> | null>): Promise<string> => captureRef(view, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
