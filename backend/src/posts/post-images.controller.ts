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
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { PostImagesService } from './post-images.service';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (GEN-08)

@ApiTags('Posts')
@ApiCookieAuth()
@Roles(Role.USER)
@Controller('posts')
export class PostImagesController {
  constructor(private readonly postImagesService: PostImagesService) {}

  @Post(':id/images')
  @ApiParam({ name: 'id', type: String, description: 'Post id' })
  @ApiOperation({
    summary: 'Upload an image to my post, JPG/PNG up to 5 MB (BLG-10, GEN-08)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiForbiddenResponse({ description: 'Not your post' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }),
  )
  addImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.postImagesService.addImage(id, user.id, file);
  }

  @Delete(':id/images/:imageId')
  @ApiParam({ name: 'id', type: String, description: 'Post id' })
  @ApiParam({ name: 'imageId', type: String, description: 'Image id' })
  @ApiOperation({ summary: 'Delete an image from my post (BLG-10)' })
  @ApiForbiddenResponse({ description: 'Not your post' })
  @ApiNotFoundResponse({ description: 'Post or image not found' })
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('imageId', ParseObjectIdPipe) imageId: Types.ObjectId,
  ) {
    return this.postImagesService.removeImage(id, imageId, user.id);
  }
}