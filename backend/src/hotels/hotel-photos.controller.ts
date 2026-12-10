import {
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ModeratorOf } from '../common/decorators/moderator-of.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { HotelPhotosService, MAX_HOTEL_PHOTO_BYTES } from './hotel-photos.service';

@ApiTags('Hotels')
@ApiCookieAuth()
@Controller('hotels')
export class HotelPhotosController {
  constructor(private readonly photosService: HotelPhotosService) {}

  @Post(':id/photos')
  @Roles(Role.ADMIN, Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiOperation({
    summary: 'Upload a hotel photo, JPG/PNG up to 5 MB, max 5 per hotel (HTL-01, GEN-08)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ description: 'Photo stored: { id, url }' })
  @ApiBadRequestResponse({ description: 'Not a JPG/PNG, or the hotel already has 5 photos' })
  @ApiForbiddenResponse({ description: 'Not the moderator of this hotel' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  @ApiPayloadTooLargeResponse({ description: 'The photo exceeds 5 MB' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_HOTEL_PHOTO_BYTES, files: 1, fields: 2 },
    }),
  )
  add(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.photosService.add(id, file);
  }

  @Delete(':id/photos/:photoId')
  @Roles(Role.ADMIN, Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiOperation({ summary: 'Delete a hotel photo (HTL-01)' })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'photoId', type: String, description: 'Photo id returned by the upload' })
  @ApiOkResponse({ description: 'Photo deleted' })
  @ApiForbiddenResponse({ description: 'Not the moderator of this hotel' })
  @ApiNotFoundResponse({ description: 'Hotel or photo not found' })
  remove(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('photoId') photoId: string,
  ) {
    return this.photosService.remove(id, photoId);
  }
}
