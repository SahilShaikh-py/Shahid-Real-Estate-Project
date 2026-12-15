import type { permissions } from "@/db/schema";

export type Permission = typeof permissions.$inferSelect;
export const ROLES = ["Admin", "Partner", "Channel Partner", "Staff", "Developer"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSION_GROUPS: {
  label: string;
  items: { key: keyof Permission & string; label: string; hint: string }[];
}[] = [
  {
    label: "Clients & pipeline",
    items: [
      {
        key: "viewAllClients",
        label: "View all clients",
        hint: "See the full master client directory, not just assigned records.",
      },
      {
        key: "assignClients",
        label: "Assign & reassign clients",
        hint: "Move client ownership between advisors.",
      },
      {
        key: "exportData",
        label: "Export data",
        hint: "Download client and lead reports as CSV.",
      },
      {
        key: "closeDeals",
        label: "Close deals",
        hint: "Move opportunities into the Deal closed stage.",
      },
      {
        key: "viewFinancials",
        label: "View financials",
        hint: "See budgets, pipeline value, and revenue figures.",
      },
    ],
  },
  {
    label: "Daily operations",
    items: [
      {
        key: "bookVisits",
        label: "Book site visits",
        hint: "Schedule and update property walkthroughs.",
      },
      {
        key: "messageClients",
        label: "Message clients",
        hint: "Send WhatsApp messages and prepare follow-ups.",
      },
      {
        key: "manageInventory",
        label: "Manage inventory",
        hint: "Add and update properties in the inventory.",
      },
    ],
  },
  {
    label: "Home loans & documents",
    items: [
      {
        key: "viewLoans",
        label: "View home loans",
        hint: "View financial intake and lender matches for accessible clients. Also requires View financials.",
      },
      {
        key: "manageLoans",
        label: "Manage loan cases",
        hint: "Edit loan profiles and track financing applications.",
      },
      {
        key: "manageLenders",
        label: "Manage lender norms",
        hint: "Configure bank policies, rates, documents, and eligibility limits.",
      },
      {
        key: "viewVault",
        label: "View document vault",
        hint: "View and download documents belonging to accessible clients.",
      },
      {
        key: "uploadDocuments",
        label: "Upload documents",
        hint: "Add supporting files to accessible clients’ private vaults.",
      },
      {
        key: "reviewDocuments",
        label: "Verify documents",
        hint: "Verify files or request corrections with review notes.",
      },
    ],
  },
  {
    label: "Operations & growth",
    items: [
      { key: "manageBilling", label: "Manage quotations & billing", hint: "Create property quotations and track invoices." },
      { key: "manageTasks", label: "Manage tasks", hint: "Assign and complete pending work items." },
      { key: "sendWorksheet", label: "Send daily worksheets", hint: "Generate and dispatch team WhatsApp work sheets." },
      { key: "manageRera", label: "Manage RERA leads", hint: "Refresh registered-project feeds and create location leads." },
      { key: "managePartnerProfile", label: "Manage partner profile", hint: "Edit partner firm identity, builder agreements and commission terms." },
      { key: "manageInvoicing", label: "Invoices & receipts", hint: "Raise invoices, record receipts and manage the quotation/invoice masters." },
      { key: "viewReports", label: "View reports & analytics", hint: "Open developer, staff, pipeline and vertical-wise reports." },
    ],
  },
  {
    label: "Workspace administration",
    items: [
      {
        key: "manageTeam",
        label: "Manage team",
        hint: "Invite team members and change their role.",
      },
      {
        key: "manageBusiness",
        label: "Manage business profile",
        hint: "Edit business details and auto-apply integrations.",
      },
      {
        key: "manageSettings",
        label: "Manage settings",
        hint: "Change workspace and follow-up settings.",
      },
      {
        key: "manageAccess",
        label: "Manage access",
        hint: "Change this permission matrix and view the audit log.",
      },
    ],
  },
];
export const PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((g) =>
  g.items.map((i) => i.key),
);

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
    viewLoans: true,
    manageLoans: true,
    manageLenders: false,
    viewVault: true,
    uploadDocuments: true,
    reviewDocuments: false,
    manageTeam: false,
    manageSettings: false,
    manageBusiness: false,
    manageAccess: false,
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
    manageBilling: false, manageTasks: false, sendWorksheet: false, manageRera: false, managePartnerProfile: true,
  },
  Partner: {
    viewAllClients: false, assignClients: false, exportData: true, manageInventory: false,
    bookVisits: true, messageClients: true, closeDeals: true, viewFinancials: true,
    viewLoans: true, manageLoans: true, viewVault: true, uploadDocuments: true,
    manageBilling: true, manageInvoicing: true, managePartnerProfile: true, viewReports: true,
  },
  Developer: {
    viewAllClients: false, assignClients: false, exportData: false, manageInventory: true,
    bookVisits: false, messageClients: false, closeDeals: false, viewFinancials: false,
    viewReports: true,
  },
};

export function defaultPermission(role: string): Permission {
  const base =
    DEFAULT_MATRIX[
      (ROLES as readonly string[]).includes(role) ? (role as Role) : "Staff"
    ];
  return {
    role,
    ...Object.fromEntries(PERMISSION_KEYS.map((k) => [k, !!base[k]])),
  } as Permission;
}
export function adminPermission(role = "Admin"): Permission {
  return {
    role,
    ...Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])),
  } as Permission;
}
export const permissionLabel = (key: string) =>
  PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)?.label ??
  key;
