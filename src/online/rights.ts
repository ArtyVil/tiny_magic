/** What an admin can be allowed to do, and how that reads after “can”. Kept free of imports, because the accounts server uses it too. */
export const RIGHTS = {
  block: 'block players and sign them out',
  reset: 'make reset codes',
  delete: 'delete players',
  appoint: 'make players admins',
  notice: 'post notices',
  log: 'see the totals and the log',
} as const;
export type Right = keyof typeof RIGHTS;
export const RIGHT_IDS = Object.keys(RIGHTS) as Right[];
