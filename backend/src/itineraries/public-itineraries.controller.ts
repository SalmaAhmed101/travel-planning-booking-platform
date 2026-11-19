import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { GetUser, Public, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PublicItinerariesService } from './public-itineraries.service';
import { PublicSearchQueryDto } from './dto/public-search-query.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Public itineraries')
@Controller('itineraries')
export class PublicItinerariesController {
  constructor(
    private readonly publicItinerariesService: PublicItinerariesService,
  ) {}

  // MUST stay above 'public/:id' (static route before :param route)
  @Public()
  @Get('public/search')
  @ApiOperation({
    summary: 'Search public itineraries, no login needed (ITN-20, ITN-21)',
  })
  search(@Query() query: PublicSearchQueryDto) {
    return this.publicItinerariesService.search(query);
  }

  @Public()
  @Get('public/:id')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({
    summary: 'View a public itinerary, no login needed (ITN-21)',
  })
  view(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.publicItinerariesService.getPublicDetail(id);
  }

  @Post(':id/clone')
  @Roles(Role.USER)
  @ApiCookieAuth('jwt')
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Id of the PUBLIC itinerary to copy',
  })
  @ApiOperation({
    summary:
      'Clone a public itinerary into my own private copy, keeping attribution (ITN-21)',
  })
  clone(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.publicItinerariesService.clone(id, getUserId(user));
  }
}
