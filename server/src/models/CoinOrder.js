import mongoose from 'mongoose';

// A user's request to buy coins: they sent the money (bKash etc.) and gave the transaction ID.
// An admin checks the payment and approves it (the coins are added then) or rejects it.
const coinOrderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, trim: true, default: '' }, // as it was when ordered
    userEmail: { type: String, trim: true, default: '' },
    coins: { type: Number, required: true, min: 1, max: 100000 },
    unitPrice: { type: Number, required: true }, // ৳ per coin when ordered (the offer price if it was on)
    regularPrice: { type: Number, required: true },
    amount: { type: Number, required: true }, // ৳ to pay = coins × unitPrice
    bonus: { type: Number, default: 0 }, // free extra coins for a big order (given on approval with the coins)
    offer: { type: Boolean, default: false },
    method: { type: String, enum: ['bkash', 'nagad', 'rocket', 'upay'], required: true },
    payTo: { type: String, trim: true, default: '' }, // the number the money was to be sent to
    senderNumber: { type: String, trim: true, maxlength: 20, required: true },
    trxId: { type: String, trim: true, uppercase: true, maxlength: 30, required: true },
    note: { type: String, trim: true, maxlength: 200, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
    // The admin's answer
    coinsGiven: { type: Number, default: 0 }, // may differ from coins (e.g. a different amount was paid)
    reason: { type: String, trim: true, maxlength: 200, default: '' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedByName: { type: String, trim: true, default: '' },
    decidedAt: { type: Date, default: null },
    balanceAfter: { type: Number, default: null },
  },
  { timestamps: true }
);

coinOrderSchema.index({ status: 1, createdAt: -1 });
coinOrderSchema.index({ user: 1, createdAt: -1 });
coinOrderSchema.index({ method: 1, trxId: 1 });

export default mongoose.model('CoinOrder', coinOrderSchema);
