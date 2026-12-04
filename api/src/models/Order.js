import mongoose from 'mongoose';

// An order is a reservation request ("apartado"). Creating it does NOT mean the
// customer paid: only Daniel confirms payment, after checking the bank or
// receiving cash. A transfer receipt sent by WhatsApp changes nothing here.
export const ORDER_STATUS = ['pending', 'confirmed', 'cancelled'];
export const PAYMENT_METHODS = ['transfer', 'cash'];

const orderSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // shown to the customer
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    // Snapshot so the order stays readable even if the item is edited later.
    itemRef: { type: String, required: true },
    itemTitle: { type: String, required: true },
    priceCordobas: { type: Number, required: true },

    customerName: { type: String, required: true, trim: true, maxlength: 80 },
    customerPhone: { type: String, required: true, trim: true, maxlength: 30 },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    customerNote: { type: String, trim: true, maxlength: 300, default: '' },

    status: { type: String, enum: ORDER_STATUS, default: 'pending', index: true },
    confirmedAt: Date,
    cancelledAt: Date,
  },
  { timestamps: true },
);

export const Order = mongoose.model('Order', orderSchema);
