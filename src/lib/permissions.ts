import type { permissions } from "@/db/schema";

export type Permission = typeof permissions.$inferSelect;
export const ROLES = ["Admin", "Staff", "Channel Partner"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSION_GROUPS: {
  label: string;
  items: { key: keyof Permission & string; label: string; hint: string }[];
}[] = [
  {
    label: "Clients & pipeline",
    items: [
      { key: "viewAllClients", label: "View all clients", hint: "See the full master client directory, not just assigned records." },
      { key: "assignClients", label: "Assign & reassign clients", hint: "Move client ownership between advisors." },
      { key: "exportData", label: "Export data", hint: "Download client and lead reports as CSV." },
      { key: "closeDeals", label: "Close deals", hint: "Move opportunities into the Deal closed stage." },
      { key: "viewFinancials", label: "View financials", hint: "See budgets, pipeline value, and revenue figures." },
    ],
  },
  {
    label: "Daily operations",
    items: [
      { key: "bookVisits", label: "Book site visits", hint: "Schedule and update property walkthroughs." },
      { key: "messageClients", label: "Message clients", hint: "Send WhatsApp messages and prepare follow-ups." },
      { key: "manageInventory", label: "Manage inventory", hint: "Add and update properties in the inventory." },
    ],
  },
  {
    label: "Home loans & documents",
    items: [
      { key: "manageLoans", label: "Manage loan applications", hint: "Run eligibility checks, start applications, and update lender status." },
      { key: "viewDocuments", label: "Open document vault", hint: "View and download a client’s loan documents." },
    ],
  },
  {
    label: "Workspace administration",
    items: [
      { key: "manageTeam", label: "Manage team", hint: "Invite team members and change their role." },
      { key: "manageBusiness", label: "Manage business profile", hint: "Edit business details and auto-apply integrations." },
      { key: "manageSettings", label: "Manage settings", hint: "Change workspace and follow-up settings." },
      { key: "manageAccess", label: "Manage access", hint: "Change this permission matrix and view the audit log." },
    ],
  },
];
export const PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

const DEFAULT_MATRIX: Record<Role, Record<string, boolean>> = {
  Admin: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])),
  Staff: {
    viewAllClients: false,
    assignClients: false,
    exportData: true,
    manageInventory: false,
    bookVisits: true,
    messageClients: true,
    closeDeals: true,
    viewFinancials: true,
    manageTeam: false,
    manageSettings: false,
    manageBusiness: false,
    manageAccess: false,
    manageLoans: true,
    viewDocuments: true,
  },
  "Channel Partner": {
    viewAllClients: false,
    assignClients: false,
    exportData: false,
    manageInventory: false,
    bookVisits: true,
    messageClients: true,
    closeDeals: false,
    viewFinancials: false,
    manageTeam: false,
    manageSettings: false,
    manageBusiness: false,
    manageAccess: false,
    manageLoans: false,
    viewDocuments: false,
  },
};
export function defaultPermission(role: string): Permission {
  const base = DEFAULT_MATRIX[(ROLES as readonly string[]).includes(role) ? (role as Role) : "Staff"];
  return { role, ...Object.fromEntries(PERMISSION_KEYS.map((k) => [k, !!base[k]])) } as Permission;
}
export function adminPermission(role = "Admin"): Permission {
  return { role, ...Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])) } as Permission;
}
export const permissionLabel = (key: string) =>
  PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)?.label ?? key;
