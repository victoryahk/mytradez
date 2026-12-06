import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { createId } from '../db/ids';

export async function pickLocalScreenshot(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow photo library access to attach a screenshot.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
  });
  if (result.canceled) {
    return null;
  }
  const uri = result.assets[0]?.uri;
  if (!uri) {
    throw new Error('Could not read the selected screenshot.');
  }
  if (Platform.OS === 'web') {
    return uri;
  }
  return copyIntoJournal(uri);
}

async function copyIntoJournal(sourceUri: string): Promise<string> {
  const directory = new Directory(Paths.document, 'screenshots');
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  const destination = new File(directory, `${createId()}${extensionOf(sourceUri)}`);
  await new File(sourceUri).copy(destination);
  return destination.uri;
}

function extensionOf(uri: string): string {
  const clean = uri.split('?')[0] ?? uri;
  const match = /\.(png|jpe?g|gif|webp|heic)$/i.exec(clean);
  const found = match?.[1]?.toLowerCase();
  if (found == null) {
    return '.jpg';
  }
  return found === 'jpeg' ? '.jpg' : `.${found}`;
}
