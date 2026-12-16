// admin = everything (users, delete forms, activity log), sees all forms and reports.
// staff (shown as "User") = makes forms and reports, and sees only their own.
export const isAdmin = (user) => user?.role === 'admin';
// Same name the MiGRAMS form page uses for "can delete"
export const isSuper = isAdmin;

// Users (staff role) spend 1 credit for each new MiGRAMS form / Malaysia report; admins need none
export const hasCredit = (user) => isAdmin(user) || (user?.credits || 0) > 0;

export const ROLE_LABEL = { admin: 'Admin', staff: 'User' };
