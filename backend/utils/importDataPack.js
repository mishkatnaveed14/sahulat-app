import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Booking from '../model/Booking.js';
import ProviderService from '../model/ProviderService.js';
import Review from '../model/Review.js';
import Service from '../model/Service.js';
import User from '../model/User.js';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(scriptDir, '../.env'), quiet: true });

const PREFIX = 'sahulat-data-pack-v1';
const VALID_CATEGORIES = new Set(['Home Services', 'Health', 'Bills', 'Tutoring']);
const STATUS_MAP = new Map([
  ['Pending', 'Requested'],
  ['Requested', 'Requested'],
  ['Accepted', 'Accepted'],
  ['On the way', 'On the way'],
  ['In Progress', 'In Progress'],
  ['Completed', 'Completed'],
  ['Cancelled', 'Cancelled'],
  ['No-show', 'Cancelled'],
]);

function argumentValue(flag) {
  const index = process.argv.indexOf(flag);
  return index < 0 ? '' : process.argv[index + 1] || '';
}

function parseCsv(text, fileName) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error(`Unclosed quoted field in ${fileName}.`);
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    if (row.some((value) => value.length > 0)) rows.push(row);
  }

  const headers = rows.shift()?.map((header) => header.trim()) || [];
  if (headers.length === 0) throw new Error(`${fileName} has no header row.`);

  return rows.map((values, rowIndex) => {
    if (values.length !== headers.length) {
      throw new Error(`Invalid column count in ${fileName}, row ${rowIndex + 2}.`);
    }
    return Object.fromEntries(
      headers.map((header, index) => [header, values[index].trim()])
    );
  });
}

function readCsv(directory, fileName) {
  const fullPath = path.join(directory, fileName);
  return parseCsv(fs.readFileSync(fullPath, 'utf8'), fileName);
}

function required(row, key, fileName, rowIndex) {
  const value = String(row[key] || '').trim();
  if (!value) throw new Error(`Missing ${key} in ${fileName}, row ${rowIndex + 2}.`);
  return value;
}

function uniqueIds(rows, key, fileName) {
  const ids = new Set();
  rows.forEach((row, index) => {
    const id = required(row, key, fileName, index);
    if (ids.has(id)) throw new Error(`Duplicate ${key} in ${fileName}, row ${index + 2}.`);
    ids.add(id);
  });
  return ids;
}

function categoryFor(sourceCategory) {
  const aliases = {
    'Bills & Top-ups': 'Bills',
    Education: 'Tutoring',
  };
  const category = aliases[sourceCategory] || sourceCategory;
  if (!VALID_CATEGORIES.has(category)) {
    throw new Error(`Unsupported service category in the clean data pack.`);
  }
  return category;
}

function numberValue(value, label, min = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min) {
    throw new Error(`Invalid numeric value for ${label}.`);
  }
  return parsed;
}

