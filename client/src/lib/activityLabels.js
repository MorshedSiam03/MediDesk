// What each Activity Log action is called, and its badge colour (the Activity log page and the dashboard)
export const ACTION = {
  'auth.login': ['Logged in', 'badge-ghost'],
  'auth.login_failed': ['Wrong password', 'badge-error'],
  'auth.login_blocked': ['Login blocked', 'badge-error'],
  'auth.logout': ['Logged out', 'badge-ghost'],
  'auth.logout_all': ['Logged out everywhere', 'badge-warning'],
  'auth.logout_device': ['Logged out a device', 'badge-warning'],
  'auth.avatar': ['Profile picture', 'badge-info'],
  'auth.password_change': ['Changed password', 'badge-warning'],
  'migrams.create': ['New form', 'badge-success'],
  'migrams.update': ['Edited form', 'badge-info'],
  'migrams.delete': ['Deleted form', 'badge-error'],
  'report.create': ['New report', 'badge-success'],
  'report.update': ['Edited report', 'badge-info'],
  'report.delete': ['Deleted report', 'badge-error'],
  'report.settings': ['Report settings', 'badge-warning'],
  'user.create': ['Added user', 'badge-primary'],
  'user.update': ['Changed user', 'badge-primary'],
  'user.credits': ['Coins', 'badge-success'],
  'auth.wafid': ['Wafid settings', 'badge-info'],
  'wafid.fill': ['Fill on Wafid', 'badge-info'],
  'wafid.link': ['Pay link', 'badge-primary'],
  'wafid.refund': ['Coin back', 'badge-success'],
  'wafid.export': ['Exported bookings', 'badge-ghost'],
  'coins.low': ['Low on coins', 'badge-warning'],
  'coins.request': ['Asked for coins', 'badge-warning'],
  'auth.agency': ['Agency changed', 'badge-info'],
  'user.delete': ['Deleted user', 'badge-error'],
};

/** [label, badge class] for an action */
export const actionLabel = (action) => ACTION[action] || [action, 'badge-ghost'];
