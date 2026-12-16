import mongoose from 'mongoose';

// One document: the clinic's own branding and the defaults for new medical reports.
const text = (max) => ({ type: String, trim: true, maxlength: max, default: '' });

const reportSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    clinicName: text(80),
    logo: { type: String, default: '' }, // data:image/png|jpeg;base64,...
    logoRight: { type: String, default: '' }, // second logo, top right
    centerImage: { type: String, default: '' }, // picture in the middle, where the sample has "FWCMS"
    centerFaint: { type: Boolean, default: true }, // light, like a watermark
    sponsorLogo: { type: String, default: '' }, // "Sponsored by" logo, bottom centre
    doctorName: text(80),
    doctorQualifications: text(120),
    doctorRegNo: text(60), // printed in the seal box
    doctorAddress: text(120),
    signature: { type: String, default: '' }, // the doctor's own signature image
    seal: { type: String, default: '' }, // the doctor's seal (stamp) image
    agencyName: text(100),
    agencyAddress: text(150),
    validityMonths: { type: Number, default: 3, min: 1, max: 24 },
    seq: { type: Number, default: 0 }, // last MC Ref. No number
    regCode: { type: String, trim: true, maxlength: 10, default: '350' }, // 2nd part of the registration no
    regSeq: { type: Number, default: 0 }, // last registration no serial (its last part)
  },
  { timestamps: true }
);

export default mongoose.model('ReportSettings', reportSettingsSchema);
