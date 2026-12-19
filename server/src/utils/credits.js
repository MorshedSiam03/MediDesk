import User from '../models/User.js';
import { HttpError } from './helpers.js';

/**
 * Making a new MiGRAMS form or Malaysia report, or using "Fill on Wafid" / "Create Pay Link", costs a staff
 * user 1 credit; admins use them free.
 * Takes the credit (only if there is one, in one step, so two saves at once cannot both use the last one)
 * and returns a function that gives it back if saving fails afterwards.
 */
export async function spendCredit(req) {
  if (req.user.role === 'admin') return { refund: async () => {}, credits: null };
  const user = await User.findOneAndUpdate({ _id: req.user._id, credits: { $gte: 1 } }, { $inc: { credits: -1 } }, { new: true });
  if (!user) throw new HttpError(402, 'কয়েন শেষ। কয়েনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।');
  return {
    credits: user.credits,
    refund: async () => {
      await User.updateOne({ _id: req.user._id }, { $inc: { credits: 1 } });
    },
  };
}
