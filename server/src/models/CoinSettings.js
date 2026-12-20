import mongoose from 'mongoose';

// One document: how coins are sold (price, offer, packages) and where to send the money.
const methodSchema = new mongoose.Schema(
  {
    key: { type: String, enum: ['bkash', 'nagad', 'rocket', 'upay'], required: true },
    on: { type: Boolean, default: false },
    number: { type: String, trim: true, maxlength: 20, default: '' },
    // How to send: Send Money (Personal), Cash Out (Agent) or Payment (Merchant)
    type: { type: String, enum: ['personal', 'agent', 'merchant'], default: 'personal' },
  },
  { _id: false }
);

const coinSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    regularPrice: { type: Number, default: 10, min: 1, max: 10000 }, // ৳ per coin
    offerOn: { type: Boolean, default: true },
    offerPrice: { type: Number, default: 5, min: 1, max: 10000 }, // ৳ per coin while the offer is on
    offerLabel: { type: String, trim: true, maxlength: 40, default: 'Special offer' },
    offerEnds: { type: Date, default: null }, // after this the regular price (null = until turned off)
    minCoins: { type: Number, default: 10, min: 1, max: 100000 },
    maxCoins: { type: Number, default: 5000, min: 1, max: 100000 },
    packages: { type: [Number], default: [20, 50, 100, 200, 500] },
    // Extra coins for a big order: paying bonusMin ৳ or more gives bonusPercent % more coins
    bonusOn: { type: Boolean, default: true },
    bonusMin: { type: Number, default: 1000, min: 1, max: 1000000 },
    bonusPercent: { type: Number, default: 10, min: 1, max: 100 },
    methods: {
      type: [methodSchema],
      default: () => [{ key: 'bkash' }, { key: 'nagad' }, { key: 'rocket' }, { key: 'upay' }],
    },
    note: { type: String, trim: true, maxlength: 300, default: '' }, // shown to buyers (e.g. office hours)
  },
  { timestamps: true }
);

export default mongoose.model('CoinSettings', coinSettingsSchema);
