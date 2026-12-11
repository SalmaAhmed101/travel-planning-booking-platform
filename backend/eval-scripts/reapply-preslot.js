/**
 * Pre-Slot Re-Apply Script (Run 5-10 minutes BEFORE your 2:00 PM slot!)
 * Re-creates the 3 time-sensitive rows that expire:
 *   1. HOLD-F5 : Fresh 10-minute PENDING_PAYMENT hold on F5 (NW105)
 *   2. U4      : Fresh 15-minute login lockout on u4.locked@safarny.test
 *   3. S1      : Fresh U2 session with lastActivityAt backdated 45 mins ago (> 30 min idle)
 *
 * Make sure Backend (http://localhost:3000) is running before running this script!
 * Usage:
 *   cd backend
 *   node eval-scripts/reapply-preslot.js
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { Types } = mongoose;

const envText = fs.readFileSync(path.resolve(__dirname, '../../.env'), 'utf8');
const MONGODB_URI = envText
  .match(/^MONGODB_URI=(.+)$/m)[1]
  .trim()
  .replace(/^["']|["']$/g, '');

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;
  const now = new Date();

  // 1. Re-apply U4 15-minute lockout
  const lockUntil = new Date(now.getTime() + 15 * 60 * 1000);
  await db.collection('users').updateOne(
    { email: 'u4.locked@safarny.test' },
    { $set: { failedLoginAttempts: 5, lockoutUntil: lockUntil } }, // FIX: 5 failed logins + 15-min lock
  );
  console.log('[1/3] U4 locked until:', lockUntil.toISOString());

  // 2. Re-apply HOLD-F5 (fresh 10-minute Pending Payment hold on F5 / NW105)
  const f5 = await db.collection('flights').findOne({ flightNumber: 'NW105' });
  const u1 = await db.collection('users').findOne({ email: 'u1.eval@safarny.test' });
  if (!f5 || !u1) throw new Error('Run seed-eval.js first! Missing NW105 or U1.');

  // Clean up any previous HOLD-F5
  await db.collection('flightbookings').deleteMany({ 'passengers.passportNumber': 'HOLD-F5-SEED' });
  await db.collection('flightholds').deleteMany({ idempotencyKey: 'eval-HOLD-F5' });

  const econ = f5.cabins.find((c) => c.cabinClass === 'ECONOMY');
  const depAp = await db.collection('airports').findOne({ _id: f5.departureAirportId });
  const arrAp = await db.collection('airports').findOne({ _id: f5.arrivalAirportId });
  const holdId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  await db.collection('flightholds').insertOne({
    _id: holdId,
    userId: u1._id,
    idempotencyKey: 'eval-HOLD-F5',
    requestDigest: 'eval-HOLD-F5',
    legs: [{ flightId: f5._id, cabinId: econ._id, extraBaggage: [] }],
    seats: 1,
    expiresAt,
    status: 'HELD',
    createdAt: now,
    updatedAt: now,
  });

  await db.collection('flights').updateOne(
    { _id: f5._id, 'cabins._id': econ._id },
    { $set: { 'cabins.$.heldSeats': 1 } },
  );

  await db.collection('flightbookings').insertOne({
    _id: bookingId,
    userId: u1._id,
    airlineId: f5.airlineId,
    airlineName: 'Nile Wings Air',
    flightId: f5._id,
    returnFlightId: null,
    holdId: String(holdId),
    status: 'PENDING_PAYMENT',
    cabinClass: 'ECONOMY',
    tripType: 'ONE_WAY',
    flightNumber: f5.flightNumber,
    departureAirport: depAp?.iata_code || 'CAI',
    arrivalAirport: arrAp?.iata_code || 'CDG',
    departureTimeZone: depAp?.time_zone || 'Africa/Cairo',
    arrivalTimeZone: arrAp?.time_zone || 'Europe/Paris',
    departureTime: f5.departureTime,
    arrivalTime: f5.arrivalTime,
    returnDepartureTime: null,
    returnArrivalTime: null,
    passengers: [
      {
        firstName: 'Amira',
        lastName: 'Hold',
        type: 'ADULT',
        dateOfBirth: '1998-05-10',
        passportNumber: 'HOLD-F5-SEED',
        extraBags: 0,
        extraWeightKg: 0,
        seatNumber: null,
      },
    ],
    basePrice: econ.price,
    baggageFee: 0,
    totalAmount: econ.price,
    currency: 'EGP',
    holdExpiresAt: expiresAt,
    policiesAccepted: false,
    policiesAcceptedAt: null,
    acceptedPolicySnapshot: null,
    paymentId: null,
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
    expiredAt: null,
    cancellationReason: null,
    cancelledBy: null,
    refundId: null,
    createdAt: now,
    updatedAt: now,
  });
  console.log('[2/3] HOLD-F5 created! Expires at:', expiresAt.toISOString());
  console.log('      Checkout URL: http://localhost:3001/checkout/flight/' + bookingId);

  // 3. Re-apply S1 (U2 session backdated > 30 mins ago)
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'u2.eval@safarny.test', password: 'EvalPass123' }),
  });
  if (!loginRes.ok) {
    console.warn('[3/3] Could not log in U2 via http://localhost:3000 (make sure backend is running!).');
  } else {
    const cookies = loginRes.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const fortyFiveMinsAgo = new Date(now.getTime() - 45 * 60 * 1000);
    await db.collection('users').updateOne(
      { email: 'u2.eval@safarny.test' },
      { $set: { lastActivityAt: fortyFiveMinsAgo } },
    );
    console.log('[3/3] S1 ready! U2 lastActivityAt set to:', fortyFiveMinsAgo.toISOString());
    console.log('      Test inactive session refresh in PowerShell with:');
    console.log(`      curl.exe -i -X POST http://localhost:3000/api/auth/refresh -H "Cookie: ${cookies}"`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('RE-APPLY FAILED:', err);
  process.exit(1);
});
