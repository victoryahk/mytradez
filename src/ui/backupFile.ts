import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

export async function shareTextFile(filename: string, contents: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(contents);
  if (!(await isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await shareAsync(file.uri, { mimeType, dialogTitle: filename });
}

export async function pickTextFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain'] });
  if (picked.canceled || picked.result == null) {
    return null;
  }
  return picked.result.text();
}