function dateValue(value, label) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid date for ${label}.`);
  return parsed;
}

function safeId(value) {
  return String(value).replace(/[^A-Za-z0-9-]/g, '-');
}

function sourceId(type, id) {
  return `${PREFIX}:${type}:${id}`;
}

function syntheticEmail(type, id) {
  return `sdp-${type}-${safeId(id).toLowerCase()}@example.com`;
}

function parseAreas(value) {
  const text = String(value || '').trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error(`Invalid JSON in provider areas: ${error.message}`);
    }
    if (!Array.isArray(parsed)) throw new Error('Provider areas JSON must be an array.');
    return parsed.map((item) => String(item).trim()).filter(Boolean);
  }
  return text.split(/[;|]/).map((area) => area.trim()).filter(Boolean);
}

function trackingNumber(bookingId) {
  const digest = crypto.createHash('sha256').update(String(bookingId)).digest('hex');
  return `SDP-${digest.slice(0, 20).toUpperCase()}`;
}

function chunks(items, size = 500) {
  const result = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

async function insertInChunks(Model, documents) {
  const inserted = [];
  for (const batch of chunks(documents)) {
    if (batch.length) inserted.push(...(await Model.insertMany(batch, { ordered: true })));
  }
  return inserted;
}

function loadPack(directory) {
  const customers = readCsv(directory, 'customers.csv');
  const providers = readCsv(directory, 'providers.csv');
  const services = readCsv(directory, 'services.csv');
  const bookings = readCsv(directory, 'bookings.csv');
  const reviews = readCsv(directory, 'reviews.csv');
  const payments = readCsv(directory, 'payments.csv');

  const customerIds = uniqueIds(customers, 'customer_id', 'customers.csv');
  const providerIds = uniqueIds(providers, 'provider_id', 'providers.csv');
  const serviceIds = uniqueIds(services, 'service_id', 'services.csv');
  const bookingIds = uniqueIds(bookings, 'booking_id', 'bookings.csv');
  uniqueIds(payments, 'payment_id', 'payments.csv');
  uniqueIds(reviews, 'review_id', 'reviews.csv');

  const customerEmails = new Set();
  customers.forEach((row, index) => {
    const email = required(row, 'email', 'customers.csv', index).toLowerCase();
    if (customerEmails.has(email)) throw new Error('Duplicate customer email in clean data pack.');
    customerEmails.add(email);
    required(row, 'full_name', 'customers.csv', index);
    dateValue(row.signup_date, 'customer signup_date');
  });

  const providerById = new Map(providers.map((row) => [row.provider_id, row]));
  const serviceById = new Map(services.map((row) => [row.service_id, row]));
  const bookingById = new Map(bookings.map((row) => [row.booking_id, row]));

  services.forEach((row, index) => {
    categoryFor(required(row, 'category', 'services.csv', index));
    required(row, 'service_name', 'services.csv', index);
    numberValue(row.min_price_pkr, 'service minimum price', 50);
    const maxPrice = numberValue(row.max_price_pkr, 'service maximum price', 50);
    if (maxPrice < Number(row.min_price_pkr)) throw new Error('Service price range is invalid.');
  });

  providers.forEach((row, index) => {
    const providerId = required(row, 'provider_id', 'providers.csv', index);
    required(row, 'provider_name', 'providers.csv', index);
    if (parseAreas(required(row, 'areas_served', 'providers.csv', index)).length === 0) {
      throw new Error(`Missing provider areas in providers.csv, row ${index + 2}.`);
    }
    dateValue(row.joined_date, 'provider joined_date');
    if (!serviceIds.has(required(row, 'service_id', 'providers.csv', index))) {
      throw new Error(`Unknown service reference in providers.csv, row ${index + 2}.`);
    }
    categoryFor(required(row, 'category', 'providers.csv', index));
    if (!providerById.has(providerId)) throw new Error('Provider id validation failed.');
  });

  bookings.forEach((row, index) => {
    if (!customerIds.has(required(row, 'customer_id', 'bookings.csv', index))) {
      throw new Error(`Unknown customer reference in bookings.csv, row ${index + 2}.`);
    }
    if (!providerIds.has(required(row, 'provider_id', 'bookings.csv', index))) {
      throw new Error(`Unknown provider reference in bookings.csv, row ${index + 2}.`);
    }
    if (!serviceIds.has(required(row, 'service_id', 'bookings.csv', index))) {
      throw new Error(`Unknown service reference in bookings.csv, row ${index + 2}.`);
    }
    if (!STATUS_MAP.has(required(row, 'status', 'bookings.csv', index))) {
      throw new Error(`Unsupported booking status in bookings.csv, row ${index + 2}.`);
    }
    numberValue(row.quoted_price_pkr, 'booking quoted price');
    dateValue(row.booked_at, 'booking booked_at');
    dateValue(row.scheduled_for, 'booking scheduled_for');
  });

  reviews.forEach((row, index) => {
    if (!bookingIds.has(required(row, 'booking_id', 'reviews.csv', index))) {
      throw new Error(`Unknown booking reference in reviews.csv, row ${index + 2}.`);
    }
    const rating = numberValue(row.rating, 'review rating', 1);
    if (rating > 5) throw new Error(`Invalid review rating in reviews.csv, row ${index + 2}.`);
    dateValue(row.reviewed_at, 'review reviewed_at');
  });

  return {
    customers,
    providers,
    services,
    bookings,
    reviews,
    paymentRowsExcluded: payments.length,
    providerById,
    serviceById,
    bookingById,
  };
}

async function createUsers(rows, role, inaccessiblePasswordHash, providerRatings = new Map()) {
  const externalIds = rows.map((row) => sourceId(role.toLowerCase(), row[role === 'Customer' ? 'customer_id' : 'provider_id']));
  const existing = await User.find({ externalId: { $in: externalIds } })
    .select('_id externalId role')
    .lean();
  const byExternalId = new Map(existing.map((user) => [user.externalId, user]));

  for (const user of existing) {
    if (user.role !== role) {
      throw new Error('An existing data-pack external ID has an incompatible role.');
    }
  }

  const newRows = rows.filter((row) => {
    const id = row[role === 'Customer' ? 'customer_id' : 'provider_id'];
    return !byExternalId.has(sourceId(role.toLowerCase(), id));
  });
  const emails = newRows.map((row) =>
    syntheticEmail(role.toLowerCase(), row[role === 'Customer' ? 'customer_id' : 'provider_id'])
  );
  const emailCollisions = await User.find({ email: { $in: emails } }).select('email').lean();
  const occupiedEmails = new Set(emailCollisions.map((user) => user.email.toLowerCase()));
  const insertRows = newRows.filter((row) => {
    const id = row[role === 'Customer' ? 'customer_id' : 'provider_id'];
    return !occupiedEmails.has(syntheticEmail(role.toLowerCase(), id));
  });

  const documents = insertRows.map((row) => {
    const isCustomer = role === 'Customer';
    const id = row[isCustomer ? 'customer_id' : 'provider_id'];
    const areas = isCustomer
      ? [row.area, row.city].map((value) => String(value || '').trim()).filter(Boolean)
      : parseAreas(row.areas_served);
    const area = areas[0] || '';
    const name = `Demo ${String(isCustomer ? row.full_name : row.provider_name).trim()}`.slice(0, 80);

    return {
      externalId: sourceId(role.toLowerCase(), id),
      name,
      email: syntheticEmail(role.toLowerCase(), id),
      password: inaccessiblePasswordHash,
      role,
      area,
      areasServed: isCustomer ? [] : areas,
      phone: '',
      walletBalance: 0,
      isBlocked: false,
      isVerified: isCustomer,
      verificationStatus: isCustomer ? 'Approved' : 'Pending',
      verificationNote: isCustomer
        ? ''
        : 'Synthetic data-pack profile. Real identity documents are required for verification.',
      documents: [],
      category: isCustomer ? '' : categoryFor(row.category),
      bio: isCustomer
        ? ''
        : 'Synthetic profile from Sahulat_Data_Pack; provider verification is pending.',
      ratingAverage: isCustomer ? 0 : Number(row.rating_avg) || 0,
      ratingCount: isCustomer ? 0 : providerRatings.get(id)?.count || 0,
      createdAt: dateValue(isCustomer ? row.signup_date : row.joined_date, 'profile created date'),
      updatedAt: dateValue(isCustomer ? row.signup_date : row.joined_date, 'profile created date'),
    };
  });

  await insertInChunks(User, documents);
  const allUsers = await User.find({ externalId: { $in: externalIds } })
    .select('_id externalId role')
    .lean();
  return {
    bySourceId: new Map(
      allUsers.map((user) => [user.externalId, user])
    ),
    inserted: documents.length,
    skippedEmailCollisions: newRows.length - insertRows.length,
  };
}

async function createServices(rows) {
  const externalIds = rows.map((row) => sourceId('service', row.service_id));
  const existingById = await Service.find({ externalId: { $in: externalIds } })
    .select('_id externalId name category')
    .lean();
  const byExternalId = new Map(existingById.map((service) => [service.externalId, service]));
  const existingByName = await Service.find({
    $or: rows.map((row) => ({
      name: row.service_name.trim(),
      category: categoryFor(row.category),
    })),
  })
    .select('_id name category externalId')
    .lean();
  const byName = new Map(
    existingByName.map((service) => [`${service.category}\u0000${service.name}`, service])
  );
  const documents = [];

  for (const row of rows) {
    const externalId = sourceId('service', row.service_id);
    const name = row.service_name.trim();
    const category = categoryFor(row.category);
    if (byExternalId.has(externalId) || byName.has(`${category}\u0000${name}`)) continue;
    documents.push({
      externalId,
      name,
      title: name,
      category,
      description: 'Synthetic catalogue record from Sahulat_Data_Pack; pricing is illustrative.',
      minPrice: numberValue(row.min_price_pkr, 'service minimum price', 50),
      maxPrice: numberValue(row.max_price_pkr, 'service maximum price', 50),
      durationMinutes: 60,
      isActive: true,
      createdBy: null,
    });
  }

  await insertInChunks(Service, documents);
  const allServices = await Service.find({
    $or: [
      { externalId: { $in: externalIds } },
      ...rows.map((row) => ({
        name: row.service_name.trim(),
        category: categoryFor(row.category),
      })),
    ],
  })
    .select('_id externalId name category minPrice maxPrice')
    .lean();
  const bySourceId = new Map();
  for (const row of rows) {
    const externalId = sourceId('service', row.service_id);
    const service =
      allServices.find((item) => item.externalId === externalId) ||
      allServices.find(
        (item) =>
          item.name === row.service_name.trim() &&
          item.category === categoryFor(row.category)
      );
    if (!service) throw new Error('A service record could not be resolved after import.');
    bySourceId.set(row.service_id, service);
  }
  return { bySourceId, inserted: documents.length };
}

async function createProviderServices(pack, userMap, serviceMap) {
  const pairs = [];
  for (const provider of pack.providers) {
    const user = userMap.get(sourceId('provider', provider.provider_id));
    const service = serviceMap.get(provider.service_id);
    if (user && service) pairs.push({ provider: user._id, service: service._id, row: provider });
  }

  const existing = pairs.length
    ? await ProviderService.find({
        $or: pairs.map((pair) => ({ provider: pair.provider, service: pair.service })),
      })
        .select('_id provider service')
        .lean()
    : [];
  const existingKeys = new Set(
    existing.map((item) => `${String(item.provider)}:${String(item.service)}`)
  );
  const documents = pairs
    .filter((pair) => !existingKeys.has(`${String(pair.provider)}:${String(pair.service)}`))
    .map((pair) => ({
      provider: pair.provider,
      service: pair.service,
      price: Math.max(50, Math.round((serviceMap.get(pair.row.service_id).minPrice + serviceMap.get(pair.row.service_id).maxPrice) / 2)),
      areasServed: parseAreas(pair.row.areas_served),
      durationMinutes: 60,
      customDescription: 'Synthetic demo offering; provider verification is pending.',
      isActive: false,
    }));

  await insertInChunks(ProviderService, documents);
  const all = pairs.length
    ? await ProviderService.find({
        $or: pairs.map((pair) => ({ provider: pair.provider, service: pair.service })),
      })
        .select('_id provider service')
        .lean()
    : [];
  return {
    byPair: new Map(
      all.map((item) => [`${String(item.provider)}:${String(item.service)}`, item])
    ),
    inserted: documents.length,
  };
}

async function createBookings(
  pack,
  customerMap,
  providerMap,
  serviceMap,
  providerServiceMap
) {
  const externalIds = pack.bookings.map((row) => sourceId('booking', row.booking_id));
  const existing = await Booking.find({ externalId: { $in: externalIds } })
    .select('_id externalId trackingNumber')
    .lean();
  const existingExternalIds = new Set(existing.map((booking) => booking.externalId));
  const newRows = pack.bookings.filter(
    (row) => !existingExternalIds.has(sourceId('booking', row.booking_id))
  );
  const trackingNumbers = newRows.map((row) => trackingNumber(row.booking_id));
  const occupiedTrackingNumbers = await Booking.find({
    trackingNumber: { $in: trackingNumbers },
  })
    .select('trackingNumber')
    .lean();
  const occupied = new Set(occupiedTrackingNumbers.map((booking) => booking.trackingNumber));
  const reviewByBooking = new Map(pack.reviews.map((review) => [review.booking_id, review]));
  const documents = [];
  let skippedMissingUsers = 0;

  for (const row of newRows) {
    const customer = customerMap.get(sourceId('customer', row.customer_id));
    const provider = providerMap.get(sourceId('provider', row.provider_id));
    const service = serviceMap.get(row.service_id);
    if (!customer || !provider || !service) {
      skippedMissingUsers += 1;
      continue;
    }

    const track = trackingNumber(row.booking_id);
    if (occupied.has(track)) continue;
    const sourceStatus = row.status;
    const review = reviewByBooking.get(row.booking_id);
    const area = row.area.trim();

    documents.push({
      externalId: sourceId('booking', row.booking_id),
      trackingNumber: track,
      customer: customer._id,
      provider: provider._id,
      service: service._id,
      providerService:
        providerServiceMap.get(`${String(provider._id)}:${String(service._id)}`)?._id || null,
      category: service.category,
      isOpenRequest: false,
      area,
      address: `Synthetic data-pack record; no street address supplied. Area: ${area}`,
      notes: `Synthetic data-pack booking. Source status: ${sourceStatus}. No real service or payment occurred.`,
      scheduledAt: dateValue(row.scheduled_for, 'booking scheduled_for'),
      durationMinutes: 60,
      amount: numberValue(row.quoted_price_pkr, 'booking quoted price'),
      paymentStatus: 'Unpaid',
      status: STATUS_MAP.get(sourceStatus),
      statusHistory: [],
      hasReview: Boolean(review),
      reviewRating: review ? numberValue(review.rating, 'review rating', 1) : null,
      createdAt: dateValue(row.booked_at, 'booking booked_at'),
      updatedAt: dateValue(row.booked_at, 'booking booked_at'),
    });
  }

  await insertInChunks(Booking, documents);
  const allBookings = await Booking.find({
    externalId: { $in: externalIds },
  })
    .select('_id externalId customer provider service')
    .lean();
  const bySourceId = new Map(
    allBookings.map((booking) => [
      booking.externalId.slice(`${PREFIX}:booking:`.length),
      booking,
    ])
  );
  return {
    bySourceId,
    inserted: documents.length,
    skippedMissingUsers,
    skippedTrackingCollisions: newRows.length - documents.length - skippedMissingUsers,
  };
}

async function createReviews(pack, bookingMap) {
  const bookingIds = pack.reviews
    .map((row) => bookingMap.get(row.booking_id)?._id)
    .filter(Boolean);
  const existing = bookingIds.length
    ? await Review.find({ booking: { $in: bookingIds } }).select('booking').lean()
    : [];
  const existingBookingIds = new Set(existing.map((review) => String(review.booking)));
  const documents = [];
  let skippedMissingBookings = 0;

  for (const row of pack.reviews) {
    const booking = bookingMap.get(row.booking_id);
    if (!booking) {
      skippedMissingBookings += 1;
      continue;
    }
    if (existingBookingIds.has(String(booking._id))) continue;
    const comment = String(row.comment || '').trim();
    documents.push({
      booking: booking._id,
      customer: booking.customer,
      provider: booking.provider,
      service: booking.service,
      rating: numberValue(row.rating, 'review rating', 1),
      comment: `Synthetic dataset review: ${comment}`.slice(0, 600),
      createdAt: dateValue(row.reviewed_at, 'review reviewed_at'),
      updatedAt: dateValue(row.reviewed_at, 'review reviewed_at'),
    });
  }

  await insertInChunks(Review, documents);
  return { inserted: documents.length, skippedMissingBookings };
}

async function main() {
  const dataDirectory = argumentValue('--data-dir');
  const apply = process.argv.includes('--apply');
  const confirmLive = process.argv.includes('--confirm-live');
  const verifyEmail = argumentValue('--verify-email').trim().toLowerCase();

  if (!dataDirectory) {
    throw new Error('Pass --data-dir with the path to the pack clean/ folder.');
  }
  if (path.basename(path.resolve(dataDirectory)).toLowerCase() !== 'clean') {
    throw new Error('Only the pack clean/ folder can be imported.');
  }
  if (apply && (!confirmLive || !verifyEmail)) {
    throw new Error('Live import requires --confirm-live and --verify-email.');
  }

  const pack = loadPack(path.resolve(dataDirectory));
  const plan = {
    mode: apply ? 'additive-import' : 'dry-run',
    source: 'clean CSV files only',
    sourceCounts: {
      customers: pack.customers.length,
      providers: pack.providers.length,
      services: pack.services.length,
      bookings: pack.bookings.length,
      reviews: pack.reviews.length,
      paymentsExcluded: pack.paymentRowsExcluded,
    },
    mappings: {
      categoryAliases: { 'Bills & Top-ups': 'Bills', Education: 'Tutoring' },
      bookingStatusAliases: { Pending: 'Requested', 'No-show': 'Cancelled' },
      providers: 'Pending; no verification documents or active offerings imported',
      bookingPayments: 'Unpaid; no wallet transactions imported',
      sourceEmailsAndPhones: 'Not imported; synthetic reserved emails are used',
    },
    writesExistingRecords: false,
    deletesExistingRecords: false,
  };

  if (!apply) {
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured.');
  await mongoose.connect(process.env.MONGO_URI);
  const canary = await User.exists({ email: verifyEmail, role: 'Provider' });
  if (!canary) {
    throw new Error('The verification account was not found in this MongoDB database.');
  }

  const secret = crypto.randomBytes(32).toString('hex');
  const inaccessiblePasswordHash = await bcrypt.hash(secret, 12);
  const providerRatings = new Map();
  for (const review of pack.reviews) {
    const booking = pack.bookingById.get(review.booking_id);
    if (!booking) continue;
    const current = providerRatings.get(booking.provider_id) || { count: 0 };
    current.count += 1;
    providerRatings.set(booking.provider_id, current);
  }
  const [customers, providers] = await Promise.all([
    createUsers(pack.customers, 'Customer', inaccessiblePasswordHash),
    createUsers(pack.providers, 'Provider', inaccessiblePasswordHash, providerRatings),
  ]);
  const services = await createServices(pack.services);
  const providerServices = await createProviderServices(
    pack,
    providers.bySourceId,
    services.bySourceId
  );
  const bookings = await createBookings(
    pack,
    customers.bySourceId,
    providers.bySourceId,
    services.bySourceId,
    providerServices.byPair
  );
  const reviews = await createReviews(pack, bookings.bySourceId);

  console.log(
    JSON.stringify(
      {
        ...plan,
        inserted: {
          customers: customers.inserted,
          providers: providers.inserted,
          services: services.inserted,
          providerServices: providerServices.inserted,
          bookings: bookings.inserted,
          reviews: reviews.inserted,
        },
        skipped: {
          customerEmailCollisions: customers.skippedEmailCollisions,
          providerEmailCollisions: providers.skippedEmailCollisions,
          bookingsMissingImportedUsers: bookings.skippedMissingUsers,
          bookingTrackingNumberCollisions: bookings.skippedTrackingCollisions,
          reviewsMissingBookings: reviews.skippedMissingBookings,
        },
        authenticatedCanaryMatched: true,
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(`Data-pack import failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
