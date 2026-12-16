import mongoose from 'mongoose';

// MiGRAMS "Foreign Workers Information for Malaysia" form: worker + next of kin.
// A. Agency info: stored on each form. Old forms without it print the template's own agency (MANGROVE CAREER LINK).
const text = (max) => ({ type: String, trim: true, uppercase: true, maxlength: max, default: '' });

const migramsFormSchema = new mongoose.Schema(
  {
    // A. Recruitment Agency Information
    agencyName: text(100),
    agencyRegNo: text(30),
    agencyInCharge: text(100),
    agencyContact: text(30),
    // B. Workers Information
    name: { ...text(100), required: true },
    passportNumber: { ...text(20), required: true },
    dateOfBirth: text(20), // DD/MM/YYYY, as printed on the PDF
    gender: { type: String, enum: ['MALE', 'FEMALE', ''], default: '' },
    address: text(250),
    phone: text(30),
    fatherName: text(100),
    // C. Next of Kin Information
    kinName: text(100),
    kinRelationship: text(40),
    kinPhone: text(30),
    kinGender: { type: String, enum: ['MALE', 'FEMALE', ''], default: '' },
    kinAddress: text(250),
    kinDobEnglish: text(20),
    kinDobLocal: text(30),
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

migramsFormSchema.index({ passportNumber: 1 });
migramsFormSchema.index({ createdAt: -1 });

export default mongoose.model('MigramsForm', migramsFormSchema);
