import PDFDocument from 'pdfkit';
import { TimeUtil } from '../common/utils/time.util';
import type { FlightBooking } from './schemas/flight-booking.schema';

// FLT-23: Generate an electronic ticket PDF buffer for a confirmed/completed flight booking
export function buildFlightETicketPdf(
  booking: FlightBooking & { _id?: any },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    // Header
    doc
      .fontSize(20)
      .font('Helvetica-Bold')
      .text('TRAVEL PLANNING & BOOKING PLATFORM', { align: 'center' });
    doc
      .fontSize(13)
      .font('Helvetica')
      .text('ELECTRONIC FLIGHT TICKET (E-TICKET)', { align: 'center' });
    doc.moveDown(1.2);

    // Booking Reference Box
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(`Booking Reference: ${booking.bookingReference ?? 'N/A'}`);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`Booking ID: ${String(booking._id ?? '')}`)
      .text(`Status: ${booking.status}`)
      .text(
        `Issued At (UTC): ${(booking.confirmedAt ?? new Date()).toISOString()}`,
      );
    doc.moveDown(1);

    // Flight Details
    doc.fontSize(13).font('Helvetica-Bold').text('Flight Details');
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);

    const depTz = booking.departureTimeZone || 'UTC';
    const arrTz = booking.arrivalTimeZone || 'UTC';
    const depLocal = TimeUtil.formatInTimeZone(
      new Date(booking.departureTime),
      depTz,
    );
    const arrLocal = booking.arrivalTime
      ? TimeUtil.formatInTimeZone(new Date(booking.arrivalTime), arrTz)
      : 'N/A';

    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`Airline: ${booking.airlineName || String(booking.airlineId)}`)
      .text(`Flight Number: ${booking.flightNumber || 'N/A'}`)
      .text(`Trip Type: ${booking.tripType}`)
      .text(`Cabin Class: ${booking.cabinClass}`)
      .text(
        `Route: ${booking.departureAirport || 'N/A'} -> ${booking.arrivalAirport || 'N/A'}`,
      )
      .text(`Departure (${depTz}): ${depLocal}`)
      .text(`Arrival (${arrTz}): ${arrLocal}`);

    if (booking.returnDepartureTime) {
      doc.text(
        `Return Departure (UTC): ${new Date(booking.returnDepartureTime).toISOString()}`,
      );
    }
    doc.moveDown(1);

    // Passengers
    doc.fontSize(13).font('Helvetica-Bold').text('Passengers');
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);

    if (!booking.passengers || booking.passengers.length === 0) {
      doc.fontSize(10).font('Helvetica').text('No passenger details recorded.');
    } else {
      booking.passengers.forEach((p, idx) => {
        const extra =
          p.extraBags || p.extraWeightKg
            ? ` | Extra Baggage: ${p.extraBags ?? 0} bag(s), ${p.extraWeightKg ?? 0} kg`
            : '';
        const passport = p.passportNumber
          ? ` | Passport: ${p.passportNumber}`
          : '';
        const seat = p.seatNumber ? ` | Seat: ${p.seatNumber}` : '';
        doc
          .fontSize(10)
          .font('Helvetica')
          .text(
            `${idx + 1}. ${p.firstName} ${p.lastName} (${p.type})${passport}${seat}${extra}`,
          );
      });
    }
    doc.moveDown(1);

    // Payment Summary
    doc.fontSize(13).font('Helvetica-Bold').text('Fare Summary');
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(0.5);

    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`Base Fare: ${booking.basePrice.toFixed(2)} ${booking.currency}`)
      .text(`Baggage Fee: ${booking.baggageFee.toFixed(2)} ${booking.currency}`)
      .font('Helvetica-Bold')
      .text(
        `Total Paid: ${booking.totalAmount.toFixed(2)} ${booking.currency}`,
      );

    doc.moveDown(1.5);
    doc
      .fontSize(9)
      .font('Helvetica')
      .text(
        'Please present this electronic ticket along with a valid government-issued photo ID or passport at check-in.',
        { align: 'center' },
      );

    doc.end();
  });
}
