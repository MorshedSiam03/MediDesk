import mongoose from 'mongoose';

// Malaysia medical report (sample copy in the office's own design, not an FWCMS report).
// Text in CAPITALS, as printed on the PDF.
const text = (max) => ({ type: String, trim: true, uppercase: true, maxlength: max, default: '' });
const yesNo = { type: String, enum: ['YES', 'NO', ''], default: '' };

const medicalReportSchema = new mongoose.Schema(
  {
    mcRefNo: text(30),
    approvalDate: text(10), // DD/MM/YYYY
    validUntil: text(10), // DD/MM/YYYY

    name: { ...text(100), required: true },
    registrationNo: text(60),
    fatherName: text(100),
    gender: { type: String, enum: ['MALE', 'FEMALE', ''], default: '' },
    dateOfBirth: text(10), // DD/MM/YYYY, optional (in the QR code when there is one)
    age: text(3),
    passportNumber: { ...text(20), required: true },
    workerType: text(40),
    addressLine1: text(120),
    addressLine2: text(120),
    country: text(40),
    agencyName: text(100),
    agencyAddress: text(150),
    photo: { type: String, default: '' }, // data:image/jpeg;base64,... (already cut to the photo box)

    // Each disease / condition: YES = free from it
    results: {
      hivAids: yesNo,
      tb: yesNo,
      malaria: yesNo,
      leprosy: yesNo,
      chronic: yesNo,
      physical: yesNo,
      hepatitisC: yesNo,
      leishmaniasis: yesNo,
      syphilis: yesNo,
      hepatitisB: yesNo,
      chestXray: yesNo,
      tumor: yesNo,
      epilepsy: yesNo,
      mental: yesNo,
      filariasis: yesNo,
    },
    drugTest: { type: String, enum: ['NEGATIVE', 'POSITIVE', ''], default: '' },
    fit: { type: String, enum: ['FIT', 'UNFIT', ''], default: '' },
    additionalInfo: text(200),

    doctorName: text(80),
    doctorQualifications: text(120),
    doctorAddress: text(120),

    migramsForm: { type: mongoose.Schema.Types.ObjectId, ref: 'MigramsForm', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

medicalReportSchema.index({ passportNumber: 1 });
medicalReportSchema.index({ createdAt: -1 });

export default mongoose.model('MedicalReport', medicalReportSchema);
