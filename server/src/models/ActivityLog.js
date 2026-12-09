import mongoose from 'mongoose';

// Who did what, when. Written by utils/activity.js; never edited.
const activitySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '' }, // kept even if the user is deleted later
    role: { type: String, default: '' },
    action: { type: String, required: true }, // e.g. 'student.update', 'transaction.void'
    entityType: { type: String, default: '' }, // student | transaction | agent | user | auth
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    label: { type: String, default: '' }, // human name of the thing, e.g. "RAHIM (A1234567)"
    // Other records this touches (e.g. the student / agent of a payment) so it shows in their history
    related: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
    details: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ createdAt: -1 });
activitySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
activitySchema.index({ related: 1, createdAt: -1 });
activitySchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('ActivityLog', activitySchema);
