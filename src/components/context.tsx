"use client";
import type { Workspace } from "@/lib/model";
import { createContext, useContext } from "react";
export const PAGES = [
  "Dashboard",
  "Clients",
  "Home loans",
  "Document vault",
  "Lead inbox",
  "Property inventory",
  "Site visits",
  "Sales pipeline",
  "Follow-ups",
  "Business profile",
  "Automations",
  "Integrations",
  "Team members",
  "Access control",
  "Settings",
] as const;
export const WORKSPACE_PAGES: Page[] = ["Dashboard","Clients","Lead inbox","Property inventory","Site visits","Sales pipeline","Follow-ups"];
export const FINANCE_PAGES: Page[] = ["Home loans","Document vault"];
export const MANAGEMENT_PAGES: Page[] = ["Business profile","Automations","Integrations","Team members","Access control"];
export type Page = (typeof PAGES)[number];
export type ModalState = {
  kind: string;
  id?: number;
  leadId?: number;
  propertyId?: number;
  clientId?: number;
  applicationId?: number;
  lenderId?: number;
  category?: string;
  docName?: string;
  status?: string;
  source?: string;
} | null;
export type ActionResult = { ok: boolean; message?: string; id?: number };
export type Crm = {
  data: Workspace;
  page: Page;
  go: (p: Page) => void;
  openLead: (id: number) => void;
  closeLead: () => void;
  modal: ModalState;
  open: (s: NonNullable<ModalState>) => void;
  close: () => void;
  act: (
    action: string,
    payload: Record<string, unknown>,
    quiet?: boolean,
  ) => Promise<ActionResult>;
  busy: boolean;
  notify: (s: string) => void;
};
export const CRMContext = createContext<Crm | null>(null);
export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error("Workspace is not ready");
  return ctx;
}
