export const DEMO_ACCOUNTS = {
  admin: 'marina.costa@demo.local',
  moderator: 'rafael.nogueira@demo.local',
  member: 'beatriz.almeida@demo.local',
} as const;

export type DemoAccountRole = keyof typeof DEMO_ACCOUNTS;
