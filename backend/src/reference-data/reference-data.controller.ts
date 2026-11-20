import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ReferenceDataService } from './reference-data.service';

@ApiTags('Reference Data')
@Public()
@Controller()
export class ReferenceDataController {
  constructor(private readonly referenceDataService: ReferenceDataService) {}

  @Get('airports')
  @ApiOperation({ summary: 'Get list of reference airports (FLT-02)' })
  @ApiQuery({ name: 'search', required: false, description: 'Filter by airport code, name, or city' })
  async getAirports(@Query('search') search?: string) {
    return this.referenceDataService.findAllAirports(search);
  }

  @Get('cities')
  @ApiOperation({ summary: 'Get list of reference cities (GEN-12)' })
  @ApiQuery({ name: 'search', required: false, description: 'Filter by city name' })
  async getCities(@Query('search') search?: string) {
    return this.referenceDataService.findAllCities(search);
  }

  @Get('countries')
  @ApiOperation({ summary: 'Get list of supported countries and currencies (GEN-12)' })
  async getCountries() {
    return this.referenceDataService.findAllCountries();
  }

  @Get('currencies')
  @ApiOperation({ summary: 'Get list of supported currencies (GEN-12)' })
  async getCurrencies() {
    return this.referenceDataService.getCurrencies();
}
}