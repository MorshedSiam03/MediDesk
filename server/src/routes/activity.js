import { Router } from 'express';
import ActivityLog from '../models/ActivityLog.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { asyncHandler, escapeRegex } from '../utils/helpers.js';

const router = Router();
router.use(protect, adminOnly);

// GET /api/activity?q=&page=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = 30;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ userName: re }, { label: re }, { details: re }, { action: re }];
    }
    const [items, total] = await Promise.all([
      ActivityLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ActivityLog.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  })
);

export default router;
