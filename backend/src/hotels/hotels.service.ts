import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel } from './schemas/hotel.schema';
import { City, Country } from '../reference-data/schemas/reference-data.schema';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    // read-only lookups against reference data
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectModel(Country.name) private readonly countryModel: Model<Country>,
  ) {}

  private async assertValidLocation(city_id: string, country_code: string) {
    const country = await this.countryModel.findOne({ code: country_code }).lean();
    if (!country) {
      throw new BadRequestException(`Unknown country_code: ${country_code}`);
    }

    const city = await this.cityModel.findOne({ city_id }).lean();
    if (!city) {
      throw new BadRequestException(`Unknown city_id: ${city_id}`);
    }

    if (city.country_code !== country_code) {
      throw new BadRequestException(
        `City ${city_id} does not belong to country ${country_code}`,
      );
    }
  }

  // HTL-01: admin creates a hotel profile
  async create(dto: CreateHotelDto): Promise<Hotel> {
    await this.assertValidLocation(dto.city_id, dto.country_code);
    return this.hotelModel.create(dto);
  }

  // HTL-01: moderator edits their hotel profile
  async update(id: Types.ObjectId, dto: UpdateHotelDto): Promise<Hotel> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    const hotel = await this.hotelModel.findById(id);
    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `id`.

    // city and country must stay consistent, so validate the resulting pair
    if (dto.city_id !== undefined || dto.country_code !== undefined) {
      await this.assertValidLocation(
        dto.city_id ?? hotel.city_id,
        dto.country_code ?? hotel.country_code,
      );
    }

    hotel.set(dto);
    return hotel.save();
  }
}