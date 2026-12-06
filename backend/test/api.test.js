import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { connectDB, disconnectDB } from '../config/db.js';
import vercelHandler, { createBackendApp, attachSocketIO } from '../app.js';
import Booking from '../model/Booking.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-at-least-32-chars-long';
process.env.ADMIN_INVITE_CODE = process.env.ADMIN_INVITE_CODE || 'TEST-ADMIN-INVITE-2026';

let server;
let io;
let app;
let adminToken;
let customerToken;
let customer2Token;
let approvedProviderToken;
let approvedProvider2Token;
let pendingProviderToken;

let approvedProviderId;
let homeServiceCatalogue;
let healthServiceCatalogue;
let homeOffering;
let healthOffering;

describe('Sahulat Backend Security, Lifecycle, Wallet, Availability & Reviews API Tests', () => {
  before(async () => {
    await connectDB();
    app = createBackendApp({ mountApiFallback: true });
    server = http.createServer(app);
    io = attachSocketIO(server);

    const badAdmin = await request(app).post('/api/auth/register-admin').send({
      name: 'Bad Admin',
      email: 'badadmin@test.pk',
      password: 'Password123!',
      adminInviteCode: 'WRONG-CODE',
    });
    assert.equal(badAdmin.status, 403);

    const adminRes = await request(app).post('/api/auth/register-admin').send({
      name: 'Test Admin',
      email: 'admin.test@sahulat.pk',
      password: 'Password123!',
      adminInviteCode: process.env.ADMIN_INVITE_CODE,
    });
    assert.equal(adminRes.status, 201);
    adminToken = adminRes.body.token;

    const escalationRes = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@test.pk',
      password: 'Password123!',
      role: 'Admin',
    });
    assert.equal(escalationRes.status, 403);

    const cust1Res = await request(app).post('/api/auth/register').send({
      name: 'Customer One',
      email: 'cust1@test.pk',
      password: 'Password123!',
      area: 'Gulshan-e-Iqbal, Karachi',
    });
    assert.equal(cust1Res.status, 201);
    customerToken = cust1Res.body.token;

    const cust2Res = await request(app).post('/api/auth/register').send({
      name: 'Customer Two',
      email: 'cust2@test.pk',
      password: 'Password123!',
      area: 'Gulshan-e-Iqbal, Karachi',
    });
    assert.equal(cust2Res.status, 201);
    customer2Token = cust2Res.body.token;

    const prov1Res = await request(app).post('/api/auth/register-provider').send({
      name: 'Provider One',
      email: 'prov1@test.pk',
      password: 'Password123!',
      category: 'Home Services',
      areasServed: ['Gulshan-e-Iqbal, Karachi'],
    });
    assert.equal(prov1Res.status, 201);
    approvedProviderToken = prov1Res.body.token;
    approvedProviderId = prov1Res.body.user._id;

    const prov2Res = await request(app).post('/api/auth/register-provider').send({
      name: 'Provider Two',
      email: 'prov2@test.pk',
      password: 'Password123!',
      category: 'Home Services',
      areasServed: ['Gulshan-e-Iqbal, Karachi'],
    });
    assert.equal(prov2Res.status, 201);
    approvedProvider2Token = prov2Res.body.token;

    const pendRes = await request(app).post('/api/auth/register-provider').send({
      name: 'Pending Provider',
      email: 'pending@test.pk',
      password: 'Password123!',
      category: 'Home Services',
      areasServed: ['Gulshan-e-Iqbal, Karachi'],
    });
    assert.equal(pendRes.status, 201);
    pendingProviderToken = pendRes.body.token;

    await request(app)
      .patch(`/api/admin/providers/${prov1Res.body.user._id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Approved' })
      .expect(200);

    await request(app)
      .patch(`/api/admin/providers/${prov2Res.body.user._id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Approved' })
      .expect(200);

    const svc1 = await request(app)
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'AC Service',
        category: 'Home Services',
        description: 'Complete split AC jet wash and maintenance.',
        minPrice: 1500,
        maxPrice: 4000,
        durationMinutes: 60,
      })
      .expect(201);
    homeServiceCatalogue = svc1.body.service;

    const svc2 = await request(app)
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Home GP Visit',
        category: 'Health',
        description: 'Home physician visit and vital checkup.',
        minPrice: 2000,
        maxPrice: 5000,
        durationMinutes: 45,
      })
      .expect(201);
    healthServiceCatalogue = svc2.body.service;

    const badPrice = await request(app)
      .post('/api/providers/services')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        serviceId: homeServiceCatalogue._id,
        price: 99999,
        areasServed: ['Gulshan-e-Iqbal, Karachi'],
      });
    assert.equal(badPrice.status, 422);

    const off1 = await request(app)
      .post('/api/providers/services')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        serviceId: homeServiceCatalogue._id,
        price: 2500,
        areasServed: ['Gulshan-e-Iqbal, Karachi'],
      })
      .expect(201);
    homeOffering = off1.body.service;

    const off2 = await request(app)
      .post('/api/providers/services')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        serviceId: healthServiceCatalogue._id,
        price: 3000,
        areasServed: ['Gulshan-e-Iqbal, Karachi'],
      })
      .expect(201);
    healthOffering = off2.body.service;
  });

  after(async () => {
    if (io) {
      await new Promise((resolve) => io.close(() => resolve()));
    }
    if (server?.listening) {
      await new Promise((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
  });

  it('serves the health endpoint through the Vercel handler', async () => {
    await request(vercelHandler)
      .get('/api/health')
      .expect(200, { ok: true, service: 'sahulat-api' });
  });

  it('enforces 401 without token and 403 for wrong role while keeping dynamic /meta public', async () => {
    await request(app).get('/api/bookings').expect(401);
    await request(app).get('/api/wallet').expect(401);
    await request(app).get('/api/admin/stats').expect(401);

    const publicMetaRes = await request(app).get('/api/meta/categories').expect(200);
    assert.ok(publicMetaRes.body.categories.includes('Home Services'));

    const previewRes = await request(app).get('/api/meta/marketplace-preview').expect(200);
    assert.ok(previewRes.body.stats.verifiedProvidersCount >= 2);
    assert.ok(Array.isArray(previewRes.body.featuredOfferings));
    if (previewRes.body.featuredOfferings.length > 0) {
      assert.equal(previewRes.body.featuredOfferings[0].provider.email, undefined);
      assert.equal(previewRes.body.featuredOfferings[0].provider.phone, undefined);
    }

    await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .expect(403);

    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
        address: 'House 10, Gulshan-e-Iqbal, Karachi',
      })
      .expect(403);
  });

  it('uploads provider CNIC/certificate document using local storage fallback when Cloudinary is absent', async () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploadRes = await request(app)
      .post('/api/providers/documents')
      .set('Authorization', `Bearer ${pendingProviderToken}`)
      .attach('documents', validPng, {
        filename: 'cnic-front.png',
        contentType: 'image/png',
      })
      .expect(200);

    assert.equal(uploadRes.body.documents.length, 1);
    assert.ok(
      uploadRes.body.documents[0].url.startsWith('/uploads/') ||
        uploadRes.body.documents[0].url.startsWith('http')
    );
  });

  it('blocks statusHistory edits/deletes, prevents deleting bookings, and serves non-PII public QR tracking', async () => {
    const futureSlot = new Date(Date.now() + 10 * 3600 * 1000).toISOString();
    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: futureSlot,
        address: 'House 22, Block 13-D, Gulshan-e-Iqbal, Karachi',
        notes: 'Private customer note',
      })
      .expect(201);

    const bookingId = createRes.body.booking._id;
    const trackingNumber = createRes.body.booking.trackingNumber;

    // Customer 2 cannot view Customer 1's booking
    await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .expect(403);

    // Public QR tracking returns limited non-PII fields without auth
    const pubTrack = await request(app)
      .get(`/api/bookings/public-track/${trackingNumber}`)
      .expect(200);
    assert.equal(pubTrack.body.tracking.trackingNumber, trackingNumber);
    assert.equal(pubTrack.body.tracking.customer, undefined);
    assert.equal(pubTrack.body.tracking.address, undefined);
    assert.equal(pubTrack.body.tracking.notes, undefined);

    // Direct overwrite / pull / save mutation / delete must all throw
    await assert.rejects(
      Booking.findOneAndUpdate(
        { _id: bookingId },
        { $set: { 'statusHistory.0.note': 'tampered' } }
      )
    );
    await assert.rejects(
      Booking.updateOne({ _id: bookingId }, { $pull: { statusHistory: {} } })
    );
    const doc = await Booking.findById(bookingId);
    doc.statusHistory[0].note = 'edited-in-memory';
    await assert.rejects(doc.save());
    await assert.rejects(Booking.deleteOne({ _id: bookingId }));
  });

  it('handles parallel idempotent payments, completes booking, aggregates provider review ratings, and prevents duplicate reviews', async () => {
    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        address: 'House 30, Block 13-D, Gulshan-e-Iqbal, Karachi',
      })
      .expect(201);

    const bookingId = createRes.body.booking._id;
    const idemKey = `parallel-idem-${Date.now()}`;

    const beforeWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const [p1, p2, p3] = await Promise.all([
      request(app)
        .post('/api/wallet/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', idemKey)
        .send({ bookingId }),
      request(app)
        .post('/api/wallet/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', idemKey)
        .send({ bookingId }),
      request(app)
        .post('/api/wallet/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', idemKey)
        .send({ bookingId }),
    ]);

    assert.equal(p1.status, 200);
    assert.equal(p2.status, 200);
    assert.equal(p3.status, 200);

    const receipts = new Set([
      p1.body.transaction.receiptNumber,
      p2.body.transaction.receiptNumber,
      p3.body.transaction.receiptNumber,
    ]);
    assert.equal(receipts.size, 1);

    const afterWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    assert.equal(afterWallet.body.walletBalance, beforeWallet.body.walletBalance - 2500);

    // Review rejected before Completion
    await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, comment: 'Too early' })
      .expect(409);

    // Advance booking through full lifecycle
    for (const status of ['Accepted', 'On the way', 'In Progress', 'Completed']) {
      await request(app)
        .patch(`/api/bookings/${bookingId}/status`)
        .set('Authorization', `Bearer ${approvedProviderToken}`)
        .send({ status })
        .expect(200);
    }

    // Submit review after Completion
    const revRes = await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 5, comment: 'Excellent AC cleaning and punctual visit.' })
      .expect(201);
    assert.equal(revRes.body.ratingAverage, 5);
    assert.equal(revRes.body.ratingCount, 1);

    // Duplicate review rejected
    await request(app)
      .post(`/api/bookings/${bookingId}/review`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ rating: 4 })
      .expect(409);

    const provReviews = await request(app)
      .get(`/api/providers/${approvedProviderId}/reviews`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    assert.equal(provReviews.body.reviews.length, 1);
    assert.equal(provReviews.body.ratingAverage, 5);

    // Verify Provider unread notifications & mark-as-read
    const notifBefore = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .expect(200);
    assert.ok(notifBefore.body.unreadCount > 0);

    const markRes = await request(app)
      .patch('/api/notifications/read')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({ all: true })
      .expect(200);
    assert.equal(markRes.body.unreadCount, 0);
  });

  it('enforces provider availability calendar, prevents overlapping slot conflicts, and toggles offerings', async () => {
    const slotDate = new Date(Date.now() + 72 * 3600 * 1000);
    slotDate.setHours(14, 0, 0, 0);

    await request(app)
      .patch('/api/providers/me/availability')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        startTime: '09:00',
        endTime: '20:00',
        isAcceptingBookings: true,
      })
      .expect(200);

    // Booking outside working hours rejected
    const offHourDate = new Date(slotDate);
    offHourDate.setHours(22, 30, 0, 0);
    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: offHourDate.toISOString(),
        address: 'House 44, Gulshan-e-Iqbal, Karachi',
      })
      .expect(422);

    // Valid slot succeeds
    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: slotDate.toISOString(),
        address: 'House 44, Gulshan-e-Iqbal, Karachi',
      })
      .expect(201);

    // Busy slots API reflects booked interval
    const busyRes = await request(app)
      .get(`/api/providers/${approvedProviderId}/busy-slots`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    assert.ok(busyRes.body.busySlots.length >= 1);

    // Overlapping slot fails with 409 conflict
    await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: new Date(slotDate.getTime() + 15 * 60 * 1000).toISOString(),
        address: 'House 45, Gulshan-e-Iqbal, Karachi',
      })
      .expect(409);

    // Pausing provider offering works
    const toggleRes = await request(app)
      .patch(`/api/providers/services/${homeOffering._id}`)
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({ isActive: false })
      .expect(200);
    assert.equal(toggleRes.body.service.isActive, false);

    await request(app)
      .patch(`/api/providers/services/${homeOffering._id}`)
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({ isActive: true })
      .expect(200);

    await request(app)
      .patch('/api/providers/me/availability')
      .set('Authorization', `Bearer ${approvedProviderToken}`)
      .send({
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        startTime: '00:00',
        endTime: '23:59',
        isAcceptingBookings: true,
      })
      .expect(200);
  });

  it('prevents two providers from accepting the same open booking (409 conflict) and blocks Pending providers', async () => {
    const openRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: homeServiceCatalogue._id,
        area: 'Gulshan-e-Iqbal, Karachi',
        scheduledAt: new Date(Date.now() + 96 * 3600 * 1000).toISOString(),
        address: 'Flat 4, Block 13-D, Gulshan-e-Iqbal, Karachi',
      })
      .expect(201);

    const openId = openRes.body.booking._id;

    await request(app)
      .patch(`/api/bookings/${openId}/status`)
      .set('Authorization', `Bearer ${pendingProviderToken}`)
      .send({ status: 'Accepted' })
      .expect(403);

    const [r1, r2] = await Promise.all([
      request(app)
        .patch(`/api/bookings/${openId}/status`)
        .set('Authorization', `Bearer ${approvedProviderToken}`)
        .send({ status: 'Accepted', note: 'Provider 1 claiming' }),
      request(app)
        .patch(`/api/bookings/${openId}/status`)
        .set('Authorization', `Bearer ${approvedProvider2Token}`)
        .send({ status: 'Accepted', note: 'Provider 2 claiming' }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
  });

  it('applies PKR 200 late cancellation fee for Home Services (<2h) and full refund for Health', async () => {
    const homeLateRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        providerServiceId: homeOffering._id,
        scheduledAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        address: 'House 8, Gulshan-e-Iqbal, Karachi',
      })
      .expect(201);

    const lateBookingId = homeLateRes.body.booking._id;
    await request(app)
      .post('/api/wallet/pay')
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', `late-pay-${Date.now()}`)
      .send({ bookingId: lateBookingId })
      .expect(200);

    const cancelLate = await request(app)
      .patch(`/api/bookings/${lateBookingId}/status`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ status: 'Cancelled', note: 'Last minute change' })
      .expect(200);

    assert.equal(cancelLate.body.cancellationFee, 200);
    assert.equal(cancelLate.body.refundAmount, 2300);

    const healthLateRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        providerServiceId: healthOffering._id,
        scheduledAt: new Date(Date.now() + 35 * 60 * 1000).toISOString(),
        address: 'House 8, Gulshan-e-Iqbal, Karachi',
      })
      .expect(201);

    const healthId = healthLateRes.body.booking._id;
    await request(app)
      .post('/api/wallet/pay')
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', `health-pay-${Date.now()}`)
      .send({ bookingId: healthId })
      .expect(200);

    const cancelHealth = await request(app)
      .patch(`/api/bookings/${healthId}/status`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ status: 'Cancelled' })
      .expect(200);

    assert.equal(cancelHealth.body.cancellationFee, 0);
    assert.equal(cancelHealth.body.refundAmount, 3000);
  });
});
