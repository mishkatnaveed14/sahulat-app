import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

export async function generateTrackingNumber() {
  const year = new Date().getFullYear();
  const key = `booking_${year}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  const padded = String(counter.seq).padStart(4, '0');
  return `SH-${year}-${padded}`;
}

export async function generateReceiptNumber() {
  const year = new Date().getFullYear();
  const key = `receipt_${year}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  const padded = String(counter.seq).padStart(5, '0');
  return `RCP-${year}-${padded}`;
}
