import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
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
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@ApiCookieAuth()
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('hotel-bookings/:id/review')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Review a completed hotel stay (HTL-23)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Stay not completed or not yours' })
  @ApiConflictResponse({ description: 'Already reviewed' })
  create(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CreateReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.create(id, user.id, dto);
  }

    @Get('reviews/:id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Get my review to edit (HTL-23)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Not your review' })
  @ApiNotFoundResponse({ description: 'Review not found' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.findMineOne(id, user.id);
  }
  
  @Patch('reviews/:id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Edit my review (HTL-23)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Not your review' })
  @ApiNotFoundResponse({ description: 'Review not found' })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.update(id, user.id, dto);
  }

  @Delete('reviews/:id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Delete my review (HTL-23)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Not your review' })
  @ApiNotFoundResponse({ description: 'Review not found' })
  remove(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.remove(id, user.id);
  }

  @Public()
  @Get('hotels/:id/reviews')
  @ApiOperation({ summary: 'Hotel reviews with rating stats (HTL-24)' })
  @ApiParam({ name: 'id', type: String })
  listForHotel(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviewsService.listForHotel(id, query);
  }
}