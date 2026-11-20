import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { basename, extname, join } from 'path';

// Sub-folder inside UPLOAD_DIR where activity images live
export const ACTIVITY_IMAGE_DIR = 'activities';

// GEN-08 "limits": my assumption is 5 images per activity. Change here if the workbook says otherwise.
export const MAX_IMAGES_PER_ACTIVITY = 5;

// Reads the first bytes of the file to find out what it REALLY is
export function detectImageType(buffer: Buffer): 'jpg' | 'png' | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'jpg';
  }
  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSignature)) {
    return 'png';
  }
  return null;
}

// Same folder main.ts serves at /uploads/
function uploadRoot(): string {
  return join(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
}

function publicUrlFor(subfolder: string, filename: string): string {
  const base = (
    process.env.PUBLIC_BASE_URL ||
    `http://localhost:${process.env.PORT || 3000}`
  ).replace(/\/$/, '');
  return `${base}/uploads/${subfolder}/${filename}`;
}

export async function saveImage(
  file: { buffer: Buffer },
  subfolder: string,
): Promise<{ filename: string; url: string }> {
  const type = detectImageType(file.buffer);
  if (!type) {
    throw new BadRequestException(
      'File content is not a valid JPG or PNG image.',
    );
  }

  const dir = join(uploadRoot(), subfolder);
  await fs.mkdir(dir, { recursive: true });

  // Random name + extension decided by us (never trust the uploaded name)
  const filename = `${randomUUID()}.${type}`;
  await fs.writeFile(join(dir, filename), file.buffer);

  return { filename, url: publicUrlFor(subfolder, filename) };
}

export async function removeImageFile(
  subfolder: string,
  filename?: string,
): Promise<void> {
  // Safety: only plain file names, never paths
  if (!filename || filename !== basename(filename)) return;
  try {
    await fs.unlink(join(uploadRoot(), subfolder, filename));
  } catch {
    // file already gone: nothing to do
  }
}

// Duplicates an existing image file under a new random name (used when cloning an itinerary,
// so the copy never depends on the original's files). Returns null if the source is missing.
export async function copyImage(
  subfolder: string,
  filename?: string,
): Promise<{ filename: string; url: string } | null> {
  if (!filename || filename !== basename(filename)) return null;

  const ext = extname(filename).toLowerCase();
  if (ext !== '.jpg' && ext !== '.png') return null;

  const newName = `${randomUUID()}${ext}`;
  try {
    await fs.copyFile(
      join(uploadRoot(), subfolder, filename),
      join(uploadRoot(), subfolder, newName),
    );
  } catch {
    return null; // source file missing: the clone simply gets no copy of this image
  }
  return { filename: newName, url: publicUrlFor(subfolder, newName) };
}
