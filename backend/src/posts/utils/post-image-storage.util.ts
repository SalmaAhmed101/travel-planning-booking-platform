import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { basename, join } from 'path';

// Sub-folder inside UPLOAD_DIR where post images live
export const POST_IMAGE_DIR = 'posts';

// BLG-10 / GEN-08 limit: assumed 5 images per post. Change here if the workbook says otherwise.
export const MAX_IMAGES_PER_POST = 5;

// Reads the first bytes of the file to find out what it REALLY is
function detectImageType(buffer: Buffer): 'jpg' | 'png' | null {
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

export async function savePostImage(file: {
  buffer: Buffer;
}): Promise<{ filename: string; url: string }> {
  const type = detectImageType(file.buffer);
  if (!type) {
    throw new BadRequestException(
      'File content is not a valid JPG or PNG image.',
    );
  }
  const dir = join(uploadRoot(), POST_IMAGE_DIR);
  await fs.mkdir(dir, { recursive: true });

  // random name + extension decided by us (never trust the uploaded name)
  const filename = `${randomUUID()}.${type}`;
  await fs.writeFile(join(dir, filename), file.buffer);
  return { filename, url: publicUrlFor(POST_IMAGE_DIR, filename) };
}

export async function removePostImageFile(filename?: string): Promise<void> {
  // only plain file names, never paths
  if (!filename || filename !== basename(filename)) return;
  try {
    await fs.unlink(join(uploadRoot(), POST_IMAGE_DIR, filename));
  } catch {
    // file already gone: nothing to do
  }
}