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
    // Who sent the candidate (an agent's name), if given: goes on the copied booking details
    reference: { type: String, trim: true, maxlength: 80, default: '' }, // as typed (not upper case)
    // Wafid's profession id (76 Worker, 59 House Maid); empty = by gender
    profession: { type: String, trim: true, match: [/^(\d{1,4})?$/, 'Choose a profession'], default: '' },
    // Wafid's visa type (wv Work, fv Family, sv Study, hu Hajj & Umrah work)
    visaType: { type: String, enum: ['wv', 'fv', 'sv', 'hu', ''], default: 'wv' }, // '' (saved before it existed) = Work Visa
    // The booking's payment page on Wafid, after "Create Pay Link"
    payLink: { type: String, trim: true, maxlength: 300, match: [/^(https:\/\/(www\.)?wafid\.com\/\S*)?$/, 'Not a Wafid link'], default: '' },
    // When the pay link was made (the Wafid booking list is sorted by it), and where for: the Settings then
    // (Wafid's country code, city id and country travelling to)
    linkedAt: { type: Date, default: null },
    // "Create Pay Link" took a credit at this time and no link has come yet (given back if it fails)
    linkCharge: { type: Date, default: null },
    // "Fill on Wafid" took a credit for this tab (job id f…) at this time, and Wafid's form has not said it was filled
    // yet: given back if it was not (POST /refund kind fill); taken out once it was (POST /filled)
    fillCharges: { type: [{ _id: false, job: String, at: Date }], default: [] },
    linkCountry: { type: String, trim: true, match: [/^([A-Z]{2,3})?$/, 'Country code'], default: '' },
    linkCity: { type: String, trim: true, match: [/^(\d{1,6})?$/, 'City id'], default: '' },
    linkTravel: { type: String, trim: true, match: [/^([A-Z]{2,3})?$/, 'Country code'], default: '' },
    // The medical center Wafid gave this booking, read from its pay page (shown under the name in the list)
    linkCenter: { type: String, trim: true, maxlength: 200, default: '' },
    // What Wafid showed when the link was opened after its time: its slip or medical center (complete) or "This payment session has expired"
    linkStatus: { type: String, enum: ['', 'complete', 'expired'], default: '' },
    // When that was read (an "expired" without it was saved before the 10 minutes check: read again)
    linkCheckedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

wafidCandidateSchema.index({ createdBy: 1, passportNumber: 1 }, { unique: true });
wafidCandidateSchema.index({ linkedAt: -1 });

export default mongoose.model('WafidCandidate', wafidCandidateSchema);
