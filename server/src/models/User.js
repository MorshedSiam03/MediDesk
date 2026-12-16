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
    // Changing the password logs out every device: tokens issued before this moment stop working
    passwordChangedAt: { type: Date, default: null },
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
