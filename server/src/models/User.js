import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = ['admin', 'staff'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 8, select: false },
    // admin = everything (users, delete forms, activity log); staff = make and edit forms
    role: { type: String, enum: ROLES, default: 'staff' },
    active: { type: Boolean, default: true },
    // Profile picture: a small data: URL (routes/auth.js PUT /me/avatar)
    avatar: { type: String, default: '', maxlength: 80000 },
    // Staff spend 1 credit to make a new MiGRAMS form or Malaysia report; an admin gives them. Admins need none.
    credits: { type: Number, default: 0, min: 0 },
    // The user's own recruiting agency, filled into each new form (they can change it there; what they
    // save last is kept here for next time). MiGRAMS forms and medical reports keep theirs apart.
    agency: {
      name: { type: String, trim: true, uppercase: true, maxlength: 100, default: '' },
      regNo: { type: String, trim: true, uppercase: true, maxlength: 30, default: '' },
      inCharge: { type: String, trim: true, uppercase: true, maxlength: 100, default: '' },
      contact: { type: String, trim: true, uppercase: true, maxlength: 30, default: '' },
    },
    reportAgency: {
      name: { type: String, trim: true, uppercase: true, maxlength: 100, default: '' },
      address: { type: String, trim: true, uppercase: true, maxlength: 150, default: '' },
    },
    // Wafid booking (GCC medical): what every candidate of this user is booked with, until they change it.
    // country / traveledCountry are Wafid's codes (BD, SA), city is Wafid's city id (80 = Dhaka).
    wafid: {
      country: { type: String, trim: true, maxlength: 10, default: 'BD' },
      city: { type: String, trim: true, maxlength: 10, default: '80' },
      traveledCountry: { type: String, trim: true, maxlength: 10, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 320, default: '' },
      phone: { type: String, trim: true, maxlength: 14, default: '' },
    },
    // The parts of MediDesk this user may use (utils/modules.js). Not set (users made before this) = all of them.
    modules: { type: [String], default: undefined },
    // Changing the password logs out every device: tokens issued before this moment stop working
    passwordChangedAt: { type: Date, default: null },
    // "Log out on all devices" adds 1: tokens made with an older number stop working
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

export default mongoose.model('User', userSchema);
