/**
 * Full Team Final Evaluation Seed Script (SP1_Final_Evaluation_Student_Pack.xlsx)
 * Updated for the official 8-row CMS reference datasets (CAI / DXB / LHR / CDG / FRA / JFK / RUH / HND).
 * Usage:
 *   cd backend
 *   node eval-scripts/seed-eval.js --date=2026-12-14
 *
 * - Uses official reference datasets already imported in MongoDB Atlas (never wipes REF collections).
 * - Creates real Stripe Test Mode PaymentIntents & Refunds in EGP.
 * - Generates IMG test files on Desktop\Eval_Test_Files and seeded images in backend\uploads.
 * - Writes Desktop\Eval_Credentials_And_IDs.txt for the evaluator.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Stripe = require('stripe');

const { Types } = mongoose;

// ------------------------- 1. Parse --date & .env -------------------------
const dateArg = process.argv.find((a) => a.startsWith('--date='));
const EVAL_DATE_STR = dateArg ? dateArg.split('=')[1].trim() : '2026-12-14';
if (!/^\d{4}-\d{2}-\d{2}$/.test(EVAL_DATE_STR)) {
  console.error('Invalid --date format. Use YYYY-MM-DD (e.g. --date=2026-12-14)');
  process.exit(1);
}

const rootEnvPath = path.resolve(__dirname, '../../.env');
const backendEnvPath = path.resolve(__dirname, '../.env');
const envChunks = [];
if (fs.existsSync(rootEnvPath)) envChunks.push(fs.readFileSync(rootEnvPath, 'utf8'));
if (fs.existsSync(backendEnvPath)) envChunks.push(fs.readFileSync(backendEnvPath, 'utf8'));

if (envChunks.length === 0) {
  console.error('Missing .env file at:', rootEnvPath, 'or', backendEnvPath);
  process.exit(1);
}
const envText = envChunks.join('\n');

function getEnv(key, fallback = '') {
  const matches = [...envText.matchAll(new RegExp(`^${key}=(.+)$`, 'gm'))];
  if (matches.length === 0) return fallback;
  return matches[matches.length - 1][1].trim().replace(/^["']|["']$/g, '');
}

const MONGODB_URI = getEnv('MONGODB_URI');
const STRIPE_SECRET_KEY = getEnv('STRIPE_SECRET_KEY');
const ADMIN_EMAIL = getEnv('ADMIN_EMAIL', 'admin@travelplatform.com').toLowerCase();
const ADMIN_PASSWORD = getEnv('ADMIN_PASSWORD', 'Admin@123456');
const ADMIN_NAME = getEnv('ADMIN_NAME', 'System Administrator');
const PUBLIC_BASE_URL = getEnv('PUBLIC_BASE_URL', 'http://localhost:3000').replace(/\/$/, '');
const PLATFORM_CURRENCY = getEnv('PLATFORM_CURRENCY', 'EGP').toUpperCase();

if (!MONGODB_URI || !STRIPE_SECRET_KEY) {
  console.error('MONGODB_URI and STRIPE_SECRET_KEY must be set in .env');
  process.exit(1);
}
if (PLATFORM_CURRENCY !== 'EGP') {
  console.warn(
    `WARNING: PLATFORM_CURRENCY in .env is "${PLATFORM_CURRENCY}". The TA pack requires "EGP"!`,
  );
}

const stripe = new Stripe(STRIPE_SECRET_KEY);

// ------------------------- Date Helpers (relative to D) -------------------------
function addDaysStr(days) {
  const [y, m, d] = EVAL_DATE_STR.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
function utcDate(daysOffset, hh = 14, mm = 0, ss = 0) {
  const [y, m, d] = EVAL_DATE_STR.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + daysOffset, hh, mm, ss));
}
function nightsBetween(checkInStr, checkOutStr) {
  const list = [];
  let cur = new Date(`${checkInStr}T00:00:00Z`);
  const end = new Date(`${checkOutStr}T00:00:00Z`);
  while (cur < end) {
    list.push(cur.toISOString().slice(0, 10));
    cur = new Date(cur.getTime() + 86400000);
  }
  return list;
}

// ------------------------- Minimal Valid Media Files -------------------------
// Valid 64x64 PNG and JPEG that browsers can display cleanly
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAA6ElEQVR42u2ZwRHCMAwEw43roARq4c2bciiBIqiFivgTYLAlS/Z49U18d2vrocSH4+W2zVzaJi8AAAAAAAAAAACAlQFKD9Hn9fHt0el+HhfgR+79O14kJSz6xyV2DKWkd1nrA2BPYFRQbnq7jtLTG9U0QnqLpgZJ36yscdK36S82C/Xe/gYXptGJAGL6p9aLFgIAAAAAAODPcv8j4uJFC80FENNFVS7rtVDvQ6jVV4BHV2WFOXXSVLCfu5pSXB11lOjtoqDc/bPzF8ceqPrqH+uG5i3TrHdkKXMr0ygAAAAAAAAAALAywAuZaU2qCI9fJwAAAABJRU5ErkJggg==',
  'base64',
);
const TINY_JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK9w8QKKKv2uhapeJvgs5CuAQzYQEHoRnGfwrOpVhTV5ySXnoVGEpu0VcoUVpT+HdXt0DvYyEE4/dkOfyUk1m0U61Oqr05J+juOdOcHaSsFFFFaEBRRV/QrVbzWrWB8bS+5gVyCFG7GPfGPxrOrUVOEpvZK/3FQi5yUV1Oj8N+G/s+y/v0/fdYomH3Pc+/t2+vTqKKK/NsViqmKqOpUf8AwD7ChQhRhyQCsHxF4dXU0NzbALdqPoJR6H39D+B9t6ipw+IqYeoqlN2aHVpQqwcJrQ8mdGjdkdSrKcMpGCD6Ulbfi21W21x2TAE6CTAXGDyD9ckZ/GsSv0jD1lXoxqLqrnyFWm6dRwfQK0vDs62+v2juCQX2cerAqP1NZtFXWpqrTlTfVNfeKnPkmpLoetUVg+HfES6mgtrkhbtR9BKPUe/qPxHtvV+aYjD1MPUdOorNH2FKrCrBTg9AoorK13XYdHgwMSXLj93H6f7R9v5/mRNGjOtNU6au2VUqRpxcpOyRy/jGdZdc2KCDDEqNnueW4/BhWFT5pXnmeaRtzyMWY4xknk0yv0nDUfYUY0uyPj61T2lSU+4UUUV0GQqO0bq6MVZTlWBwQfWtq18W6rbJsZ47gYAHmrkjHuME/jmsSisK2Ho11apFP1NKdWpTd4Oxuz+MdVlQKnkwHOd0aZJ9vmJFYss0s8hkmkeR26s7Ek/iaZRSo4ajQ/hRSHUrVKnxyuFFFFdBkf/Z',
  'base64',
);
const TINY_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
  'utf8',
);

const UPLOAD_ROOT = path.join(__dirname, '..', getEnv('UPLOAD_DIR', 'uploads'));

function saveUpload(folder) {
  const dir = path.join(UPLOAD_ROOT, folder);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${crypto.randomUUID()}.png`;
  fs.writeFileSync(path.join(dir, filename), TINY_PNG);
  return { filename, url: `${PUBLIC_BASE_URL}/uploads/${folder}/${filename}` };
}

function generateMediaFiles() {
  const desktopTestDir = path.join(os.homedir(), 'Desktop', 'Eval_Test_Files');
  fs.mkdirSync(desktopTestDir, { recursive: true });
  fs.writeFileSync(path.join(desktopTestDir, 'valid.jpg'), TINY_JPG);
  fs.writeFileSync(path.join(desktopTestDir, 'valid.png'), TINY_PNG);
  fs.writeFileSync(path.join(desktopTestDir, 'doc.pdf'), TINY_PDF);
  // > 5 MB JPEG (5.2 MB)
  const bigBuf = Buffer.concat([TINY_JPG, Buffer.alloc(5.2 * 1024 * 1024, 0x00)]);
  fs.writeFileSync(path.join(desktopTestDir, 'big.jpg'), bigBuf);
  for (let i = 1; i <= 6; i++) {
    fs.writeFileSync(path.join(desktopTestDir, `img${i}.png`), TINY_PNG);
  }
  fs.writeFileSync(path.join(desktopTestDir, 'airline-logo.png'), TINY_PNG);
  fs.writeFileSync(path.join(desktopTestDir, 'al3-logo.png'), TINY_PNG);
  fs.writeFileSync(path.join(desktopTestDir, 'h3-photo.png'), TINY_PNG);

  return { desktopTestDir };
}

// ------------------------- Real Stripe Helpers (EGP) -------------------------
async function createRealSucceededPI(amountEgp, metadata) {
  const minor = Math.round(amountEgp * 100);
  const pi = await stripe.paymentIntents.create({
    amount: minor,
    currency: 'egp',
    payment_method: 'pm_card_visa',
    confirm: true,
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
    description: `Eval seed: ${metadata.seedId || ''}`,
    metadata,
  });
  return {
    piId: pi.id,
    chargeId: typeof pi.latest_charge === 'string' ? pi.latest_charge : null,
    amountInMinorUnits: minor,
  };
}

async function createRealRefund(piId, amountEgp) {
  const refund = await stripe.refunds.create({
    payment_intent: piId,
    amount: Math.round(amountEgp * 100),
    reason: 'requested_by_customer',
  });
  return refund.id;
}

async function createRealCanceledPI(amountEgp, metadata) {
  const minor = Math.round(amountEgp * 100);
  const pi = await stripe.paymentIntents.create({
    amount: minor,
    currency: 'egp',
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
    description: `Eval seed expired: ${metadata.seedId || ''}`,
    metadata,
  });
  await stripe.paymentIntents.cancel(pi.id);
  return { piId: pi.id, amountInMinorUnits: minor };
}

// ------------------------- Main Seeder -------------------------
async function main() {
  console.log(`\n=== Seeding Evaluation Data for D = ${EVAL_DATE_STR} (Currency: EGP) ===\n`);
  const { desktopTestDir } = generateMediaFiles();
  const media = {
    al1Logo: saveUpload('airlines'),
    h1Photos: [saveUpload('hotels'), saveUpload('hotels'), saveUpload('hotels')],
    h4Photo: saveUpload('hotels'),
    i2Act: saveUpload('activities'),
    p1Img: saveUpload('posts'),
    p2Imgs: [saveUpload('posts'), saveUpload('posts')],
  };

  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;

  // 1. Verify Official Reference Datasets (REF — 8-row CMS datasets)
  const airports = await db.collection('airports').find().toArray();
  const cities = await db.collection('cities').find().toArray();
  const countries = await db.collection('countries').find().toArray();

  const findAirport = (iata) =>
    airports.find((a) => String(a.iata_code || '').toUpperCase() === iata);
  const findCity = (keyword) =>
    cities.find(
      (c) =>
        String(c.city_id || '').toLowerCase() === keyword ||
        String(c.name || '').toLowerCase().includes(keyword),
    );

  const apCAI = findAirport('CAI');
  const apDXB = findAirport('DXB');
  const apLHR = findAirport('LHR') || airports.find((a) => a.time_zone !== apCAI?.time_zone);
  const apCDG = findAirport('CDG') || apLHR;
  const apFRA = findAirport('FRA') || apLHR;
  const apJFK = findAirport('JFK') || apLHR;
  const apRUH = findAirport('RUH') || apDXB;
  const apHND = findAirport('HND') || apJFK;

  const cityCairo = findCity('cairo');
  const cityDubai = findCity('dubai');
  const countryEG = countries.find((c) => String(c.code || '').toUpperCase() === 'EG');

  if (!apCAI || !apDXB || !cityCairo || !cityDubai || !countryEG) {
    console.error('\n[STOPPED] Missing official reference dataset rows in MongoDB!');
    console.error({
      CAI: Boolean(apCAI),
      DXB: Boolean(apDXB),
      cairo: Boolean(cityCairo),
      dubai: Boolean(cityDubai),
      EG: Boolean(countryEG),
    });
    console.error(
      'Ensure the official CMS datasets are imported into MongoDB Atlas (restart the backend once if empty) and re-run this script.',
    );
    process.exit(1);
  }

  console.log('REF OK:', {
    CAI: apCAI.iata_code,
    DXB: apDXB.iata_code,
    CairoCityId: cityCairo.city_id,
    DubaiCityId: cityDubai.city_id,
    TZFlightAirports: `${apCAI.iata_code} (${apCAI.time_zone}) -> ${apJFK.iata_code} (${apJFK.time_zone})`,
  });

  // 2. Wipe Operational Collections ONLY (NEVER touch countries/cities/airports/attractions)
  const operationalCollections = [
    'users',
    'airlines',
    'flights',
    'flightholds',
    'flightbookings',
    'hotels',
    'rooms',
    'roomnights',
    'hotelbookings',
    'providerpolicies',
    'payments',
    'refunds',
    'itineraries',
    'activities',
    'budgetentries',
    'transportcosts',
    'itinerary_booking_links',
    'posts',
    'comments',
    'postlikes',
    'reviews',
    'reports',
    'notifications',
    'auditlogs',
    'exchange_rate_snapshots',
    'favourites',
  ];
  for (const col of operationalCollections) {
    try {
      await db.collection(col).deleteMany({});
    } catch {
      // ignore if collection doesn't exist yet
    }
  }
  console.log('Cleared operational collections (kept REF datasets untouched).');

  const now = new Date();
  const evalPassHash = await bcrypt.hash('EvalPass123', 10);
  const adminPassHash = await bcrypt.hash(ADMIN_PASSWORD, 10);

  // 3. Seed Airlines (AL1, AL2, AL4) & Hotels (H1, H2, H4) first so Moderators can link to them
  const AL1_id = new Types.ObjectId();
  const AL2_id = new Types.ObjectId();
  const AL4_id = new Types.ObjectId();

  await db.collection('airlines').insertMany([
    {
      _id: AL1_id,
      name: 'Nile Wings Air',
      code: 'NW',
      logoFilename: media.al1Logo.filename,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: AL2_id,
      name: 'Red Sea Air',
      code: 'RS',
      logoFilename: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: AL4_id,
      name: 'Delta Sky Air',
      code: 'DS',
      logoFilename: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  const H1_id = new Types.ObjectId();
  const H2_id = new Types.ObjectId();
  const H4_id = new Types.ObjectId();

  await db.collection('hotels').insertMany([
    {
      _id: H1_id,
      name: 'Cairo Grand Nile Hotel',
      address: '12 Corniche El Nil, Garden City, Cairo',
      city_id: cityCairo.city_id,
      country_code: 'EG',
      description: 'Luxury 5-star riverside hotel in central Cairo with Nile views.',
      photos: media.h1Photos.map((p) => p.url),
      starClass: 5,
      amenities: ['WiFi', 'Pool', 'Spa', 'Breakfast', 'Airport Shuttle'],
      isActive: true,
      averageRating: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: H2_id,
      name: 'Zamalek Boutique Stay',
      address: '44 26th of July Corridor, Zamalek, Cairo',
      city_id: cityCairo.city_id,
      country_code: 'EG',
      description: 'Quiet modern boutique hotel in Zamalek.',
      photos: [],
      starClass: 4,
      amenities: ['WiFi', 'Breakfast'],
      isActive: true,
      averageRating: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: H4_id,
      name: 'Dubai Marina Resort',
      address: '88 Marina Walk, Dubai',
      city_id: cityDubai.city_id,
      country_code: 'AE',
      description: 'Waterfront resort in Dubai Marina.',
      photos: [media.h4Photo.url],
      starClass: 5,
      amenities: ['WiFi', 'Pool', 'Restaurant'],
      isActive: true,
      averageRating: 0,
      ratingCount: 0,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // 4. Seed Accounts (A1, U1-U7, U8-U17, M1-M5)
  const mkUser = (overrides) => ({
    _id: new Types.ObjectId(),
    password: evalPassHash,
    phone: '+201000000000',
    preferredCurrency: 'EGP',
    role: 'REGISTERED_USER',
    accountStatus: 'ACTIVE',
    termsAcceptedAt: now,
    failedLoginAttempts: 0,
    lockoutUntil: null,
    mustChangePassword: false,
    refreshTokenHash: null,
    lastActivityAt: now,
    lastLoginAt: now,
    providerType: null,
    providerId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });

  const A1 = mkUser({ email: ADMIN_EMAIL, fullName: ADMIN_NAME, password: adminPassHash, role: 'ADMIN' });
  const U1 = mkUser({ email: 'u1.eval@safarny.test', fullName: 'Amira Hassan (U1)' });
  const U2 = mkUser({ email: 'u2.eval@safarny.test', fullName: 'Karim Nabil (U2)' });
  const U3 = mkUser({ email: 'u3.suspended@safarny.test', fullName: 'Tarek Adel (U3)', accountStatus: 'SUSPENDED' });
  const U4 = mkUser({
    email: 'u4.locked@safarny.test',
    fullName: 'Nadia Samir (U4)',
    failedLoginAttempts: 5,
    lockoutUntil: new Date(Date.now() + 15 * 60 * 1000),
  });
  const U5 = mkUser({ email: 'u5.disposable@safarny.test', fullName: 'Omar Sherif (U5)' });
  const U6 = mkUser({ email: 'u6.suspendme@safarny.test', fullName: 'Salma Fathy (U6)' });
  const U7 = mkUser({ email: 'u7.resetme@safarny.test', fullName: 'Youssef Magdy (U7)' });

  const M1 = mkUser({ email: 'm1.al1@safarny.test', fullName: 'AL1 Airline Mod (M1)', role: 'AIRLINE_MODERATOR', providerType: 'airline', providerId: AL1_id });
  const M2 = mkUser({ email: 'm2.al2@safarny.test', fullName: 'AL2 Airline Mod (M2)', role: 'AIRLINE_MODERATOR', providerType: 'airline', providerId: AL2_id });
  const M3 = mkUser({ email: 'm3.h1@safarny.test', fullName: 'H1 Hotel Mod (M3)', role: 'HOTEL_MODERATOR', providerType: 'hotel', providerId: H1_id });
  const M4 = mkUser({ email: 'm4.h2@safarny.test', fullName: 'H2 Hotel Mod (M4)', role: 'HOTEL_MODERATOR', providerType: 'hotel', providerId: H2_id });
  const M5 = mkUser({ email: 'm5.al4@safarny.test', fullName: 'AL4 Airline Mod (M5)', role: 'AIRLINE_MODERATOR', providerType: 'airline', providerId: AL4_id });

  const extraUsers = [];
  for (let i = 8; i <= 17; i++) {
    extraUsers.push(mkUser({ email: `u${i}.traveler@safarny.test`, fullName: `Traveler ${i}` }));
  }

  await db.collection('users').insertMany([A1, U1, U2, U3, U4, U5, U6, U7, M1, M2, M3, M4, M5, ...extraUsers]);
  console.log('Seeded 23 users (A1, U1-U7, U8-U17, M1-M5).');

  // 5. Seed Provider Policies (AL1, AL2, AL4, H1, H2, H4)
  const al1Tiers = [
    { minDaysBefore: 7, refundPercentage: 100, description: 'Full refund 7+ days before departure' },
    { minDaysBefore: 3, refundPercentage: 50, description: '50% refund 3 to 6 days before departure' },
    { minDaysBefore: 1, refundPercentage: 20, description: '20% refund 1 to 2 days before departure' },
    { minDaysBefore: 0, refundPercentage: 0, description: 'Non-refundable under 24 hours' },
  ];
  const h1Tiers = [
    { minDaysBefore: 7, refundPercentage: 100, description: 'Full refund 7+ days before check-in' },
    { minDaysBefore: 3, refundPercentage: 50, description: '50% refund 3 to 6 days before check-in' },
    { minDaysBefore: 1, refundPercentage: 20, description: '20% refund 1 to 2 days before check-in' },
    { minDaysBefore: 0, refundPercentage: 0, description: 'Non-refundable under 24 hours' },
  ];

  await db.collection('providerpolicies').insertMany([
    {
      providerType: 'airline',
      providerId: AL1_id,
      baggagePolicy: {
        extraBagFee: 200,
        extraKgFee: 50,
        maxExtraBags: 2,
        maxExtraWeightKg: 23,
        currency: 'EGP',
        notes: 'Max 2 extra bags per passenger at 200 EGP each.',
      },
      checkInTime: null,
      checkOutTime: null,
      hotelNotes: '',
      cancellationTiers: al1Tiers,
      cancellationNotes: 'Tiered refunds issued automatically to the original Stripe card.',
      updatedBy: M1._id,
      createdAt: now,
      updatedAt: now,
    },
    {
      providerType: 'airline',
      providerId: AL2_id,
      baggagePolicy: { extraBagFee: 250, extraKgFee: 50, maxExtraBags: 2, maxExtraWeightKg: 23, currency: 'EGP', notes: '' },
      checkInTime: null,
      checkOutTime: null,
      hotelNotes: '',
      cancellationTiers: al1Tiers,
      cancellationNotes: '',
      updatedBy: M2._id,
      createdAt: now,
      updatedAt: now,
    },
    {
      providerType: 'airline',
      providerId: AL4_id,
      baggagePolicy: { extraBagFee: 200, extraKgFee: 40, maxExtraBags: 2, maxExtraWeightKg: 23, currency: 'EGP', notes: '' },
      checkInTime: null,
      checkOutTime: null,
      hotelNotes: '',
      cancellationTiers: al1Tiers,
      cancellationNotes: '',
      updatedBy: M5._id,
      createdAt: now,
      updatedAt: now,
    },
    {
      providerType: 'hotel',
      providerId: H1_id,
      baggagePolicy: null,
      checkInTime: '14:00',
      checkOutTime: '12:00',
      hotelNotes: 'Standard check-in 14:00, check-out 12:00.',
      cancellationTiers: h1Tiers,
      cancellationNotes: 'Full-reservation tiered cancellation.',
      updatedBy: M3._id,
      createdAt: now,
      updatedAt: now,
    },
    {
      providerType: 'hotel',
      providerId: H2_id,
      baggagePolicy: null,
      checkInTime: '14:00',
      checkOutTime: '12:00',
      hotelNotes: '',
      cancellationTiers: h1Tiers,
      cancellationNotes: '',
      updatedBy: M4._id,
      createdAt: now,
      updatedAt: now,
    },
    {
      providerType: 'hotel',
      providerId: H4_id,
      baggagePolicy: null,
      checkInTime: '14:00',
      checkOutTime: '12:00',
      hotelNotes: '',
      cancellationTiers: h1Tiers,
      cancellationNotes: '',
      updatedBy: A1._id,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // 6. Seed Flights (F1-F11 + BON-CHG-UP + BON-CHG-DOWN)
  function mkFlight({ number, airlineId, dep, arr, dayOffset, depHourUtc = 14, durHours = 2, status = 'SCHEDULED', econSeats = 20, econPrice = 1000, busSeats = 10, busPrice = 2000, econBooked = 0, hasBooking = false }) {
    const depTime = utcDate(dayOffset, depHourUtc, 0, 0);
    const arrTime = new Date(depTime.getTime() + durHours * 3600000);
    const econId = new Types.ObjectId();
    const busId = new Types.ObjectId();
    const cabins = [
      { _id: econId, cabinClass: 'ECONOMY', seatCount: econSeats, price: econPrice, currency: 'EGP', freeBaggageCount: 1, maxBagWeightKg: 23, bookedSeats: econBooked, heldSeats: 0 },
    ];
    if (busSeats > 0) {
      cabins.push({ _id: busId, cabinClass: 'BUSINESS', seatCount: busSeats, price: busPrice, currency: 'EGP', freeBaggageCount: 2, maxBagWeightKg: 32, bookedSeats: 0, heldSeats: 0 });
    }
    return {
      _id: new Types.ObjectId(),
      flightNumber: number,
      airlineId,
      departureAirportId: dep._id,
      arrivalAirportId: arr._id,
      departureTime: depTime,
      arrivalTime: arrTime,
      departureLocalDate: addDaysStr(dayOffset),
      status,
      cabins,
      seatAssignments: [],
      hasBooking,
      createdAt: now,
      updatedAt: now,
      _meta: { dep, arr, econId, busId },
    };
  }

  const F1 = mkFlight({ number: 'NW101', airlineId: AL1_id, dep: apCAI, arr: apDXB, dayOffset: 5, depHourUtc: 8, durHours: 3.5, econSeats: 20, econPrice: 1000, busSeats: 10, busPrice: 2000 });
  const F2 = mkFlight({ number: 'NW102', airlineId: AL1_id, dep: apDXB, arr: apCAI, dayOffset: 9, depHourUtc: 15, durHours: 3.5, econSeats: 20, econPrice: 1000, busSeats: 10, busPrice: 2000 });
  const F3 = mkFlight({ number: 'NW103', airlineId: AL1_id, dep: apCAI, arr: apCDG, dayOffset: 6, depHourUtc: 10, durHours: 4.5, econSeats: 1, econPrice: 1200, busSeats: 0 });
  const F4 = mkFlight({ number: 'NW104', airlineId: AL1_id, dep: apCAI, arr: apLHR, dayOffset: 5, depHourUtc: 16, durHours: 5, econSeats: 20, econPrice: 1000, busSeats: 10, busPrice: 2000, econBooked: 2, hasBooking: true });
  const F5 = mkFlight({ number: 'NW105', airlineId: AL1_id, dep: apCAI, arr: apCDG, dayOffset: 7, depHourUtc: 12, durHours: 4.5, econSeats: 20, econPrice: 1000, busSeats: 10, busPrice: 2000, econBooked: 1, hasBooking: true });
  const F6 = mkFlight({ number: 'NW106', airlineId: AL1_id, dep: apCAI, arr: apFRA, dayOffset: -10, depHourUtc: 9, durHours: 4, status: 'DEPARTED', econSeats: 20, econPrice: 1000, econBooked: 1, hasBooking: true });
  const F7 = mkFlight({ number: 'NW107', airlineId: AL1_id, dep: apCAI, arr: apJFK, dayOffset: 10, depHourUtc: 10, durHours: 11, econSeats: 30, econPrice: 4500, busSeats: 10, busPrice: 9000 });
  const F8 = mkFlight({ number: 'RS201', airlineId: AL2_id, dep: apCAI, arr: apFRA, dayOffset: 6, depHourUtc: 13, durHours: 4, econSeats: 20, econPrice: 1300 });
  const F9 = mkFlight({ number: 'DS401', airlineId: AL4_id, dep: apCAI, arr: apRUH, dayOffset: 6, depHourUtc: 11, durHours: 2.5, econSeats: 20, econPrice: 1100, econBooked: 1, hasBooking: true });
  const F10 = mkFlight({ number: 'RS210', airlineId: AL2_id, dep: apLHR, arr: apCAI, dayOffset: 5, depHourUtc: 9, durHours: 5, econSeats: 20, econPrice: 2500 });
  const F11 = mkFlight({ number: 'RS211', airlineId: AL2_id, dep: apCAI, arr: apLHR, dayOffset: 8, depHourUtc: 14, durHours: 5, econSeats: 20, econPrice: 2500 });
  // Bonus FLT-27 (BON-CHG): Same route & cabin as F4 (CAI -> LHR) with higher & lower fares
  const F_BON_UP = mkFlight({ number: 'NW191', airlineId: AL1_id, dep: apCAI, arr: apLHR, dayOffset: 6, depHourUtc: 14, durHours: 5, econSeats: 20, econPrice: 1300, busSeats: 10, busPrice: 2400 });
  const F_BON_DOWN = mkFlight({ number: 'NW192', airlineId: AL1_id, dep: apCAI, arr: apLHR, dayOffset: 7, depHourUtc: 14, durHours: 5, econSeats: 20, econPrice: 800, busSeats: 10, busPrice: 1800 });

  const allFlights = [F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F_BON_UP, F_BON_DOWN];
  await db.collection('flights').insertMany(allFlights.map(({ _meta, ...doc }) => doc));
  console.log('Seeded 13 flights (F1-F11 + 2 BON-CHG alternative flights).');

  // 7. Seed Flight Bookings (FB1-FB7) with REAL Stripe Test PaymentIntents & Refunds!
  console.log('Creating real Stripe Test Mode PaymentIntents & Refunds for Flight Bookings...');

  async function seedConfirmedFlightBooking({ seedId, refCode, user, flight, airlineId, airlineName, amount, status = 'CONFIRMED', cancelled = false, refundPct = 100 }) {
    const bookingId = new Types.ObjectId();
    const holdId = new Types.ObjectId();
    const pi = await createRealSucceededPI(amount, { seedId, bookingId: String(bookingId), bookingType: 'FLIGHT' });
    const paymentId = new Types.ObjectId();

    await db.collection('payments').insertOne({
      _id: paymentId,
      userId: user._id,
      bookingId,
      bookingType: 'FLIGHT',
      amount,
      amountInMinorUnits: pi.amountInMinorUnits,
      currency: 'EGP',
      stripePaymentIntentId: pi.piId,
      stripeChargeId: pi.chargeId,
      status: 'SUCCEEDED',
      attempts: 1,
      failureReason: null,
      paidAt: now,
      createdAt: now,
      updatedAt: now,
    });

    let refundId = null;
    if (cancelled) {
      const refAmt = Math.round(amount * (refundPct / 100) * 100) / 100;
      const stripeRefundId = await createRealRefund(pi.piId, refAmt);
      refundId = new Types.ObjectId();
      await db.collection('refunds').insertOne({
        _id: refundId,
        userId: user._id,
        bookingId,
        bookingType: 'FLIGHT',
        paymentId,
        stripePaymentIntentId: pi.piId,
        stripeRefundId,
        amount: refAmt,
        currency: 'EGP',
        refundPercentage: refundPct,
        status: 'REFUNDED',
        reason: 'User cancelled (eval seed history)',
        failureReason: null,
        processedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    await db.collection('flightholds').insertOne({
      _id: holdId,
      userId: user._id,
      idempotencyKey: `eval-${seedId}`,
      requestDigest: `eval-${seedId}`,
      legs: [{ flightId: flight._id, cabinId: flight._meta.econId, extraBaggage: [] }],
      seats: 1,
      expiresAt: new Date(Date.now() + 600000),
      status: cancelled ? 'RELEASED' : 'BOOKED',
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('flightbookings').insertOne({
      _id: bookingId,
      userId: user._id,
      airlineId,
      airlineName,
      flightId: flight._id,
      returnFlightId: null,
      holdId: String(holdId),
      bookingReference: refCode,
      status: cancelled ? 'CANCELLED' : status,
      cabinClass: 'ECONOMY',
      tripType: 'ONE_WAY',
      flightNumber: flight.flightNumber,
      departureAirport: flight._meta.dep.iata_code,
      arrivalAirport: flight._meta.arr.iata_code,
      departureTimeZone: flight._meta.dep.time_zone,
      arrivalTimeZone: flight._meta.arr.time_zone,
      departureTime: flight.departureTime,
      arrivalTime: flight.arrivalTime,
      returnDepartureTime: null,
      returnArrivalTime: null,
      passengers: [
        {
          firstName: user.fullName.split(' ')[0],
          lastName: 'Traveler',
          type: 'ADULT',
          dateOfBirth: '1998-05-10',
          passportNumber: `A${seedId}99881`,
          extraBags: 0,
          extraWeightKg: 0,
          seatNumber: null,
        },
      ],
      basePrice: amount,
      baggageFee: 0,
      totalAmount: amount,
      currency: 'EGP',
      holdExpiresAt: null,
      policiesAccepted: true,
      policiesAcceptedAt: now,
      acceptedPolicySnapshot: { cancellationTiers: al1Tiers },
      paymentId,
      confirmedAt: now,
      completedAt: status === 'COMPLETED' ? flight.arrivalTime : null,
      cancelledAt: cancelled ? now : null,
      expiredAt: null,
      cancellationReason: cancelled ? 'Changed travel plans' : null,
      cancelledBy: cancelled ? 'USER' : null,
      refundId,
      createdAt: now,
      updatedAt: now,
    });

    return bookingId;
  }

  const FB1_id = await seedConfirmedFlightBooking({ seedId: 'FB1', refCode: 'FLT-EV001', user: U1, flight: F4, airlineId: AL1_id, airlineName: 'Nile Wings Air', amount: 1000 });
  const FB2_id = await seedConfirmedFlightBooking({ seedId: 'FB2', refCode: 'FLT-EV002', user: U1, flight: F5, airlineId: AL1_id, airlineName: 'Nile Wings Air', amount: 1000, cancelled: true, refundPct: 100 });
  const FB3_id = await seedConfirmedFlightBooking({ seedId: 'FB3', refCode: 'FLT-EV003', user: U2, flight: F4, airlineId: AL1_id, airlineName: 'Nile Wings Air', amount: 1000 });
  const FB4_id = await seedConfirmedFlightBooking({ seedId: 'FB4', refCode: 'FLT-EV004', user: U6, flight: F9, airlineId: AL4_id, airlineName: 'Delta Sky Air', amount: 1100 });
  const FB5_id = await seedConfirmedFlightBooking({ seedId: 'FB5', refCode: 'FLT-EV005', user: U2, flight: F5, airlineId: AL1_id, airlineName: 'Nile Wings Air', amount: 1000 });
  const FB6_id = await seedConfirmedFlightBooking({ seedId: 'FB6', refCode: 'FLT-EV006', user: U1, flight: F6, airlineId: AL1_id, airlineName: 'Nile Wings Air', amount: 1000, status: 'COMPLETED' });

  // FB7: Expired flight booking (U2, hold > 10 mins old, seats released, PaymentIntent CANCELED in Stripe)
  const FB7_id = new Types.ObjectId();
  const fb7HoldId = new Types.ObjectId();
  const fb7PaymentId = new Types.ObjectId();
  const fb7Pi = await createRealCanceledPI(1000, { seedId: 'FB7', bookingId: String(FB7_id), bookingType: 'FLIGHT' });
  const pastHold = new Date(Date.now() - 25 * 60 * 1000);
  await db.collection('payments').insertOne({
    _id: fb7PaymentId,
    userId: U2._id,
    bookingId: FB7_id,
    bookingType: 'FLIGHT',
    amount: 1000,
    amountInMinorUnits: fb7Pi.amountInMinorUnits,
    currency: 'EGP',
    stripePaymentIntentId: fb7Pi.piId,
    stripeChargeId: null,
    status: 'CANCELED',
    attempts: 1,
    failureReason: 'Hold expired after 10 minutes',
    paidAt: null,
    createdAt: pastHold,
    updatedAt: now,
  });
  await db.collection('flightholds').insertOne({
    _id: fb7HoldId,
    userId: U2._id,
    idempotencyKey: 'eval-FB7',
    requestDigest: 'eval-FB7',
    legs: [{ flightId: F5._id, cabinId: F5._meta.econId, extraBaggage: [] }],
    seats: 1,
    expiresAt: pastHold,
    status: 'RELEASED',
    createdAt: pastHold,
    updatedAt: now,
  });
  await db.collection('flightbookings').insertOne({
    _id: FB7_id,
    userId: U2._id,
    airlineId: AL1_id,
    airlineName: 'Nile Wings Air',
    flightId: F5._id,
    returnFlightId: null,
    holdId: String(fb7HoldId),
    status: 'EXPIRED',
    cabinClass: 'ECONOMY',
    tripType: 'ONE_WAY',
    flightNumber: F5.flightNumber,
    departureAirport: F5._meta.dep.iata_code,
    arrivalAirport: F5._meta.arr.iata_code,
    departureTimeZone: F5._meta.dep.time_zone,
    arrivalTimeZone: F5._meta.arr.time_zone,
    departureTime: F5.departureTime,
    arrivalTime: F5.arrivalTime,
    returnDepartureTime: null,
    returnArrivalTime: null,
    passengers: [{ firstName: 'Karim', lastName: 'Traveler', type: 'ADULT', dateOfBirth: '1997-03-12', passportNumber: 'AFB7001', extraBags: 0, extraWeightKg: 0, seatNumber: null }],
    basePrice: 1000,
    baggageFee: 0,
    totalAmount: 1000,
    currency: 'EGP',
    holdExpiresAt: pastHold,
    policiesAccepted: true,
    policiesAcceptedAt: pastHold,
    acceptedPolicySnapshot: { cancellationTiers: al1Tiers },
    paymentId: fb7PaymentId,
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
    expiredAt: pastHold,
    cancellationReason: null,
    cancelledBy: null,
    refundId: null,
    createdAt: pastHold,
    updatedAt: now,
  });
  console.log('Seeded FB1-FB7 with real Stripe PaymentIntents & Refund.');

  // 8. Seed Rooms (H1: R1-R8, H2: 2 rooms, H4: 2 rooms)
  const bookRange = [{ from: addDaysStr(1), to: addDaysStr(30) }];
  const mkRoom = (hotelId, roomNumber, type, pricePerNight, blockedRanges = []) => ({
    _id: new Types.ObjectId(),
    hotelId,
    roomNumber,
    type,
    beds: 1,
    maxOccupancy: 2,
    pricePerNight,
    isActive: true,
    bookableRanges: bookRange,
    blockedRanges,
    createdAt: now,
    updatedAt: now,
  });

  const R1 = mkRoom(H1_id, '101', 'Standard Room', 1000);
  const R2 = mkRoom(H1_id, '102', 'Deluxe Nile Room', 1500);
  const R3 = mkRoom(H1_id, '103', 'Superior Room', 1200);
  const R4 = mkRoom(H1_id, '104', 'Standard Twin', 1000);
  const R5 = mkRoom(H1_id, '105', 'Standard Blocked', 1000, [{ from: addDaysStr(5), to: addDaysStr(8), reason: 'Scheduled maintenance' }]);
  const R6 = mkRoom(H1_id, '106', 'Executive Suite', 2000);
  const R7 = mkRoom(H1_id, '107', 'Royal Suite', 2000);
  const R8 = mkRoom(H1_id, '108', 'Economy Room', 900);

  const H2_R1 = mkRoom(H2_id, '201', 'Boutique Double', 800);
  const H2_R2 = mkRoom(H2_id, '202', 'Boutique Twin', 800);
  const H4_R1 = mkRoom(H4_id, '301', 'Marina View Double', 1100);
  const H4_R2 = mkRoom(H4_id, '302', 'Dubai Suite', 1600);

  await db.collection('rooms').insertMany([R1, R2, R3, R4, R5, R6, R7, R8, H2_R1, H2_R2, H4_R1, H4_R2]);

  // 9. Seed Hotel Bookings (HB1-HB6) + Real Stripe Test Payments & Refunds + RoomNights
  console.log('Creating real Stripe Test Mode PaymentIntents & Refunds for Hotel Bookings...');

  async function seedHotelBooking({ seedId, refCode, user, hotelId, hotelName, room, checkInOffset, checkOutOffset, status = 'CONFIRMED', cancelled = false, reserveRoomNights = true, skipStripe = false }) {
    const bookingId = new Types.ObjectId();
    const checkIn = addDaysStr(checkInOffset);
    const checkOut = addDaysStr(checkOutOffset);
    const nights = Math.max(1, checkOutOffset - checkInOffset);
    const amount = room.pricePerNight * nights;

    let paymentId = null;
    let refundId = null;

    if (!skipStripe) {
      const pi = await createRealSucceededPI(amount, { seedId, bookingId: String(bookingId), bookingType: 'HOTEL' });
      paymentId = new Types.ObjectId();
      await db.collection('payments').insertOne({
        _id: paymentId,
        userId: user._id,
        bookingId,
        bookingType: 'HOTEL',
        amount,
        amountInMinorUnits: pi.amountInMinorUnits,
        currency: 'EGP',
        stripePaymentIntentId: pi.piId,
        stripeChargeId: pi.chargeId,
        status: 'SUCCEEDED',
        attempts: 1,
        failureReason: null,
        paidAt: now,
        createdAt: now,
        updatedAt: now,
      });

      if (cancelled) {
        const stripeRefundId = await createRealRefund(pi.piId, amount);
        refundId = new Types.ObjectId();
        await db.collection('refunds').insertOne({
          _id: refundId,
          userId: user._id,
          bookingId,
          bookingType: 'HOTEL',
          paymentId,
          stripePaymentIntentId: pi.piId,
          stripeRefundId,
          amount,
          currency: 'EGP',
          refundPercentage: 100,
          status: 'REFUNDED',
          reason: 'Guest cancelled (eval seed history)',
          failureReason: null,
          processedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // Completed stays keep their BOOKED nights too so R7 (HB1) cannot be deleted
    if (reserveRoomNights && !cancelled && (status === 'CONFIRMED' || status === 'COMPLETED')) {
      const nightList = nightsBetween(checkIn, checkOut);
      await db.collection('roomnights').insertMany(
        nightList.map((n) => ({
          roomId: room._id,
          hotelId,
          night: n,
          status: 'BOOKED',
          bookingId,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }

    await db.collection('hotelbookings').insertOne({
      _id: bookingId,
      userId: user._id,
      hotelId,
      hotelName,
      holdId: String(bookingId),
      bookingReference: refCode,
      status: cancelled ? 'CANCELLED' : status,
      checkIn,
      checkOut,
      checkInDate: utcDate(checkInOffset, 14, 0, 0),
      checkOutDate: utcDate(checkOutOffset, 12, 0, 0),
      nights,
      rooms: [
        {
          roomId: room._id,
          roomNumber: room.roomNumber,
          type: room.type,
          pricePerNight: room.pricePerNight,
          nights,
          subtotal: amount,
          adults: 2,
          childrenAges: [],
        },
      ],
      totalAmount: amount,
      currency: 'EGP',
      holdExpiresAt: null,
      policiesAccepted: true,
      policiesAcceptedAt: now,
      acceptedPolicySnapshot: { cancellationTiers: h1Tiers, checkInTime: '14:00', checkOutTime: '12:00' },
      paymentId,
      confirmedAt: now,
      completedAt: status === 'COMPLETED' ? utcDate(checkOutOffset, 12, 0, 0) : null,
      cancelledAt: cancelled ? now : null,
      expiredAt: null,
      cancellationReason: cancelled ? 'Plans changed' : null,
      cancelledBy: cancelled ? 'USER' : null,
      refundId,
      createdAt: now,
      updatedAt: now,
    });

    return bookingId;
  }

  const HB1_id = await seedHotelBooking({ seedId: 'HB1', refCode: 'HTL-EV001', user: U1, hotelId: H1_id, hotelName: 'Cairo Grand Nile Hotel', room: R7, checkInOffset: -5, checkOutOffset: -3, status: 'COMPLETED', reserveRoomNights: true });
  const HB2_id = await seedHotelBooking({ seedId: 'HB2', refCode: 'HTL-EV002', user: U1, hotelId: H1_id, hotelName: 'Cairo Grand Nile Hotel', room: R1, checkInOffset: 20, checkOutOffset: 22, status: 'CONFIRMED', reserveRoomNights: true });
  const HB4_id = await seedHotelBooking({ seedId: 'HB4', refCode: 'HTL-EV004', user: U2, hotelId: H1_id, hotelName: 'Cairo Grand Nile Hotel', room: R8, checkInOffset: 5, checkOutOffset: 6, status: 'CONFIRMED', reserveRoomNights: true });
  const HB5_id = await seedHotelBooking({ seedId: 'HB5', refCode: 'HTL-EV005', user: U2, hotelId: H1_id, hotelName: 'Cairo Grand Nile Hotel', room: R4, checkInOffset: 6, checkOutOffset: 7, status: 'CONFIRMED', reserveRoomNights: true });
  const HB6_id = await seedHotelBooking({ seedId: 'HB6', refCode: 'HTL-EV006', user: U1, hotelId: H1_id, hotelName: 'Cairo Grand Nile Hotel', room: R2, checkInOffset: 12, checkOutOffset: 13, cancelled: true, reserveRoomNights: false });

  // HB3: Expired hotel reservation (rooms released, hold > 10 mins ago)
  const HB3_id = new Types.ObjectId();
  await db.collection('hotelbookings').insertOne({
    _id: HB3_id,
    userId: U2._id,
    hotelId: H1_id,
    hotelName: 'Cairo Grand Nile Hotel',
    holdId: String(HB3_id),
    status: 'EXPIRED',
    checkIn: addDaysStr(15),
    checkOut: addDaysStr(16),
    checkInDate: utcDate(15, 14, 0, 0),
    checkOutDate: utcDate(16, 12, 0, 0),
    nights: 1,
    rooms: [{ roomId: R3._id, roomNumber: R3.roomNumber, type: R3.type, pricePerNight: R3.pricePerNight, nights: 1, subtotal: R3.pricePerNight, adults: 2, childrenAges: [] }],
    totalAmount: R3.pricePerNight,
    currency: 'EGP',
    holdExpiresAt: pastHold,
    policiesAccepted: false,
    policiesAcceptedAt: null,
    acceptedPolicySnapshot: null,
    paymentId: null,
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
    expiredAt: pastHold,
    cancellationReason: null,
    cancelledBy: null,
    refundId: null,
    createdAt: pastHold,
    updatedAt: now,
  });
  console.log('Seeded HB1-HB6 with real Stripe PaymentIntents, Refund & RoomNights.');

  // 10. Seed RV1: 11 Reviews on H1 from 11 Completed Stays (different users/dates, incl. U5)
  const reviewers = [U5, ...extraUsers]; // 11 users
  const reviewDocs = [];
  let ratingSum = 0;
  for (let i = 0; i < 11; i++) {
    const revUser = reviewers[i];
    const stayId = await seedHotelBooking({
      seedId: `RV-STAY-${i + 1}`,
      refCode: `HTL-RV${String(i + 1).padStart(3, '0')}`,
      user: revUser,
      hotelId: H1_id,
      hotelName: 'Cairo Grand Nile Hotel',
      room: R3,
      checkInOffset: -(20 + i * 2),
      checkOutOffset: -(19 + i * 2),
      status: 'COMPLETED',
      reserveRoomNights: false,
      skipStripe: true,
    });
    const rating = i % 2 === 0 ? 5 : 4;
    ratingSum += rating;
    const revDate = new Date(Date.now() - (i + 1) * 86400000);
    reviewDocs.push({
      _id: new Types.ObjectId(),
      hotelId: H1_id,
      bookingId: stayId,
      authorId: revUser._id,
      rating,
      comment: `Great Nile view and helpful staff (review #${i + 1} by ${revUser.fullName}).`,
      isHidden: false,
      createdAt: revDate,
      updatedAt: revDate,
    });
  }
  await db.collection('reviews').insertMany(reviewDocs);
  await db.collection('hotels').updateOne(
    { _id: H1_id },
    { $set: { ratingCount: 11, averageRating: Math.round((ratingSum / 11) * 10) / 10 } },
  );
  console.log('Seeded 11 reviews on H1 (RV1, incl. U5).');

  // 11. Seed Itineraries (I1, I2, I3, I3c, I4, I5, I6, I7) + Activities + Budgets + Transport + FX1
  // I1: U1 private, start D+5, 4 days: Cairo, Cairo, Dubai, Dubai
  const I1_id = new Types.ObjectId();
  const i1Days = [
    { _id: new Types.ObjectId(), city: cityCairo.city_id, title: 'Arrive & Pyramids of Giza' },
    { _id: new Types.ObjectId(), city: cityCairo.city_id, title: 'Egyptian Museum & Khan el-Khalili' },
    { _id: new Types.ObjectId(), city: cityDubai.city_id, title: 'Burj Khalifa & Downtown Dubai' },
    { _id: new Types.ObjectId(), city: cityDubai.city_id, title: 'Dubai Marina & Desert Safari' },
  ];
  await db.collection('itineraries').insertOne({
    _id: I1_id,
    ownerId: U1._id,
    title: 'Cairo & Dubai Classic Trip (I1)',
    countries: ['EG', 'AE'],
    startDate: addDaysStr(5),
    visibility: 'PRIVATE',
    isHidden: false,
    days: i1Days,
    clonedFrom: null,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('activities').insertMany(
    i1Days.map((d, idx) => ({
      _id: new Types.ObjectId(),
      itineraryId: I1_id,
      dayId: d._id,
      title: `Main sightseeing day ${idx + 1}`,
      description: `Guided tour for ${d.title}`,
      startTime: '09:00',
      endTime: '12:00',
      location: idx < 2 ? 'Cairo' : 'Dubai',
      order: 0,
      images: [],
      createdAt: now,
      updatedAt: now,
    })),
  );

  // I2: U1 public, title contains "Nile", 5 days, activities with images, budget & transport
  const I2_id = new Types.ObjectId();
  const i2Days = [cityCairo, cityCairo, cityDubai, cityDubai, cityCairo].map((c, idx) => ({
    _id: new Types.ObjectId(),
    city: c.city_id,
    title: `Nile & Gulf Day ${idx + 1}`,
  }));
  await db.collection('itineraries').insertOne({
    _id: I2_id,
    ownerId: U1._id,
    title: 'Grand Nile Explorer (I2)',
    countries: ['EG', 'AE'],
    startDate: addDaysStr(10),
    visibility: 'PUBLIC',
    isHidden: false,
    days: i2Days,
    clonedFrom: null,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('activities').insertOne({
    _id: new Types.ObjectId(),
    itineraryId: I2_id,
    dayId: i2Days[0]._id,
    title: 'Felucca Sunset Cruise on the Nile',
    description: 'Relaxing evening sail along the Nile.',
    startTime: '17:00',
    endTime: '19:00',
    location: 'Cairo Corniche',
    order: 0,
    images: [{ _id: new Types.ObjectId(), url: media.i2Act.url, filename: media.i2Act.filename }],
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('budgetentries').insertOne({
    _id: new Types.ObjectId(),
    itineraryId: I2_id,
    dayId: i2Days[0]._id,
    category: 'FOOD',
    amount: 400,
    currency: 'EGP',
    description: 'Nile dinner',
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('transportcosts').insertOne({
    _id: new Types.ObjectId(),
    itineraryId: I2_id,
    fromCity: cityCairo.city_id,
    toCity: cityDubai.city_id,
    mode: 'flight',
    amount: 1000,
    currency: 'EGP',
    description: 'Flight to Dubai',
    createdAt: now,
    updatedAt: now,
  });

  // I3 (60-day public by U1) + I3c (cloned by U2)
  const I3_id = new Types.ObjectId();
  const i3Days = Array.from({ length: 60 }, (_, idx) => ({
    _id: new Types.ObjectId(),
    city: idx % 2 === 0 ? cityCairo.city_id : cityDubai.city_id,
    title: `Day ${idx + 1}`,
  }));
  await db.collection('itineraries').insertOne({
    _id: I3_id,
    ownerId: U1._id,
    title: '60-Day Egypt & Gulf Grand Tour (I3)',
    countries: ['EG', 'AE'],
    startDate: addDaysStr(15),
    visibility: 'PUBLIC',
    isHidden: false,
    days: i3Days,
    clonedFrom: null,
    createdAt: now,
    updatedAt: now,
  });
  const I3c_id = new Types.ObjectId();
  await db.collection('itineraries').insertOne({
    _id: I3c_id,
    ownerId: U2._id,
    title: '60-Day Egypt & Gulf Grand Tour (I3c Clone)',
    countries: ['EG', 'AE'],
    startDate: addDaysStr(15),
    visibility: 'PRIVATE',
    isHidden: false,
    days: i3Days.map((d) => ({ _id: new Types.ObjectId(), city: d.city, title: d.title })),
    clonedFrom: { itineraryId: I3_id, ownerId: U1._id, ownerName: U1.fullName, title: '60-Day Egypt & Gulf Grand Tour (I3)' },
    createdAt: now,
    updatedAt: now,
  });

  // I4: U1 private, EXACTLY 4,500 EGP (food 500 + accom 2000 + local transport 300 + activity 700 + intercity 1000)
  const I4_id = new Types.ObjectId();
  const i4Day1 = { _id: new Types.ObjectId(), city: cityCairo.city_id, title: 'Cairo Budget Day' };
  const i4Day2 = { _id: new Types.ObjectId(), city: cityDubai.city_id, title: 'Dubai Budget Day' };
  await db.collection('itineraries').insertOne({
    _id: I4_id,
    ownerId: U1._id,
    title: 'Exact Budget Test Trip (I4)',
    countries: ['EG', 'AE'],
    startDate: addDaysStr(6),
    visibility: 'PRIVATE',
    isHidden: false,
    days: [i4Day1, i4Day2],
    clonedFrom: null,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('budgetentries').insertMany([
    { _id: new Types.ObjectId(), itineraryId: I4_id, dayId: i4Day1._id, category: 'FOOD', amount: 500, currency: 'EGP', description: 'Meals', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), itineraryId: I4_id, dayId: i4Day1._id, category: 'ACCOMMODATION', amount: 2000, currency: 'EGP', description: 'Hotel stay', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), itineraryId: I4_id, dayId: i4Day1._id, category: 'LOCAL_TRANSPORT', amount: 300, currency: 'EGP', description: 'Taxi & Metro', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), itineraryId: I4_id, dayId: i4Day2._id, category: 'ACTIVITIES', amount: 700, currency: 'EGP', description: 'Observation deck tickets', createdAt: now, updatedAt: now },
  ]);
  await db.collection('transportcosts').insertOne({
    _id: new Types.ObjectId(),
    itineraryId: I4_id,
    fromCity: cityCairo.city_id,
    toCity: cityDubai.city_id,
    mode: 'flight',
    amount: 1000,
    currency: 'EGP',
    description: 'Flight Cairo to Dubai',
    createdAt: now,
    updatedAt: now,
  });

  // I5: U1 private, mixed currency: food 1,000 EGP + activity 50 USD
  const I5_id = new Types.ObjectId();
  const i5Day1 = { _id: new Types.ObjectId(), city: cityCairo.city_id, title: 'Mixed Currency Day' };
  await db.collection('itineraries').insertOne({
    _id: I5_id,
    ownerId: U1._id,
    title: 'Mixed Currency Trip (I5)',
    countries: ['EG'],
    startDate: addDaysStr(8),
    visibility: 'PRIVATE',
    isHidden: false,
    days: [i5Day1],
    clonedFrom: null,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection('budgetentries').insertMany([
    { _id: new Types.ObjectId(), itineraryId: I5_id, dayId: i5Day1._id, category: 'FOOD', amount: 1000, currency: 'EGP', description: 'Local dining', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), itineraryId: I5_id, dayId: i5Day1._id, category: 'ACTIVITIES', amount: 50, currency: 'USD', description: 'Guided tour in USD', createdAt: now, updatedAt: now },
  ]);

  // I6 (U5 public) & I7 (U2 public, reported in REP4)
  const I6_id = new Types.ObjectId();
  const I7_id = new Types.ObjectId();
  await db.collection('itineraries').insertMany([
    { _id: I6_id, ownerId: U5._id, title: 'Disposable User Cairo Guide (I6)', countries: ['EG'], startDate: addDaysStr(12), visibility: 'PUBLIC', isHidden: false, days: [{ _id: new Types.ObjectId(), city: cityCairo.city_id, title: 'Day 1' }], clonedFrom: null, createdAt: now, updatedAt: now },
    { _id: I7_id, ownerId: U2._id, title: 'Reported Public Itinerary (I7)', countries: ['AE'], startDate: addDaysStr(14), visibility: 'PUBLIC', isHidden: false, days: [{ _id: new Types.ObjectId(), city: cityDubai.city_id, title: 'Day 1' }], clonedFrom: null, createdAt: now, updatedAt: now },
  ]);

  // FX1: Cached exchange rates for today
  await db.collection('exchange_rate_snapshots').insertOne({
    base: 'USD',
    rates: { USD: 1, EGP: 50, EUR: 0.92, GBP: 0.79, AED: 3.67, SAR: 3.75, JPY: 150 },
    fetchedAt: now,
    providerTimestamp: now,
    createdAt: now,
    updatedAt: now,
  });
  console.log('Seeded Itineraries I1-I7, I3c & Cached FX1.');

  // 12. Seed Blog Posts (P1-P15 + P_U6), Comments (C1-C3), Likes (L1)
  const P1_id = new Types.ObjectId();
  const P2_id = new Types.ObjectId();
  const P3_id = new Types.ObjectId();
  const P15_id = new Types.ObjectId();
  const P_U6_id = new Types.ObjectId();

  const luxorPosts = [];
  const luxorAuthors = [...extraUsers, U2]; // 11 different users
  const scores = [12, 11, 9, 8, 7, 6, 5, 4, 3, 2, 2]; // P13 & P14 tie at 2 with different dates
  for (let i = 0; i < 11; i++) {
    const pNum = i + 4; // P4..P14
    const pubDate = new Date(Date.now() - (15 - i) * 86400000);
    luxorPosts.push({
      _id: new Types.ObjectId(),
      authorId: luxorAuthors[i]._id,
      title: `Exploring Luxor Temples Guide #${pNum} (P${pNum})`,
      content: `Detailed traveler story about visiting Luxor monuments and the West Bank (P${pNum}).`,
      status: 'PUBLISHED',
      tags: ['luxor', 'egypt'],
      images: [],
      isHidden: false,
      likeCount: scores[i],
      commentCount: 0,
      publishedAt: pubDate,
      createdAt: pubDate,
      updatedAt: pubDate,
    });
  }

  await db.collection('posts').insertMany([
    {
      _id: P1_id,
      authorId: U1._id,
      title: 'My Upcoming Egypt Draft (P1)',
      content: 'Draft notes for planning an unforgettable trip across Egypt.',
      status: 'DRAFT',
      tags: ['egypt', 'planning'],
      images: [{ _id: new Types.ObjectId(), url: media.p1Img.url, filename: media.p1Img.filename }],
      isHidden: false,
      likeCount: 0,
      commentCount: 0,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: P2_id,
      authorId: U1._id,
      title: 'Sailing the Nile in Egypt (P2)',
      content: 'Highlights from Cairo and Aswan along the Nile river.',
      status: 'PUBLISHED',
      tags: ['egypt', 'nile'],
      images: media.p2Imgs.map((p) => ({ _id: new Types.ObjectId(), url: p.url, filename: p.filename })),
      isHidden: false,
      likeCount: 1,
      commentCount: 2,
      publishedAt: new Date(Date.now() - 2 * 86400000),
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: P3_id,
      authorId: U2._id,
      title: 'Weekend Tips for Cairo (P3)',
      content: 'Best coffee shops and walking routes around Zamalek.',
      status: 'PUBLISHED',
      tags: ['cairo'],
      images: [],
      isHidden: false,
      likeCount: 0,
      commentCount: 0,
      publishedAt: new Date(Date.now() - 3 * 86400000),
      createdAt: now,
      updatedAt: now,
    },
    ...luxorPosts,
    {
      _id: P15_id,
      authorId: U5._id,
      title: 'My Egypt Impressions (P15 - U5)',
      content: 'Published post owned by disposable account U5.',
      status: 'PUBLISHED',
      tags: ['egypt'],
      images: [],
      isHidden: false,
      likeCount: 0,
      commentCount: 0,
      publishedAt: new Date(Date.now() - 4 * 86400000),
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: P_U6_id,
      authorId: U6._id,
      title: 'Red Sea Diving Diary (U6 Post)',
      content: 'Published post owned by U6 (for suspension test).',
      status: 'PUBLISHED',
      tags: ['diving'],
      images: [],
      isHidden: false,
      likeCount: 0,
      commentCount: 0,
      publishedAt: new Date(Date.now() - 5 * 86400000),
      createdAt: now,
      updatedAt: now,
    },
  ]);

  const P5 = luxorPosts[1]; // P5
  const P6 = luxorPosts[2]; // P6 (for MOD1)

  const C1_id = new Types.ObjectId(); // U2 comment on P2
  const C2_id = new Types.ObjectId(); // U5 comment on P2 (reported in REP2 & checks U5 deactivation)
  const C3_id = new Types.ObjectId(); // comment on P6 (unreported, for MOD1)
  await db.collection('comments').insertMany([
    { _id: C1_id, postId: P2_id, authorId: U2._id, content: 'Loved this Nile guide! (C1 by U2)', isHidden: false, createdAt: now, updatedAt: now },
    { _id: C2_id, postId: P2_id, authorId: U5._id, content: 'Great photos from Egypt! (C2 by U5)', isHidden: false, createdAt: now, updatedAt: now },
    { _id: C3_id, postId: P6._id, authorId: U2._id, content: 'Helpful Luxor tips (C3 on P6 for MOD1)', isHidden: false, createdAt: now, updatedAt: now },
  ]);
  await db.collection('posts').updateOne({ _id: P6._id }, { $inc: { commentCount: 1 } });

  await db.collection('postlikes').insertOne({
    _id: new Types.ObjectId(),
    postId: P2_id,
    userId: U2._id,
    createdAt: now,
    updatedAt: now,
  });

  // 13. Seed Open Reports (REP1-REP4) by 4 Different Users
  await db.collection('reports').insertMany([
    { _id: new Types.ObjectId(), reporterId: U1._id, targetType: 'post', targetId: P5._id, reason: 'Off-topic promotional text (REP1)', status: 'PENDING', resolvedBy: null, resolvedAt: null, resolutionNote: '', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), reporterId: extraUsers[0]._id, targetType: 'comment', targetId: C2_id, reason: 'Inappropriate comment report (REP2)', status: 'PENDING', resolvedBy: null, resolvedAt: null, resolutionNote: '', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), reporterId: extraUsers[1]._id, targetType: 'review', targetId: reviewDocs[2]._id, reason: 'Spam review report (REP3)', status: 'PENDING', resolvedBy: null, resolvedAt: null, resolutionNote: '', createdAt: now, updatedAt: now },
    { _id: new Types.ObjectId(), reporterId: extraUsers[2]._id, targetType: 'itinerary', targetId: I7_id, reason: 'Misleading itinerary details (REP4)', status: 'PENDING', resolvedBy: null, resolvedAt: null, resolutionNote: '', createdAt: now, updatedAt: now },
  ]);

  // 14. Seed Audit Logs (LOG1 - 3 earlier admin actions)
  await db.collection('auditlogs').insertMany([
    { _id: new Types.ObjectId(), performedBy: A1._id, action: 'CREATE_AIRLINE', targetEntity: 'Airline', targetId: AL1_id, metadata: { name: 'Nile Wings Air' }, createdAt: new Date(Date.now() - 3 * 86400000), updatedAt: now },
    { _id: new Types.ObjectId(), performedBy: A1._id, action: 'CREATE_HOTEL', targetEntity: 'Hotel', targetId: H1_id, metadata: { name: 'Cairo Grand Nile Hotel' }, createdAt: new Date(Date.now() - 2 * 86400000), updatedAt: now },
    { _id: new Types.ObjectId(), performedBy: A1._id, action: 'SUSPEND_USER', targetEntity: 'User', targetId: U3._id, metadata: { reason: 'Policy violation' }, createdAt: new Date(Date.now() - 1 * 86400000), updatedAt: now },
  ]);

  // 15. Seed Notifications (NOT1 - 3 unread notifications for U1)
  await db.collection('notifications').insertMany([
    { _id: new Types.ObjectId(), userId: U1._id, type: 'BOOKING_CONFIRMED', message: 'Your flight booking FLT-EV001 on NW104 has been confirmed.', payload: { bookingId: String(FB1_id), bookingType: 'FLIGHT' }, isRead: false, readAt: null, createdAt: new Date(Date.now() - 3600000), updatedAt: now },
    { _id: new Types.ObjectId(), userId: U1._id, type: 'BOOKING_CANCELLED', message: 'Your booking FLT-EV002 was cancelled and 1,000 EGP refunded.', payload: { bookingId: String(FB2_id), bookingType: 'FLIGHT' }, isRead: false, readAt: null, createdAt: new Date(Date.now() - 1800000), updatedAt: now },
    { _id: new Types.ObjectId(), userId: U1._id, type: 'SYSTEM', message: 'Schedule update: Flight NW104 departure time updated.', payload: { flightId: String(F4._id), bookingId: String(FB1_id) }, isRead: false, readAt: null, createdAt: new Date(Date.now() - 600000), updatedAt: now },
  ]);

  // 16. Write Evaluator Credentials & IDs Cheat Sheet to Desktop
  const cheatSheet = `
=====================================================================
  SAFARNY — FINAL EVALUATION CREDENTIALS & IDs (D = ${EVAL_DATE_STR})
=====================================================================

--- ACCOUNTS (give this section to the evaluator!) ---
A1 (Admin)              : ${ADMIN_EMAIL}  /  ${ADMIN_PASSWORD}
U1 (Traveler - main)    : ${U1.email}  /  EvalPass123
U2 (Traveler - second)  : ${U2.email}  /  EvalPass123
U3 (Suspended)          : ${U3.email}  /  EvalPass123
U4 (Locked - 15m)       : ${U4.email}  /  EvalPass123
U5 (Disposable)         : ${U5.email}  /  EvalPass123
U6 (For suspension)     : ${U6.email}  /  EvalPass123
U7 (For admin reset)    : ${U7.email}  /  EvalPass123
M1 (Airline Mod - AL1)  : ${M1.email}  /  EvalPass123
M2 (Airline Mod - AL2)  : ${M2.email}  /  EvalPass123
M3 (Hotel Mod - H1)     : ${M3.email}  /  EvalPass123
M4 (Hotel Mod - H2)     : ${M4.email}  /  EvalPass123
M5 (Airline Mod - AL4)  : ${M5.email}  /  EvalPass123

--- UNUSED EMAILS FOR LIVE CREATION (NOT SEEDED) ---
NEW-MOD (ADM-S01)       : new.mod.live@safarny.test  /  TempPass123
Live Register (ACC-S01) : new.user.live@safarny.test /  EvalPass123
AL3 Live Airline        : Oasis Air (OA) — logo: ${path.join(desktopTestDir, 'al3-logo.png')}
H3 Live Hotel           : Sphinx Palace Hotel — photo: ${path.join(desktopTestDir, 'h3-photo.png')}

--- KEY ROUTES & DATES (D = ${EVAL_DATE_STR}) ---
F1 (CAI -> DXB, D+5)    : ${F1.flightNumber} | Date: ${F1.departureLocalDate} | ID: ${F1._id}
F2 (DXB -> CAI, D+9)    : ${F2.flightNumber} | Date: ${F2.departureLocalDate} | ID: ${F2._id}
F3 (Last 1 seat, D+6)   : ${F3.flightNumber} (${apCAI.iata_code}->${apCDG.iata_code}) | Date: ${F3.departureLocalDate} | ID: ${F3._id}
F4 (Has FB1 & FB3, D+5) : ${F4.flightNumber} (${apCAI.iata_code}->${apLHR.iata_code}) | Date: ${F4.departureLocalDate} | ID: ${F4._id}
F5 (Cancel flight, D+7) : ${F5.flightNumber} (${apCAI.iata_code}->${apCDG.iata_code}) | Date: ${F5.departureLocalDate} | ID: ${F5._id}
F6 (Departed, D-10)     : ${F6.flightNumber} | Date: ${F6.departureLocalDate} | ID: ${F6._id}
F7 (Timezone flight)    : ${F7.flightNumber} (${apCAI.iata_code} [${apCAI.time_zone}] -> ${apJFK.iata_code} [${apJFK.time_zone}])
   Departure UTC        : ${F7.departureTime.toISOString()}
   Arrival   UTC        : ${F7.arrivalTime.toISOString()}
F9 (AL4 deact, D+6)     : ${F9.flightNumber} | Date: ${F9.departureLocalDate} | ID: ${F9._id}
EMPTY SEARCH ROUTE      : ${apJFK.iata_code} -> ${apHND.iata_code} on ${addDaysStr(15)} (0 flights)

--- BONUS FLT-27 (CHANGE FLIGHT) ALTERNATIVES FOR F4 (CAI -> LHR) ---
Higher fare (+300 EGP)  : ${F_BON_UP.flightNumber} on ${F_BON_UP.departureLocalDate} (Economy 1,300 EGP) | ID: ${F_BON_UP._id}
Lower fare  (-200 EGP)  : ${F_BON_DOWN.flightNumber} on ${F_BON_DOWN.departureLocalDate} (Economy 800 EGP) | ID: ${F_BON_DOWN._id}

--- KEY BOOKING IDs ---
FB1 (U1, NEVER CANCEL)  : ${FB1_id} (Ref: FLT-EV001)
FB2 (U1, Cancelled)     : ${FB2_id} (Ref: FLT-EV002, real Stripe refund)
FB3 (U2, Fallback 500)  : ${FB3_id} (Ref: FLT-EV003, 1000 EGP -> 500 EGP refund)
FB4 (U6, AL4)           : ${FB4_id} (Ref: FLT-EV004)
FB5 (U2, F5)            : ${FB5_id} (Ref: FLT-EV005)
FB6 (U1, Past)          : ${FB6_id} (Ref: FLT-EV006)
FB7 (U2, Expired)       : ${FB7_id} (Stripe PI canceled)
HB1 (U1, Completed R7)  : ${HB1_id} (Ref: HTL-EV001, ready for review)
HB2 (U1, NEVER CANCEL)  : ${HB2_id} (Ref: HTL-EV002, D+20..D+22)
HB3 (U2, Expired)       : ${HB3_id}
HB4 (U2, Fallback 450)  : ${HB4_id} (Ref: HTL-EV004, 900 EGP -> 450 EGP refund)
HB5 (U2, Conflict R4)   : ${HB5_id} (Ref: HTL-EV005, D+6..D+7)
HB6 (U1, Cancelled)     : ${HB6_id} (Ref: HTL-EV006, real Stripe refund)

--- HOTELS & KEY IDs ---
H1 (Cairo Grand Nile)   : ${H1_id} (Rooms R1-R8: 101-108)
H2 (Unrated Cairo)      : ${H2_id}
H4 (Dubai Marina)       : ${H4_id}
I1 (Private 4-day)      : ${I1_id}
I2 (Public "Nile")      : ${I2_id}
I4 (Exact 4,500 EGP)    : ${I4_id}
P2 (Published + C1/C2)  : ${P2_id}
P6 (Direct mod MOD1)    : ${P6._id} (Comment C3: ${C3_id})

--- TEST MEDIA FILES FOLDER (IMG) ---
${desktopTestDir}
=====================================================================
`.trim();

  const outPath = path.join(os.homedir(), 'Desktop', 'Eval_Credentials_And_IDs.txt');
  fs.writeFileSync(outPath, cheatSheet + '\n', 'utf8');
  console.log('\n' + cheatSheet);
  console.log(`\nSaved credentials & IDs cheat sheet to: ${outPath}`);
  console.log('DONE! Remember to run reapply-preslot.js 5 minutes before your slot!');

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('\nSEED FAILED:', err);
  process.exit(1);
});
