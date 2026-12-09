// admin = everything (users, delete forms, activity log); staff = make and edit forms
export const isAdmin = (user) => user?.role === 'admin';
// Same name the MiGRAMS form page uses for "can delete"
export const isSuper = isAdmin;

export const ROLE_LABEL = { admin: 'Admin', staff: 'Staff' };
