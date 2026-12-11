import {
  BadRequestException,
  FileTypeValidator,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UploadsService } from '../uploads/uploads.service';

export const MAX_AIRLINE_LOGO_BYTES = 5 * 1024 * 1024;

const LOGO_DIRECTORY = 'airlines';
const GENERATED_FILENAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png)$/;

@Injectable()
export class AirlineLogoService {
  private readonly logger = new Logger(AirlineLogoService.name);
  private readonly imageType = new FileTypeValidator({
    fileType: /^image\/(?:jpeg|png)$/,
    overrideMimeType: true,
  });

  constructor(private readonly uploadsService: UploadsService) {}

  async save(file: Express.Multer.File): Promise<string> {
    this.uploadsService.validateImage(file);
    if (!Buffer.isBuffer(file.buffer)) {
      throw new BadRequestException('No image content provided');
    }
    if (file.buffer.length > MAX_AIRLINE_LOGO_BYTES) {
      throw new BadRequestException(
        'File size exceeds maximum allowed limit of 5 MB.',
      );
    }

    const image = {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.buffer.length,
    };
    if (!(await this.imageType.isValid(image))) {
      throw new BadRequestException('File content must be a JPG or PNG image');
    }

    const extension = image.mimetype === 'image/png' ? 'png' : 'jpg';
    const filename = `${randomUUID()}.${extension}`;
    try {
      const directory = this.directory();
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    } catch (error) {
      // An exclusive write can leave a partial file. An existing file belongs to another upload.
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'EEXIST'
      )) {
        await this.remove(filename);
      }
      this.logger.error('Failed to store an airline logo', error);
      throw new InternalServerErrorException('Could not save airline logo');
    }
    return filename;
  }

  publicUrl(filename: string | null): string | null {
    if (!filename) return null;
    if (/^https?:\/\//i.test(filename)) return filename;
    if (!GENERATED_FILENAME.test(filename)) return null;

    const base = (
      process.env.PUBLIC_BASE_URL ||
      `http://localhost:${process.env.PORT || 3000}`
    ).replace(/\/+$/, '');
    return `${base}/uploads/${LOGO_DIRECTORY}/${filename}`;
  }

  async remove(filename: string): Promise<void> {
    if (!GENERATED_FILENAME.test(filename)) return;

    try {
      await unlink(join(this.directory(), filename));
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      )) {
        this.logger.warn('Failed to remove an airline logo', error);
      }
    }
  }

  private directory(): string {
    return join(
      process.cwd(),
      process.env.UPLOAD_DIR || 'uploads',
      LOGO_DIRECTORY,
    );
  }
}
