// admin = everything (users, delete forms, activity log), sees all forms and reports.
// staff (shown as "User") = makes forms and reports, and sees only their own.
export const isAdmin = (user) => user?.role === 'admin';
// Same name the MiGRAMS form page uses for "can delete"
export const isSuper = isAdmin;

// Users (staff role) spend 1 credit for each new MiGRAMS form / Malaysia report; admins need none
export const hasCredit = (user) => isAdmin(user) || (user?.credits || 0) > 0;

// The parts an admin gives each user (the server's list: Users page). An admin has all of them.
export const can = (user, module) => isAdmin(user) || !Array.isArray(user?.modules) || user.modules.includes(module);
// Where each part lives, in menu order (the first one a user has is their start page if they have no MiGRAMS)
export const MODULE_HOME = [
  ['wafid', '/wafid'],
  ['migrams', '/migrams'],
  ['reports', '/reports'],
];

// What a user with no coins left is told (in Bengali, everywhere it shows)
export const NO_COINS = 'কয়েন শেষ — কয়েনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন';

export const ROLE_LABEL = { admin: 'Admin', staff: 'Elite Member' }; // staff are shown as "Elite Member"
