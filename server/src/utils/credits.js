import User from '../models/User.js';
import { HttpError } from './helpers.js';
import { logActivity } from './activity.js';

// Under this many coins a user is low: when a spend leaves them at 2 (and again at 0) the admins are told (bell)
export const COIN_LOW = 3;

/**
 * Making a new MiGRAMS form or Malaysia report, or using "Fill on Wafid" / "Create Pay Link", costs a staff
 * user 1 credit; admins use them free.
 * Takes the credit (only if there is one, in one step, so two saves at once cannot both use the last one)
 * and returns a function that gives it back if saving fails afterwards.
 */
export async function spendCredit(req) {
  if (req.user.role === 'admin') return { refund: async () => {}, credits: null };
  const user = await User.findOneAndUpdate({ _id: req.user._id, credits: { $gte: 1 } }, { $inc: { credits: -1 } }, { new: true });
  if (!user) throw new HttpError(402, 'কয়েন শেষ। “Buy coins” থেকে কয়েন কিনুন।');
  if (user.credits === COIN_LOW - 1 || user.credits === 0)
    logActivity(req, 'coins.low', { type: 'user', id: user._id, label: user.email }, user.credits ? `Only ${user.credits} coins left` : 'No coins left');
  return {
    credits: user.credits,
    refund: async () => {
      await User.updateOne({ _id: req.user._id }, { $inc: { credits: 1 } });
    },
  };
}

/** No coins left (staff): what the page says */
export const NO_COINS_MSG = 'কয়েন শেষ। “Buy coins” থেকে কয়েন কিনুন।';

/**
 * Reading a passport (AI scan) is only for someone who can then use it: a staff user with no coin left gets
 * 402 + code NO_COINS (the page then does not fall back to the browser reader either). Admins: always.
 */
export function needCoin(req, res, next) {
  if (req.user?.role === 'admin' || (req.user?.credits || 0) >= 1) return next();
  return res.status(402).json({ code: 'NO_COINS', message: NO_COINS_MSG });
}
