import { Router } from 'express';
import MigramsForm from '../models/MigramsForm.js';
import ActivityLog from '../models/ActivityLog.js';
import { protect, isAdmin, ownFilter } from '../middleware/auth.js';
import { asyncHandler } from '../utils/helpers.js';
import { bdDayStart, bdMonthStart } from '../utils/bdTime.js';

const router = Router();
router.use(protect);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const today = bdDayStart();
    const month = bdMonthStart();
    const weekAgo = new Date(today.getTime() - 6 * 864e5);
    const own = ownFilter(req); // a user's dashboard counts only their own forms
    const [total, thisMonth, todayCount, mine, recent, daily, activity] = await Promise.all([
      MigramsForm.countDocuments(own),
      MigramsForm.countDocuments({ ...own, createdAt: { $gte: month } }),
      MigramsForm.countDocuments({ ...own, createdAt: { $gte: today } }),
      MigramsForm.countDocuments({ createdBy: req.user._id, createdAt: { $gte: month } }),
      MigramsForm.find(own).sort({ createdAt: -1 }).limit(6).select('name passportNumber kinRelationship createdAt createdBy').populate('createdBy', 'name').lean(),
      // Forms per day, last 7 days (Bangladesh day)
      MigramsForm.aggregate([
        { $match: { ...own, createdAt: { $gte: weekAgo } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+06:00' } }, count: { $sum: 1 } } },
      ]),
      isAdmin(req) ? ActivityLog.find().sort({ createdAt: -1 }).limit(6).select('userName action label details createdAt').lean() : [],
    ]);
    const byDay = Object.fromEntries(daily.map((d) => [d._id, d.count]));
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 864e5 + 6 * 3600e3); // shift to Bangladesh date
      const key = d.toISOString().slice(0, 10);
      week.push({ date: key, label: d.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }), count: byDay[key] || 0 });
    }
    res.json({ total, thisMonth, today: todayCount, mine, recent, week, activity });
  })
);

export default router;
