import mongoose from 'mongoose';

// A candidate's details for the Wafid (GCC medical) booking form, kept per user and passport so they need
// typing (or scanning) only once. firstName = the passport's Given names, lastName = its Surname.
const text = (max) => ({ type: String, trim: true, uppercase: true, maxlength: max, default: '' });
const date = { type: String, trim: true, match: [/^(\d{2}\/\d{2}\/\d{4})?$/, 'Use DD/MM/YYYY'], default: '' };

const wafidCandidateSchema = new mongoose.Schema(
  {
    passportNumber: { ...text(20), required: true },
    firstName: text(50),
    lastName: text(50),
    dateOfBirth: date,
    gender: { type: String, enum: ['male', 'female', ''], default: '' },
    maritalStatus: { type: String, enum: ['married', 'unmarried', ''], default: '' },
    passportIssueDate: date,
    passportIssuePlace: text(50),
    passportExpiryDate: date,
    nationalId: text(50),
    // Wafid's profession id (76 Worker, 59 House Maid); empty = by gender
    profession: { type: String, trim: true, match: [/^(\d{1,4})?$/, 'Choose a profession'], default: '' },
    // Wafid's visa type (wv Work, fv Family, sv Study, hu Hajj & Umrah work)
    visaType: { type: String, enum: ['wv', 'fv', 'sv', 'hu', ''], default: 'wv' }, // '' (saved before it existed) = Work Visa
    // The booking's payment page on Wafid, after "Create Pay Link"
    payLink: { type: String, trim: true, maxlength: 300, match: [/^(https:\/\/(www\.)?wafid\.com\/\S*)?$/, 'Not a Wafid link'], default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

wafidCandidateSchema.index({ createdBy: 1, passportNumber: 1 }, { unique: true });

export default mongoose.model('WafidCandidate', wafidCandidateSchema);
