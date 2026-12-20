import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { connectDB } from './config/db.js';
import { notFound, errorHandler } from './middleware/error.js';
import { rejectInjection, noStore } from './middleware/security.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import dashboardRoutes from './routes/dashboard.js';
import activityRoutes from './routes/activity.js';
import migramsRoutes from './routes/migrams.js';
import reportRoutes from './routes/reports.js';
import wafidRoutes from './routes/wafid.js';
import coinRoutes from './routes/coins.js';

for (const key of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[key]) {
    console.error(`Missing env var: ${key}`);
    process.exit(1);
  }
}
// A short or sample JWT secret can be guessed, and then anyone can make a login token
if (process.env.JWT_SECRET.length < 32 || /change_this/i.test(process.env.JWT_SECRET)) {
  console.warn('[security] JWT_SECRET is short or the sample one: set a long random one (see .env.example)');
}

const app = express();
app.set('trust proxy', 1); // behind Nginx on the VPS
app.disable('x-powered-by');
// ?a[b]=c stays the text "c" under a[b], never an object: no {$ne: …} from the address bar
app.set('query parser', 'simple');

const allowedOrigins = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim()).filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // The API only answers JSON and PDFs: nothing may run, load or frame anything from it
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] } },
    frameguard: { action: 'deny' },
    strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true },
  })
);
app.use((_req, res, next) => {
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      const err = new Error('Not allowed by CORS');
      err.status = 403;
      cb(err);
    },
  })
);
// gzip JSON / text: smaller responses on slow mobile data
app.use(compression({ threshold: 1024 }));
app.use('/api/migrams/scan', express.json({ limit: '12mb' })); // passport images (base64)
app.use('/api/wafid/scan', express.json({ limit: '12mb' }));
app.use('/api/reports', express.json({ limit: '4mb' })); // worker photo, clinic logo, signature (base64)
app.use(express.json({ limit: '1mb' }));
app.use('/api', noStore, rejectInjection);
if (process.env.NODE_ENV !== 'test') app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'medidesk' }));

// Whole API: stops scripts that flood the server. Generous, because the office shares one IP.
app.use(
  '/api',
  rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 2000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Please wait a few minutes.' },
  })
);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/migrams', migramsRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/wafid', wafidRoutes);
app.use('/api/coins', coinRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5002;
const HOST = process.env.HOST || undefined; // VPS: 127.0.0.1 so only Nginx can reach it
connectDB(process.env.MONGODB_URI)
  .then(() => app.listen(PORT, HOST, () => console.log(`MediDesk API running on port ${PORT}`)))
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
