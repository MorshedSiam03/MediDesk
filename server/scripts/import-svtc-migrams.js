// Copy the MiGRAMS forms saved in SVTC into MediDesk (run once, when moving).
//   SVTC_MONGODB_URI=mongodb://.../svtc npm run import-svtc
// Forms whose passport number is already in MediDesk are skipped. The creator is set to
// the MediDesk user with the same email, if there is one.
import 'dotenv/config';
import mongoose from 'mongoose';
import MigramsForm from '../src/models/MigramsForm.js';
import User from '../src/models/User.js';

const from = process.env.SVTC_MONGODB_URI;
if (!from) {
  console.error('Set SVTC_MONGODB_URI (the SVTC database) first');
  process.exit(1);
}

const svtc = await mongoose.createConnection(from).asPromise();
await mongoose.connect(process.env.MONGODB_URI);
try {
  const [forms, svtcUsers, ours] = await Promise.all([
    svtc.db.collection('migramsforms').find().toArray(),
    svtc.db.collection('users').find({}, { projection: { email: 1 } }).toArray(),
    User.find().select('email').lean(),
  ]);
  const emailOf = new Map(svtcUsers.map((u) => [String(u._id), u.email]));
  const idByEmail = new Map(ours.map((u) => [u.email, u._id]));
  const who = (id) => idByEmail.get(emailOf.get(String(id))) || null;

  let added = 0;
  let skipped = 0;
  for (const f of forms) {
    if (await MigramsForm.exists({ passportNumber: f.passportNumber })) {
      skipped++;
      continue;
    }
    const { _id, __v, createdBy, updatedBy, ...rest } = f;
    await MigramsForm.collection.insertOne({ ...rest, _id, createdBy: who(createdBy), updatedBy: who(updatedBy) });
    added++;
  }
  console.log(`SVTC forms: ${forms.length} · copied ${added} · already here ${skipped}`);
} finally {
  await svtc.close();
  await mongoose.disconnect();
}
