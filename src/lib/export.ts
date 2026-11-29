import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export interface ExportResult {
  ok: boolean;
  message: string;
}

/**
 * Android WebView has no download manager, so backups are written to the app
 * cache and handed to the Android share sheet (Files, Drive, email, etc.).
 */
export async function saveTextFile(
  filename: string,
  contents: string,
  mime: string,
  title: string,
): Promise<ExportResult> {
  if (!Capacitor.isNativePlatform()) {
    try {
      const blob = new Blob([contents], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      return { ok: true, message: `${title} downloaded.` };
    } catch {
      return { ok: false, message: 'Could not create the download.' };
    }
  }

  try {
    const file = await Filesystem.writeFile({
      path: `focushero-exports/${filename}`,
      data: contents,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Share.share({
      title,
      dialogTitle: 'Save or share your FocusHero backup',
      files: [file.uri],
    });
    return { ok: true, message: 'Backup ready to save or share.' };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    if (/cancel/i.test(detail)) return { ok: false, message: 'Export canceled.' };
    return { ok: false, message: 'Could not export the file on this device.' };
  }
}
