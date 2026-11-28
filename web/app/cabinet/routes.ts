/** Адреса кабинета организатора. Один источник для сайдбара, ссылок и переходов. */
export const CABINET_ROUTES = {
  dashboard: '/cabinet',
  events: '/cabinet/events',
  eventNew: '/cabinet/events/new',
  members: '/cabinet/members',
  coaches: '/cabinet/coaches',
  venues: '/cabinet/venues',
  plans: '/cabinet/plans',
  planNew: '/cabinet/plans/new',
  ledger: '/cabinet/ledger',
  ledgerNew: '/cabinet/ledger/new',
  reports: '/cabinet/reports',
  reportsExport: '/cabinet/reports/export',
  billing: '/cabinet/billing',
  organizationNew: '/cabinet/organizations/new',
  settings: '/cabinet/settings',
} as const;

export const eventRoute = (id: string) => `${CABINET_ROUTES.events}/${id}`;
export const planEditRoute = (id: string) => `${CABINET_ROUTES.plans}/${id}`;
