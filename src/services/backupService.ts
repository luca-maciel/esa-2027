import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  exportDatabaseSnapshot,
  restoreDatabaseSnapshot,
} from '../database/db';
import { backupArchiveSchema } from '../utils/validation';

export async function exportBackupFile(): Promise<{
  fileUri: string;
  shared: boolean;
}> {
  const jsonContent = await exportDatabaseSnapshot();
  const baseDir = Paths.document ?? Paths.cache;
  if (!baseDir) {
    throw new Error('Diretório local indisponível no dispositivo para salvar o backup.');
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `esa-2027-backup-${timestamp}.json`;
  const targetFile = new File(baseDir, fileName);

  targetFile.create({ overwrite: true, intermediates: true });
  targetFile.write(jsonContent);

  const fileUri = targetFile.uri;
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'application/json',
      dialogTitle: 'Exportar Backup — ESA 2027',
    });
  }

  return { fileUri, shared: canShare };
}

export async function importBackupFromFileUri(fileUri: string): Promise<void> {
  const sourceFile = new File(fileUri);
  const rawText = await sourceFile.text();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo selecionado não contém um JSON válido.');
  }

  const validationResult = backupArchiveSchema.safeParse(parsedJson);
  if (!validationResult.success) {
    throw new Error('Estrutura de backup incompatível com o formato ESA 2027 (v1).');
  }

  await restoreDatabaseSnapshot(validationResult.data);
}