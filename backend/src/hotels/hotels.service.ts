import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Hotel } from './schemas/hotel.schema';
import { City, Country } from '../reference-data/schemas/reference-data.schema';
import { CreateHotelDto } from './dto/create-hotel.dto';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    // read-only lookups against reference data
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectModel(Country.name) private readonly countryModel: Model<Country>,
  ) {}

  // HTL-01: admin creates a hotel profile
  async create(dto: CreateHotelDto): Promise<Hotel> {
    const country = await this.countryModel
      .findOne({ code: dto.country_code })
      .lean();
    if (!country) {
      throw new BadRequestException(`Unknown country_code: ${dto.country_code}`);
    }

    const city = await this.cityModel.findOne({ city_id: dto.city_id }).lean();
    if (!city) {
      throw new BadRequestException(`Unknown city_id: ${dto.city_id}`);
    }

    if (city.country_code !== dto.country_code) {
      throw new BadRequestException(
        `City ${dto.city_id} does not belong to country ${dto.country_code}`,
      );
    }

    return this.hotelModel.create(dto);
  }
}