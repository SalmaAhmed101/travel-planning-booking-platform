import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as fs from 'fs';
import * as path from 'path';
import csv from 'csv-parser';
import { Country, City, Airport, Attraction } from './schemas/reference-data.schema';

@Injectable()
export class ReferenceDataService implements OnModuleInit {
  private readonly logger = new Logger(ReferenceDataService.name);

  constructor(
    @InjectModel(Country.name) private countryModel: Model<Country>,
    @InjectModel(City.name) private cityModel: Model<City>,
    @InjectModel(Airport.name) private airportModel: Model<Airport>,
    @InjectModel(Attraction.name) private attractionModel: Model<Attraction>,
  ) {}

  async onModuleInit() {
    await this.seedReferenceData();
  }

  async seedReferenceData() {
    const seedsDir = path.join(process.cwd(), 'src', 'reference-data', 'seeds');

    if (!fs.existsSync(seedsDir)) {
      this.logger.warn(`Seeds directory not found at ${seedsDir}`);
      return;
    }

    await this.seedCollection(this.countryModel, path.join(seedsDir, 'Countries.csv'), 'Countries');
    await this.seedCollection(this.cityModel, path.join(seedsDir, 'Cities.csv'), 'Cities');
    await this.seedCollection(this.airportModel, path.join(seedsDir, 'Airports.csv'), 'Airports');
    await this.seedCollection(this.attractionModel, path.join(seedsDir, 'Attractions.csv'), 'Attractions');
  }

  private async seedCollection<T>(model: Model<T>, filePath: string, label: string) {
    if (!fs.existsSync(filePath)) {
      this.logger.warn(`Seed file ${filePath} not found.`);
      return;
    }

    const count = await model.countDocuments();
    if (count > 0) {
      this.logger.log(`${label} already seeded (${count} records). Skipping.`);
      return;
    }

    const records: any[] = [];
    return new Promise<void>((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (data) => records.push(data))
        .on('end', async () => {
          try {
            if (records.length > 0) {
              await model.insertMany(records);
              this.logger.log(`Successfully seeded ${records.length} ${label}.`);
            }
            resolve();
          } catch (error) {
            this.logger.error(`Failed to seed ${label}:`, error);
            reject(error);
          }
        })
        .on('error', (err) => reject(err));
    });
  }

  async findAllAirports(query?: string) {
    const filter = query
      ? {
          $or: [
            { iata_code: new RegExp(query, 'i') },
            { name: new RegExp(query, 'i') },
            { city_id: new RegExp(query, 'i') },
          ],
        }
      : {};
    return this.airportModel.find(filter).exec();
  }

  async findAllCities(query?: string) {
    const filter = query ? { name: new RegExp(query, 'i') } : {};
    return this.cityModel.find(filter).exec();
  }

  async findAllCountries() {
    return this.countryModel.find().exec();
  }

  async getCurrencies() {
    // Extract unique, non-empty currency codes from seeded Countries dataset
    const currencies = await this.countryModel
      .distinct('currency', {
        currency: { $exists: true, $ne: '' },
      })
      .exec();

    // If no database records are found yet, fallback to the strict spec list
    if (!currencies || currencies.length === 0) {
      return ['EGP', 'AED', 'GBP', 'USD', 'EUR', 'JPY', 'SAR'];
    }

    return currencies.sort();
  }
}
