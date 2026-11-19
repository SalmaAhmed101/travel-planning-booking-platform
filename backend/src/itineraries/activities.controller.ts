import {
  Body,
  Controller,
  Delete,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { GetUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';
import { getUserId } from './utils/current-user.util';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (GEN-08)

@ApiTags('Activities')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller()
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Post('itineraries/:id/days/:dayId/activities')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiParam({ name: 'dayId', type: String, description: 'Day id' })
  @ApiOperation({ summary: 'Add an activity to a day (ITN-10)' })
  create(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('dayId', ParseObjectIdPipe) dayId: Types.ObjectId,
    @Body() dto: CreateActivityDto,
  ) {
    return this.activitiesService.create(id, dayId, getUserId(user), dto);
  }

  @Patch('activities/:id')
  @ApiParam({ name: 'id', type: String, description: 'Activity id' })
  @ApiOperation({ summary: 'Edit an activity (ITN-10)' })
  update(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.activitiesService.update(id, getUserId(user), dto);
  }

  @Delete('activities/:id')
  @ApiParam({ name: 'id', type: String, description: 'Activity id' })
  @ApiOperation({ summary: 'Delete an activity and its images (ITN-10)' })
  remove(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.activitiesService.remove(id, getUserId(user));
  }

  @Post('activities/:id/images')
  @ApiParam({ name: 'id', type: String, description: 'Activity id' })
  @ApiOperation({
    summary: 'Upload an image, JPG/PNG up to 5 MB (ITN-12, GEN-08)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }),
  )
  addImage(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.activitiesService.addImage(id, getUserId(user), file);
  }

  @Delete('activities/:id/images/:imageId')
  @ApiParam({ name: 'id', type: String, description: 'Activity id' })
  @ApiParam({ name: 'imageId', type: String, description: 'Image id' })
  @ApiOperation({ summary: 'Delete an activity image (ITN-12)' })
  removeImage(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('imageId', ParseObjectIdPipe) imageId: Types.ObjectId,
  ) {
    return this.activitiesService.removeImage(id, imageId, getUserId(user));
  }
}
