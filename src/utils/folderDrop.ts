/**
 * Browser-only recursive directory reading helpers:
 * 1) Drag & Drop of real PC folders via webkitGetAsEntry
 * 2) File System Access API (showDirectoryPicker) for Chromium browsers
 */

import {
  buildFolderNodeFromEntries,
  isIgnoredFolderPath,
  isReadableTextFile,
  isSensitiveSystemPath,
  MAX_READABLE_FILE_BYTES,
  normalizeRelativePath,
  type RawFolderFileInput,
} from '../features/jarvis_abilities/folderReader';

export interface PickedDirectoryHandle {
  name: string;
  entries: () => AsyncIterable<[string, FileSystemHandle]>;
}

interface MinimalFileEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (success: (f: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: MinimalFileEntry[]) => void, error?: (err: unknown) => void) => void;
  };
}

async function readSingleBrowserFile(file: File, relativePath: string): Promise<RawFolderFileInput> {
  let textContent: string | undefined;
  if (
    !isIgnoredFolderPath(relativePath) &&
    !isSensitiveSystemPath(relativePath) &&
    isReadableTextFile(file.name, file.type) &&
    file.size <= MAX_READABLE_FILE_BYTES
  ) {
    try {
      textContent = await file.text();
    } catch {
      textContent = undefined;
    }
  }
  return {
    relativePath,
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    mimeType: file.type,
    textContent,
  };
}

function readAllDirectoryEntries(dirEntry: MinimalFileEntry): Promise<MinimalFileEntry[]> {
  return new Promise((resolve) => {
    if (!dirEntry.createReader) {
      resolve([]);
      return;
    }
    const reader = dirEntry.createReader();
    const collected: MinimalFileEntry[] = [];
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (!batch || batch.length === 0) {
            resolve(collected);
          } else {
            collected.push(...batch);
            readBatch();
          }
        },
        () => resolve(collected)
      );
    };
    readBatch();
  });
}

function entryToFile(fileEntry: MinimalFileEntry): Promise<File | null> {
  return new Promise((resolve) => {
    if (!fileEntry.file) {
      resolve(null);
      return;
    }
    fileEntry.file(
      (f) => resolve(f),
      () => resolve(null)
    );
  });
}

async function traverseWebkitDirectory(
  entry: MinimalFileEntry,
  prefix: string,
  out: RawFolderFileInput[],
  depth = 0
): Promise<void> {
  if (depth > 8 || out.length >= 600) return;
  if (entry.isFile) {
    const rel = normalizeRelativePath(prefix ? `${prefix}/${entry.name}` : entry.name);
    if (isIgnoredFolderPath(rel)) return;
    const file = await entryToFile(entry);
    if (!file) return;
    out.push(await readSingleBrowserFile(file, rel));
    return;
  }
  if (entry.isDirectory) {
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (isIgnoredFolderPath(nextPrefix)) return;
    const children = await readAllDirectoryEntries(entry);
    for (const child of children) {
      if (out.length >= 600) break;
      await traverseWebkitDirectory(child, nextPrefix, out, depth + 1);
    }
  }
}

export async function readDroppedItemsIntoSources(
  dataTransfer: DataTransfer,
  options?: { readOnly?: boolean }
): Promise<{
  folders: Array<ReturnType<typeof buildFolderNodeFromEntries>>;
  looseFiles: RawFolderFileInput[];
}> {
  const folders: Array<ReturnType<typeof buildFolderNodeFromEntries>> = [];
  const looseFiles: RawFolderFileInput[] = [];

  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => {
      const webkitFn = (item as DataTransferItem & { webkitGetAsEntry?: () => MinimalFileEntry | null })
        .webkitGetAsEntry;
      return typeof webkitFn === 'function' ? webkitFn.call(item) : null;
    })
    .filter((entry): entry is MinimalFileEntry => Boolean(entry));

  if (entries.length > 0) {
    for (const entry of entries) {
      if (entry.isDirectory) {
        const collected: RawFolderFileInput[] = [];
        const children = await readAllDirectoryEntries(entry);
        for (const child of children) {
          if (collected.length >= 600) break;
          await traverseWebkitDirectory(child, '', collected, 1);
        }
        folders.push(
          buildFolderNodeFromEntries(entry.name, collected, {
            readOnly: options?.readOnly,
            pathLabel: `${entry.name}/`,
          })
        );
      } else if (entry.isFile) {
        const file = await entryToFile(entry);
        if (file) {
          looseFiles.push(await readSingleBrowserFile(file, file.name));
        }
      }
    }
    return { folders, looseFiles };
  }

  // Fallback for browsers without webkitGetAsEntry
  const rawFiles = Array.from(dataTransfer.files || []);
  for (const file of rawFiles) {
    looseFiles.push(await readSingleBrowserFile(file, file.name));
  }
  return { folders, looseFiles };
}

export async function readDirectoryHandle(
  handle: FileSystemDirectoryHandle,
  options?: { readOnly?: boolean; existingId?: string }
): Promise<ReturnType<typeof buildFolderNodeFromEntries>> {
  const collected: RawFolderFileInput[] = [];

  const walk = async (dir: FileSystemDirectoryHandle, prefix: string, depth: number) => {
    if (depth > 8 || collected.length >= 600) return;
    // TypeScript DOM lib may omit async iterable typing on FileSystemDirectoryHandle depending on target
    const iterable = dir as unknown as {
      entries: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    for await (const [name, child] of iterable.entries()) {
      if (collected.length >= 600) break;
      const rel = normalizeRelativePath(prefix ? `${prefix}/${name}` : name);
      if (isIgnoredFolderPath(rel)) continue;
      if (child.kind === 'directory') {
        await walk(child as FileSystemDirectoryHandle, rel, depth + 1);
      } else if (child.kind === 'file') {
        try {
          const file = await (child as FileSystemFileHandle).getFile();
          collected.push(await readSingleBrowserFile(file, rel));
        } catch {
          // Skip unreadable file handle
        }
      }
    }
  };

  await walk(handle, '', 0);
  return buildFolderNodeFromEntries(handle.name, collected, {
    readOnly: options?.readOnly,
    existingId: options?.existingId,
    pathLabel: `${handle.name}/`,
  });
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}
