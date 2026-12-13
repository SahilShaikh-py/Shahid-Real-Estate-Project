import type {
  activities,
  audit,
  business,
  clients,
  integrations,
  leads,
  lenders,
  loanApplications,
  loanDocuments,
  members,
  permissions,
  properties,
  settings,
  visits,
} from "@/db/schema";

export type Lead = typeof leads.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type Visit = typeof visits.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Settings = typeof settings.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type BusinessProfile = typeof business.$inferSelect & { completion: number };
export type Integration = typeof integrations.$inferSelect;
export type AuditEntry = typeof audit.$inferSelect;
export type Permission = typeof permissions.$inferSelect;
export type Lender = typeof lenders.$inferSelect;
export type LoanApplication = typeof loanApplications.$inferSelect;
export type LoanDocumentMeta = Omit<typeof loanDocuments.$inferSelect, "data">;
export type Workspace = {
  leads: Lead[];
  properties: Property[];
  visits: Visit[];
  activities: Activity[];
  members: Member[];
  settings: Settings;
  clients: Client[];
  business: BusinessProfile;
  integrations: Integration[];
  audit: AuditEntry[];
  permissions: Permission;
  permissionsByRole: Permission[];
  lenders: Lender[];
  loanApplications: LoanApplication[];
  loanDocuments: LoanDocumentMeta[];
  currentMember: Member;
  now: string;
  privateAccess: boolean;
  connections: Record<string, boolean>;
};
export const STAGES = [
  "New",
  "Interested",
  "Site visit",
  "Deal closed",
] as const;
export const SOURCES = [
  "Meta Ads",
  "Google Ads",
  "Website",
  "Property portal",
] as const;
export const COLORS = ["violet", "peach", "blue", "sage", "rose", "sand"];
export const SOURCE_COLORS = ["#15936b", "#71c8ac", "#aaa0e1", "#efc979"];
export const DAY = 86400000;
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
export const money = (price: number) =>
  !price
    ? "Not specified"
    : price >= 10000000
      ? `₹${Number((price / 10000000).toFixed(2))} Cr`
      : `₹${Number((price / 100000).toFixed(1))} L`;
export const stageClass = (stage: string) =>
  stage.toLowerCase().replaceAll(" ", "-");
export function matches(lead: Lead, inventory: Property[]) {
  return inventory
    .filter(
      (p) =>
        p.available &&
        (!lead.budget || p.price <= lead.budget) &&
        (!lead.location ||
          `${p.location} ${p.city}`
            .toLowerCase()
            .includes(lead.location.toLowerCase())) &&
        (!lead.beds || p.beds === lead.beds) &&
        (!lead.area || p.area >= lead.area),
    )
    .sort((a, b) => b.price - a.price);
}
export function due(lead: Lead, days = 2, now = Date.now()) {
  const last = Math.max(
    Date.parse(lead.lastContactAt || lead.createdAt),
    Date.parse(lead.lastInboundAt || lead.createdAt),
  );
  return (
    lead.stage !== "Deal closed" &&
    lead.consent &&
    !!lead.phone &&
    now - last >= days * DAY &&
    (!lead.lastFollowupAt || Date.parse(lead.lastFollowupAt) < last)
  );
}
export function relativeDay(value: string, now = new Date()) {
  const d = new Date(value);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((+day - +today) / DAY);
  return diff === 0
    ? "Today"
    : diff === 1
      ? "Tomorrow"
      : diff === -1
        ? "Yesterday"
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
export const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function periodStart(period: string, now: Date) {
  if (period === "This month")
    return new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === "Last month")
    return new Date(now.getFullYear(), now.getMonth() - 1, 1);
  if (period === "This week") {
    const x = new Date(now);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    x.setHours(0, 0, 0, 0);
    return x;
  }
  return new Date(0);
}
