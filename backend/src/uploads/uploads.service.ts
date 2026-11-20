import { Injectable, BadRequestException } from '@nestjs/common';
import * as multer from 'multer'; // Registers Express.Multer types

@Injectable()
export class UploadsService {
  private readonly allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png'];
  private readonly maxSizeBytes = 5 * 1024 * 1024; // 5 MB (GEN-08)

  validateImage(file: Express.Multer.File): void {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Invalid file type. Only JPG and PNG are allowed.');
    }
    if (file.size > this.maxSizeBytes) {
      throw new BadRequestException('File size exceeds maximum allowed limit of 5 MB.');
    }
  }
}
