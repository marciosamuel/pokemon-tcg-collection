import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { fileName } from './text';

/**
 * Hands a PDF to the phone's share sheet under the name of what it is, and not the code the printer
 * gives it, which is what whoever receives it would see. If it cannot be renamed it goes as it is.
 */
export async function sharePdfFile(uri: string, title: string): Promise<void> {
  let out = uri;
  try {
    const named = new File(Paths.cache, `${fileName(title)}.pdf`);
    if (named.exists) named.delete();
    await new File(uri).copy(named);
    if (named.exists) out = named.uri;
  } catch {
    // The file under its code is still the same PDF.
  }
  await Sharing.shareAsync(out, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}
