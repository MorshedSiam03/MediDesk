// First admin: npm run seed  (uses ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from .env)
import 'dotenv/config';
import mongoose from 'mongoose';
import User from './models/User.js';
import { checkPassword } from './utils/password.js';

const name = process.env.ADMIN_NAME || 'Admin';
const email = String(process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD || '';

if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
try {
  if (await User.exists({ email })) {
    console.log(`Admin ${email} already exists — nothing changed`);
  } else {
    checkPassword(password, { email, name });
    await User.create({ name, email, password, role: 'admin' });
    console.log(`Admin created: ${email}`);
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
