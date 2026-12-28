import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** Size of the page in points: the form is a US Letter sheet, the plain list an A4 one. */
export type Paper = { width: number; height: number };
export const LETTER: Paper = { width: 612, height: 792 };
export const A4: Paper = { width: 595, height: 842 };

/** Turns a page of the tournament list into a PDF and hands it to the phone's share sheet (WhatsApp, e-mail, save). */
export async function sharePdf(html: string, title: string, paper: Paper): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, ...paper });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}

/** Opens the phone's print screen with the page, to print it or save it as a PDF. */
export const printPage = (html: string, paper: Paper): Promise<void> => Print.printAsync({ html, ...paper });
