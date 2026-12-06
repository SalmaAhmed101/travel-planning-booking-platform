import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import {
  BookingStatus,
  BookingType,
  FlightStatus,
  PassengerType,
  RefundStatus,
} from '../common/enums';
import { assertOwner } from '../common/utils/ownership.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { Airline } from '../airlines/schemas/airline.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import {
  Payment,
  PaymentDocument,
  PaymentStatus,
} from '../payments/schemas/payment.schema';
import { Refund, RefundDocument } from '../payments/schemas/refund.schema';
import { StripeService } from '../payments/stripe.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  FlightBooking,
  FlightBookingDocument,
} from './schemas/flight-booking.schema';
import { ChangeFlightDto } from './dto/change-flight.dto';

interface LoadedTargetFlight {
  flight: Flight & { _id: Types.ObjectId };
  airlineName: string;
  departureAirport: Airport;
  arrivalAirport: Airport;
  cabinPrice: number;
  cabinId: Types.ObjectId;
  seatedCount: number;
  newBasePrice: number;
  newTotalAmount: number;
  fareDifference: number;
  currency: string;
}

@Injectable()
export class FlightChangeService {
  private readonly logger = new Logger(FlightChangeService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<Flight>,
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<Airline>,
    @InjectModel(Airport.name)
    private readonly airportModel: Model<Airport>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Refund.name)
    private readonly refundModel: Model<RefundDocument>,
    private readonly stripeService: StripeService,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
  ) {}

  private getCurrency(): string {
    return (
      this.configService.get<string>('PLATFORM_CURRENCY') ||
      APP_CONSTANTS.PLATFORM_CURRENCY
    ).toUpperCase();
  }

  private async validateAndComputeChange(
    bookingId: Types.ObjectId,
    newFlightId: string,
    user: AuthUser,
  ): Promise<{ booking: FlightBookingDocument; target: LoadedTargetFlight }> {
    const booking = await this.flightBookingModel.findById(bookingId);
    if (!booking) {
      throw new NotFoundException('Flight booking not found');
    }

    assertOwner(booking.userId, user.id);

    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new ConflictException(
        `Only CONFIRMED flight bookings can be changed (current status: ${booking.status})`,
      );
    }

    const now = new Date();
    if (booking.departureTime <= now) {
      throw new ConflictException(
        'Cannot change a flight booking after its departure time has passed',
      );
    }

    if (String(booking.flightId) === newFlightId) {
      throw new BadRequestException(
        'Please select a different flight than your current booking',
      );
    }

    const newFlight = await this.flightModel
      .findById(new Types.ObjectId(newFlightId))
      .lean<Flight & { _id: Types.ObjectId }>();

    if (!newFlight) {
      throw new NotFoundException('Target flight not found');
    }

    if (
      newFlight.status !== FlightStatus.SCHEDULED ||
      new Date(newFlight.departureTime) <= now
    ) {
      throw new ConflictException(
        'Target flight is not scheduled or has already departed',
      );
    }

    const [depAirport, arrAirport, airline] = await Promise.all([
      this.airportModel.findById(newFlight.departureAirportId).lean<Airport>(),
      this.airportModel.findById(newFlight.arrivalAirportId).lean<Airport>(),
      this.airlineModel.findById(newFlight.airlineId).lean<Airline>(),
    ]);

    if (!depAirport || !arrAirport) {
      throw new BadRequestException(
        'Target flight airports could not be resolved',
      );
    }

    if (airline && airline.isActive === false) {
      throw new ConflictException('Target airline is not active');
    }

    // FLT-27: Must be the same route
    if (
      depAirport.iata_code.toUpperCase() !==
        booking.departureAirport.toUpperCase() ||
      arrAirport.iata_code.toUpperCase() !==
        booking.arrivalAirport.toUpperCase()
    ) {
      throw new BadRequestException(
        `Flight change must stay on the same route (${booking.departureAirport} -> ${booking.arrivalAirport})`,
      );
    }

    // FLT-27: Must have the same cabin class with enough available seats
    const targetCabin = newFlight.cabins.find(
      (c) => c.cabinClass === booking.cabinClass,
    );
    if (!targetCabin) {
      throw new ConflictException(
        `Target flight does not offer ${booking.cabinClass} cabin`,
      );
    }

    const seatedCount = Math.max(
      1,
      booking.passengers.filter((p) => p.type !== PassengerType.INFANT).length,
    );
    const infantCount = booking.passengers.filter(
      (p) => p.type === PassengerType.INFANT,
    ).length;

    const availableSeats =
      targetCabin.seatCount - targetCabin.bookedSeats - targetCabin.heldSeats;
    if (availableSeats < seatedCount) {
      throw new ConflictException(
        `Not enough seats in ${booking.cabinClass} on the selected flight (need ${seatedCount}, available ${Math.max(0, availableSeats)})`,
      );
    }

    // FLT-12 pricing: adults + children pay full cabin fare, infants pay 10%
    const newBasePrice =
      Math.round(
        (seatedCount * targetCabin.price +
          infantCount * targetCabin.price * 0.1) *
          100,
      ) / 100;
    const newTotalAmount =
      Math.round((newBasePrice + (booking.baggageFee ?? 0)) * 100) / 100;
    const fareDifference =
      Math.round((newTotalAmount - booking.totalAmount) * 100) / 100;

    return {
      booking,
      target: {
        flight: newFlight,
        airlineName: airline?.name ?? booking.airlineName,
        departureAirport: depAirport,
        arrivalAirport: arrAirport,
        cabinPrice: targetCabin.price,
        cabinId: targetCabin._id,
        seatedCount,
        newBasePrice,
        newTotalAmount,
        fareDifference,
        currency: this.getCurrency(),
      },
    };
  }

  // Preview fare difference before confirming (FLT-27)
  async previewChangeFlight(
    bookingId: Types.ObjectId,
    newFlightId: string,
    user: AuthUser,
  ) {
    const { booking, target } = await this.validateAndComputeChange(
      bookingId,
      newFlightId,
      user,
    );

    const action =
      target.fareDifference > 0
        ? 'PAY_DIFFERENCE'
        : target.fareDifference < 0
          ? 'REFUND_DIFFERENCE'
          : 'EVEN_EXCHANGE';

    return {
      bookingId: String(booking._id),
      currentFlightId: String(booking.flightId),
      newFlightId: String(target.flight._id),
      newFlightNumber: target.flight.flightNumber,
      newAirlineName: target.airlineName,
      newDepartureTime: target.flight.departureTime,
      newArrivalTime: target.flight.arrivalTime,
      departureAirport: target.departureAirport.iata_code,
      arrivalAirport: target.arrivalAirport.iata_code,
      departureTimeZone: target.departureAirport.time_zone,
      arrivalTimeZone: target.arrivalAirport.time_zone,
      cabinClass: booking.cabinClass,
      currentTotalAmount: booking.totalAmount,
      newTotalAmount: target.newTotalAmount,
      fareDifference: target.fareDifference,
      currency: target.currency,
      action,
    };
  }

  // Execute flight change with Stripe difference payment or lower-fare refund (FLT-27)
  async changeFlight(
    bookingId: Types.ObjectId,
    dto: ChangeFlightDto,
    user: AuthUser,
  ) {
    const { booking, target } = await this.validateAndComputeChange(
      bookingId,
      dto.newFlightId,
      user,
    );

    const stripe = this.stripeService.getClient();

    // Case 1: Positive fare difference -> require Stripe payment first
    if (target.fareDifference > 0) {
      const amountInCents = Math.round(target.fareDifference * 100);

      if (!dto.confirmPaymentIntentId) {
        const intent = await stripe.paymentIntents.create({
          amount: amountInCents,
          currency: target.currency.toLowerCase(),
          automatic_payment_methods: {
            enabled: true,
            allow_redirects: 'never',
          },
          metadata: {
            type: 'FLIGHT_CHANGE',
            bookingId: String(booking._id),
            newFlightId: String(target.flight._id),
            userId: user.id,
          },
        });

        return {
          status: 'PAYMENT_REQUIRED' as const,
          bookingId: String(booking._id),
          newFlightId: String(target.flight._id),
          fareDifference: target.fareDifference,
          newTotalAmount: target.newTotalAmount,
          currency: target.currency,
          stripePaymentIntentId: intent.id,
          clientSecret: intent.client_secret,
        };
      }

      // Step 2: Verify the Stripe PaymentIntent actually succeeded for THIS change
      const intent = await stripe.paymentIntents.retrieve(
        dto.confirmPaymentIntentId,
      );
      if (
        intent.status !== 'succeeded' ||
        intent.metadata?.bookingId !== String(booking._id) ||
        intent.metadata?.newFlightId !== String(target.flight._id) ||
        intent.amount < amountInCents
      ) {
        throw new BadRequestException(
          'Fare difference payment has not succeeded or does not match this flight change',
        );
      }
    }

    // Atomically reserve seats on the new flight cabin
    const reserveResult = await this.flightModel.updateOne(
      {
        _id: target.flight._id,
        status: FlightStatus.SCHEDULED,
        cabins: {
          $elemMatch: {
            _id: target.cabinId,
            $expr: {
              $gte: [
                {
                  $subtract: [
                    '$seatCount',
                    { $add: ['$bookedSeats', '$heldSeats'] },
                  ],
                },
                target.seatedCount,
              ],
            },
          },
        },
      },
      {
        $inc: { 'cabins.$.bookedSeats': target.seatedCount },
        $set: { hasBooking: true },
      },
    );

    if (reserveResult.modifiedCount === 0) {
      // Fallback atomic check using MongoDB element filter if $expr inside $elemMatch isn't supported
      const fresh = await this.flightModel
        .findById(target.flight._id)
        .lean<Flight & { _id: Types.ObjectId }>();
      const freshCabin = fresh?.cabins.find((c) =>
        c._id.equals(target.cabinId),
      );
      if (
        !freshCabin ||
        freshCabin.seatCount - freshCabin.bookedSeats - freshCabin.heldSeats <
          target.seatedCount
      ) {
        throw new ConflictException(
          'Seats on the selected flight are no longer available',
        );
      }
      await this.flightModel.updateOne(
        {
          _id: target.flight._id,
          'cabins._id': target.cabinId,
          'cabins.bookedSeats': freshCabin.bookedSeats,
        },
        {
          $inc: { 'cabins.$.bookedSeats': target.seatedCount },
          $set: { hasBooking: true },
        },
      );
    }

    // Release booked seats on the old flight cabin (best-effort if legacy test flight)
    await this.flightModel.updateOne(
      {
        _id: booking.flightId,
        cabins: {
          $elemMatch: {
            cabinClass: booking.cabinClass,
            bookedSeats: { $gte: target.seatedCount },
          },
        },
      },
      { $inc: { 'cabins.$.bookedSeats': -target.seatedCount } },
    );

    // Case 2: Lower fare -> issue partial Stripe refund for the difference
    let refundDoc: RefundDocument | null = null;
    if (target.fareDifference < 0 && booking.paymentId) {
      const refundAmount =
        Math.round(Math.abs(target.fareDifference) * 100) / 100;
      const payment = await this.paymentModel.findById(booking.paymentId);
      if (payment && payment.status === PaymentStatus.SUCCEEDED) {
        refundDoc = await this.refundModel.create({
          userId: booking.userId,
          bookingId: booking._id,
          bookingType: BookingType.FLIGHT,
          paymentId: payment._id,
          stripePaymentIntentId: payment.stripePaymentIntentId,
          amount: refundAmount,
          currency: target.currency,
          refundPercentage: Math.min(
            100,
            Math.round((refundAmount / booking.totalAmount) * 100),
          ),
          status: RefundStatus.PENDING,
          reason: `Flight change lower-fare refund (${booking.flightNumber} -> ${target.flight.flightNumber})`,
        });

        try {
          const stripeRefund = await stripe.refunds.create({
            payment_intent: payment.stripePaymentIntentId,
            amount: Math.round(refundAmount * 100),
            reason: 'requested_by_customer',
            metadata: {
              type: 'FLIGHT_CHANGE_REFUND',
              bookingId: String(booking._id),
              refundId: String(refundDoc._id),
            },
          });
          refundDoc.stripeRefundId = stripeRefund.id;
          refundDoc.status =
            stripeRefund.status === 'succeeded'
              ? RefundStatus.REFUNDED
              : RefundStatus.PENDING;
          if (stripeRefund.status === 'succeeded') {
            refundDoc.processedAt = new Date();
          }
          await refundDoc.save();
        } catch (err: any) {
          this.logger.error(`Flight change refund failed: ${err?.message}`);
          refundDoc.status = RefundStatus.FAILED;
          refundDoc.failureReason = err?.message ?? 'Stripe refund failed';
          await refundDoc.save();
        }
      }
    }

    const oldFlightNumber = booking.flightNumber;

    // Update the confirmed booking to the new flight
    booking.flightId = target.flight._id;
    booking.airlineId = target.flight.airlineId;
    booking.airlineName = target.airlineName;
    booking.flightNumber = target.flight.flightNumber;
    booking.departureTime = new Date(target.flight.departureTime);
    booking.arrivalTime = new Date(target.flight.arrivalTime);
    booking.departureTimeZone = target.departureAirport.time_zone;
    booking.arrivalTimeZone = target.arrivalAirport.time_zone;
    booking.basePrice = target.newBasePrice;
    booking.totalAmount = target.newTotalAmount;
    booking.passengers = booking.passengers.map((p) => ({
      ...p,
      seatNumber: null,
    }));
    if (refundDoc) {
      booking.refundId = refundDoc._id as Types.ObjectId;
    }
    await booking.save();

    try {
      await this.notificationsService.notify(
        String(booking.userId),
        'FLIGHT_BOOKING_CHANGED',
        {
          bookingId: String(booking._id),
          bookingReference: booking.bookingReference,
          oldFlightNumber,
          newFlightNumber: booking.flightNumber,
          fareDifference: target.fareDifference,
          currency: target.currency,
        },
      );
    } catch (err: any) {
      this.logger.warn(`Change flight notification failed: ${err?.message}`);
    }

    return {
      status: 'CHANGED' as const,
      booking: booking.toObject(),
      fareDifference: target.fareDifference,
      currency: target.currency,
      refund: refundDoc ? refundDoc.toObject() : null,
    };
  }
}
