import {
  BadRequestException,
  FileTypeValidator,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Model, Types } from 'mongoose';
import { UploadsService } from '../uploads/uploads.service';
import { Hotel } from './schemas/hotel.schema';

export const MAX_HOTEL_PHOTOS = 5;
export const MAX_HOTEL_PHOTO_BYTES = 5 * 1024 * 1024; // GEN-08

const PHOTO_DIRECTORY = 'hotels';
const GENERATED_FILENAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png)$/;

export interface HotelPhoto {
  id: string;
  url: string;
}

// HTL-01 / GEN-08: hotel photos (JPG/PNG, max 5 MB each, max 5 per hotel).
// Hotel.photos stores the public URLs; the photo id is the generated file name.
@Injectable()
export class HotelPhotosService {
  private readonly logger = new Logger(HotelPhotosService.name);
  private readonly imageType = new FileTypeValidator({
    fileType: /^image\/(?:jpeg|png)$/,
    overrideMimeType: true,
  });

  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    private readonly uploadsService: UploadsService,
  ) {}

  async add(hotelId: Types.ObjectId, file: Express.Multer.File): Promise<HotelPhoto> {
    const hotel = await this.hotelModel.exists({ _id: hotelId });
    if (!hotel) throw new NotFoundException('Hotel not found');

    this.uploadsService.validateImage(file);
    if (!Buffer.isBuffer(file.buffer)) {
      throw new BadRequestException('No image content provided');
    }
    if (file.buffer.length > MAX_HOTEL_PHOTO_BYTES) {
      throw new BadRequestException('File size exceeds maximum allowed limit of 5 MB.');
    }
    const image = {
      buffer: file.buffer,
      mimetype: file.mimetype,
      size: file.buffer.length,
    };
    if (!(await this.imageType.isValid(image))) {
      throw new BadRequestException('File content must be a JPG or PNG image');
    }

    const filename = `${randomUUID()}.${image.mimetype === 'image/png' ? 'png' : 'jpg'}`;
    const url = this.publicUrl(filename);

    // The cap is checked inside the update, so two parallel uploads cannot exceed 5.
    const updated = await this.hotelModel.findOneAndUpdate(
      { _id: hotelId, [`photos.${MAX_HOTEL_PHOTOS - 1}`]: { $exists: false } },
      { $push: { photos: url } },
      { new: true },
    );
    if (!updated) {
      throw new BadRequestException(
        `A hotel can have at most ${MAX_HOTEL_PHOTOS} photos. Remove one first.`,
      );
    }

    try {
      const directory = this.directory();
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    } catch (error) {
      this.logger.error('Failed to store a hotel photo', error);
      await this.hotelModel.updateOne({ _id: hotelId }, { $pull: { photos: url } });
      throw new InternalServerErrorException('Could not save hotel photo');
    }
    return { id: filename, url };
  }

  async remove(hotelId: Types.ObjectId, photoId: string): Promise<{ deleted: true }> {
    const hotel = await this.hotelModel.findById(hotelId).lean<Hotel>();
    if (!hotel) throw new NotFoundException('Hotel not found');

    const url = GENERATED_FILENAME.test(photoId)
      ? hotel.photos.find((u) => u.endsWith(`/${PHOTO_DIRECTORY}/${photoId}`))
      : undefined;
    if (!url) throw new NotFoundException('Photo not found');

    await this.hotelModel.updateOne({ _id: hotelId }, { $pull: { photos: url } });
    try {
      await unlink(join(this.directory(), photoId));
    } catch (error) {
      const missing =
        error instanceof Error && 'code' in error && error.code === 'ENOENT';
      if (!missing) this.logger.warn('Failed to remove a hotel photo file', error);
    }
    return { deleted: true };
  }

  private publicUrl(filename: string): string {
    const base = (
      process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`
    ).replace(/\/+$/, '');
    return `${base}/uploads/${PHOTO_DIRECTORY}/${filename}`;
  }

  private directory(): string {
    return join(process.cwd(), process.env.UPLOAD_DIR || 'uploads', PHOTO_DIRECTORY);
  }
}
