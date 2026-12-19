"use client";
import { due, type Workspace } from "@/lib/model";
import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  Check,
  BarChart3,
  ClipboardList,
  FileText,
  Receipt,
  ScrollText,
  ListChecks,
  ReceiptText,
  UserRoundCog,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Columns3,
  Contact,
  FolderLock,
  Inbox,
  Landmark,
  LayoutDashboard,
  ListTodo,
  PanelLeft,
  Plug2,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  UserCog,
  UsersRound,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import AccessControlPage from "./AccessControl";
import BusinessProfilePage from "./BusinessProfile";
import ClientsPage from "./Clients";
import {
  CRMContext,
  FINANCE_PAGES,
  OPERATIONS_PAGES,
  GROWTH_PAGES,
  REPORT_PAGES,
  MANAGEMENT_PAGES,
  PAGES,
  WORKSPACE_PAGES,
  type ActionResult,
  type ModalState,
  type Page,
} from "./context";
import Dashboard from "./Dashboard";
import Dialogs from "./Dialogs";
import DocumentVaultPage from "./finance/DocumentVault";
import BillingPage from "./operations/Billing";
import TasksPage from "./operations/Tasks";
import WorksheetPage from "./operations/Worksheet";
import ReportsPage from "./operations/Reports";
import { InvoicingPage, MastersPage, ReceiptsPage } from "./operations/Invoicing";
import PartnerPage from "./operations/Partner";
import HomeLoansPage from "./finance/HomeLoans";
import LendersPage from "./finance/Lenders";
import LeadProfile from "./LeadProfile";
import { Automations, Integrations, Settings, Team } from "./ManagePages";
import { Avatar } from "./ui";
import {
  FollowUps,
  Inventory,
  LeadInbox,
  Pipeline,
  SiteVisits,
} from "./WorkPages";

const icons: Record<Page, LucideIcon> = {
  Dashboard: LayoutDashboard,
  Clients: Contact,
  "Lead inbox": Inbox,
  "Property inventory": Building2,
  "Site visits": CalendarDays,
  "Sales pipeline": Columns3,
  "Follow-ups": ListTodo,
  "Home loans": Landmark,
  "Lenders & norms": SlidersHorizontal,
  "Document vault": FolderLock,
  "Quotations": ReceiptText,
  Invoicing: FileText,
  Masters: ScrollText,
  Receipts: Receipt,
  "Reports & analytics": BarChart3,
  "Pending tasks": ListChecks,
  "Daily worksheet": ClipboardList,
  "Partner profile": UserRoundCog,
  "Business profile": Store,
  Automations: Workflow,
  Integrations: Plug2,
  "Team members": UsersRound,
  "Access control": UserCog,
  Settings: Settings2,
};
const slug = (p: string) => p.toLowerCase().replaceAll(" ", "-");
export default function CRM({ initial }: { initial: Workspace }) {
  const [data, setData] = useState(initial);
  const [page, setPage] = useState<Page>("Dashboard");
  const [modal, setModal] = useState<ModalState>(null);
  const [leadId, setLeadId] = useState<number | null>(null);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [pop, setPop] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRequests = useRef(0);
  const notify = useCallback((s: string) => {
    setToast(s);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4200);
  }, []);
  const act = useCallback(
    async (
      action: string,
      payload: Record<string, unknown>,
      quiet = false,
    ): Promise<ActionResult> => {
      activeRequests.current++;
      setBusy(true);
      try {
        const endpoint = /^(loan\.|lender\.|document\.)/.test(action)
          ? "/api/finance"
          : /^(quotation\.|invoice\.|receipt\.|agreement\.|partner\.|task\.|worksheet\.|rera\.|member\.whatsapp|ai\.|workflow\.|report\.|commission\.)/.test(action)
            ? "/api/operations"
            : "/api/workspace";
        const res = await fetch(
          endpoint,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, payload }),
          },
        );
        const json = await res.json();
        if (!res.ok)
          throw new Error(json.error || "Could not save this change.");
        setData(json.data);
        if (!quiet) notify(json.message);
        return { ok: true, message: json.message, id: json.id };
      } catch (e) {
        const message =
          e instanceof Error
            ? e.message
            : "Connection unavailable. Please try again.";
        notify(message);
        return { ok: false, message };
      } finally {
        activeRequests.current--;
        setBusy(activeRequests.current > 0);
      }
    },
    [notify],
  );
  useEffect(() => {
    const route = () => {
      const found = PAGES.find(
        (p) => slug(p) === window.location.hash.slice(1),
      );
      setPage(found || "Dashboard");
      setMobile(false);
      setPop("");
    };
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    const hotkey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal({ kind: "search" });
        setPop("");
      }
      if (e.key === "Escape") {
        setPop("");
        setMobile(false);
      }
    };
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  }, []);
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible" || activeRequests.current)
        return;
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (res.ok) setData(await res.json());
      } catch {
        /* Keep the last saved workspace while offline. */
      }
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const refresh = useCallback(async () => {
    const res = await fetch("/api/workspace", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);
  const go = useCallback((p: Page) => {
    setPage(p);
    window.location.hash = slug(p);
    setMobile(false);
    setModal(null);
    setLeadId(null);
    setPop("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const openLead = useCallback(
    (id: number) => {
      setLeadId(id);
      setModal(null);
      setPop("");
      if (data.leads.find((l) => l.id === id)?.unread)
        void act("lead.read", { id }, true);
    },
    [data.leads, act],
  );
  const open = (v: NonNullable<ModalState>) => {
    setModal(v);
    setPop("");
    setMobile(false);
  };
  const user = data.currentMember;
  const unread = data.leads.filter((l) => l.unread).length;
  const dueCount = data.leads.filter((l) =>
    due(l, data.settings.followupDays, Date.parse(data.now)),
  ).length;
  const workflowCount = [
    data.settings.followup,
    data.settings.qualify,
    data.settings.matching,
  ].filter(Boolean).length;
  const canOpen = (p: Page) =>
    p === "Quotations" || p === "Masters" ? data.permissions.manageBilling || data.permissions.viewFinancials
    : p === "Invoicing" || p === "Receipts" ? data.permissions.manageInvoicing || data.permissions.manageBilling
    : p === "Reports & analytics" ? data.permissions.viewReports
    : p === "Pending tasks" ? data.permissions.manageTasks
    : p === "Daily worksheet" ? data.permissions.sendWorksheet || data.permissions.manageTasks
    : p === "Partner profile" ? data.permissions.managePartnerProfile || data.permissions.viewAllClients
    : p === "Home loans"
      ? data.permissions.viewLoans && data.permissions.viewFinancials
      : p === "Lenders & norms"
        ? data.permissions.manageLenders ||
          (data.permissions.viewLoans && data.permissions.viewFinancials)
        : p === "Document vault"
          ? data.permissions.viewVault
          : p === "Access control"
            ? data.permissions.manageAccess || data.permissions.manageTeam
            : p === "Team members"
              ? data.permissions.manageTeam || data.permissions.manageAccess
              : true;
  const workspacePages = WORKSPACE_PAGES.filter(canOpen);
  const managementPages = MANAGEMENT_PAGES.filter(canOpen);
  const financePages = FINANCE_PAGES.filter(canOpen);
  const operationsPages = OPERATIONS_PAGES.filter(canOpen);
  const growthPages = GROWTH_PAGES.filter(canOpen);
  const reportPages = REPORT_PAGES.filter(canOpen);
  const unassignedClients = data.clients.filter((c) => !c.ownerId).length;
  const nav = (p: Page) => {
    const Icon = icons[p];
    return (
      <button
        key={p}
        className={`nav-link ${page === p ? "active" : ""}`}
        onClick={() => go(p)}
        title={p}
      >
        <Icon size={18} strokeWidth={1.65} />
        <span>{p}</span>
        {p === "Lead inbox" && unread > 0 && (
          <small className="nav-count">{unread > 99 ? "99+" : unread}</small>
        )}
        {p === "Follow-ups" && dueCount > 0 && (
          <small className="nav-count warm">
            {dueCount > 99 ? "99+" : dueCount}
          </small>
        )}
        {p === "Automations" && workflowCount > 0 && <i className="nav-dot" />}
        {p === "Home loans" && data.finance.profiles.length > 0 && (
          <small className="nav-count">{data.finance.profiles.length}</small>
        )}
        {p === "Clients" &&
          unassignedClients > 0 &&
          (data.permissions.viewAllClients ||
            data.permissions.assignClients) && (
            <small className="nav-count warm">{unassignedClients}</small>
          )}
      </button>
    );
  };
  const roleMenu = data.privateAccess ? (
    <div className="popover role-pop">
      <div className="pop-label">PRIVATE WORKSPACE</div>
      <p>
        {user.name} · {user.role}
      </p>
      <button
        onClick={async () => {
          await fetch("/api/session", { method: "DELETE" });
          window.location.assign("/");
        }}
      >
        <ShieldCheck size={16} />
        <span>
          <b>Sign out</b>
          <small>End your secure session</small>
        </span>
      </button>
    </div>
  ) : (
    <div className="popover role-pop">
      <div className="pop-label">SWITCH WORKSPACE VIEW</div>
      <p>Explore a role-specific dashboard.</p>
      {data.members.map((m) => (
        <button
          key={m.id}
          disabled={busy}
          onClick={async () => {
            const result = await act("view.switch", { id: m.id });
            if (result.ok) go("Dashboard");
          }}
        >
          <Avatar
            name={m.name}
            color={m.color}
            size={32}
            photo={m.name === "Alex Morgan"}
          />
          <span>
            <b>{m.name}</b>
            <small>{m.role}</small>
          </span>
          {user.id === m.id && <Check size={15} />}
        </button>
      ))}
    </div>
  );
  const blocked = !canOpen(page);
  if (blocked) setPage("Dashboard");
  useEffect(() => {
    if (blocked) window.location.hash = "dashboard";
  }, [blocked]);
  return (
    <CRMContext.Provider
      value={{
        data,
        page,
        go,
        openLead,
        closeLead: () => setLeadId(null),
        modal,
        open,
        close: () => setModal(null),
        act,
        refresh,
        busy,
        notify,
      }}
    >
      <div
        className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${mobile ? "mobile-nav" : ""}`}
      >
        {mobile && (
          <button
            className="sidebar-scrim"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          />
        )}
        <aside className="sidebar">
          <button
            className="brand"
            onClick={() => go("Dashboard")}
            aria-label="EstateFlow dashboard"
          >
            <img src="/estateflow.svg" alt="" />
            <span>EstateFlow</span>
          </button>
          <button
            className="workspace-switch"
            onClick={() => open({ kind: "workspace" })}
          >
            <span className="workspace-mark">
              <Building2 size={19} strokeWidth={1.75} />
            </span>
            <span className="workspace-name">
              <small>Workspace</small>
              <b>{data.settings.name}</b>
            </span>
            <ChevronsUpDown size={13} />
          </button>
          <nav className="sidebar-nav" aria-label="Main navigation">
            <div className="nav-label">WORKSPACE</div>
            {workspacePages.map(nav)}
            {financePages.length > 0 && (
              <>
                <div className="nav-label finance-label">FINANCING</div>
                {financePages.map(nav)}
              </>
            )}
            {operationsPages.length > 0 && (
              <>
                <div className="nav-label finance-label">OPERATIONS</div>
                {operationsPages.map(nav)}
              </>
            )}
            {growthPages.length > 0 && (
              <>
                <div className="nav-label finance-label">GROWTH & PARTNERS</div>
                {growthPages.map(nav)}
              </>
            )}
            {reportPages.length > 0 && (
              <>
                <div className="nav-label finance-label">REPORTS & ANALYTICS</div>
                {reportPages.map(nav)}
              </>
            )}
            <div className="nav-label second">MANAGEMENT</div>
            {managementPages.map(nav)}
          </nav>
          <div className="sidebar-bottom">
            <button className="engine-status" onClick={() => go("Automations")}>
              <div className="engine-top">
                <span className="engine-symbol">
                  <Zap size={14} fill="currentColor" />
                </span>
                <b>Automation engine</b>
                <i />
              </div>
              <span>
                {workflowCount
                  ? `${workflowCount} workflows running`
                  : "All workflows paused"}
              </span>
              <div className="engine-pattern" />
            </button>
            <div className="bottom-links">
              {nav("Settings")}
              <button
                className="nav-link"
                onClick={() => open({ kind: "help" })}
              >
                <CircleHelp size={18} strokeWidth={1.65} />
                <span>Help & support</span>
              </button>
            </div>
            <div className="user-area">
              <button
                className="user-button"
                onClick={() => setPop(pop === "profile" ? "" : "profile")}
              >
                <Avatar
                  name={user.name}
                  color={user.color}
                  photo={user.name === "Alex Morgan"}
                  size={36}
                />
                <span>
                  <b>{user.name}</b>
                  <small>
                    {user.role === "Admin" ? "Workspace admin" : user.role}
                  </small>
                </span>
                <ChevronsUpDown size={14} />
              </button>
              {pop === "profile" && roleMenu}
            </div>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-btn sidebar-toggle"
                aria-label="Toggle sidebar"
                onClick={() =>
                  window.innerWidth <= 800
                    ? setMobile(!mobile)
                    : setCollapsed(!collapsed)
                }
              >
                <PanelLeft size={17} />
              </button>
              <i />
              <span>Workspace</span>
              <ChevronRight size={12} />
              <b>{page}</b>
            </div>
            <div className="topbar-actions">
              <button
                className="global-search"
                onClick={() => open({ kind: "search" })}
              >
                <Search size={15} />
                <span>Search anything...</span>
                <kbd>⌘ K</kbd>
              </button>
              <span className="top-separator" />
              <div className="pop-anchor">
                <button
                  className={`icon-btn bell ${pop === "notifications" ? "selected" : ""}`}
                  onClick={() =>
                    setPop(pop === "notifications" ? "" : "notifications")
                  }
                  aria-label="Open notifications"
                >
                  <Bell size={18} />
                  {(unread > 0 || dueCount > 0) && <i />}
                </button>
                {pop === "notifications" && (
                  <div className="popover notifications">
                    <div className="pop-heading">
                      <h3>Notifications</h3>
                      <Activity size={16} />
                    </div>
                    <button onClick={() => go("Lead inbox")}>
                      <span className="notice-icon mint">
                        <Inbox size={18} />
                      </span>
                      <span>
                        <b>{unread} unread leads</b>
                        <small>Review new enquiries in your inbox</small>
                      </span>
                      <ChevronRight size={14} />
                    </button>
                    <button onClick={() => go("Follow-ups")}>
                      <span className="notice-icon apricot">
                        <ListTodo size={18} />
                      </span>
                      <span>
                        <b>{dueCount} follow-ups due</b>
                        <small>Keep your conversations moving</small>
                      </span>
                      <ChevronRight size={14} />
                    </button>
                    <button onClick={() => go("Site visits")}>
                      <span className="notice-icon lilac">
                        <CalendarDays size={18} />
                      </span>
                      <span>
                        <b>
                          {
                            data.visits.filter((v) => v.status === "Scheduled")
                              .length
                          }{" "}
                          scheduled visits
                        </b>
                        <small>Open your property visit calendar</small>
                      </span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>
              <div className="pop-anchor">
                <button
                  className="role-switch"
                  onClick={() => setPop(pop === "role" ? "" : "role")}
                >
                  <ShieldCheck size={15} />
                  <span>{user.role} view</span>
                  <ChevronDown size={12} />
                </button>
                {pop === "role" && roleMenu}
              </div>
            </div>
          </header>
          <main className="main-content" key={page}>
            {page === "Dashboard" ? (
              <Dashboard />
            ) : page === "Clients" ? (
              <ClientsPage />
            ) : page === "Lead inbox" ? (
              <LeadInbox />
            ) : page === "Property inventory" ? (
              <Inventory />
            ) : page === "Site visits" ? (
              <SiteVisits />
            ) : page === "Sales pipeline" ? (
              <Pipeline />
            ) : page === "Follow-ups" ? (
              <FollowUps />
            ) : page === "Quotations" ? (
              <BillingPage />
            ) : page === "Pending tasks" ? (
              <TasksPage />
            ) : page === "Daily worksheet" ? (
              <WorksheetPage />
            ) : page === "Invoicing" ? (
              <InvoicingPage />
            ) : page === "Masters" ? (
              <MastersPage />
            ) : page === "Receipts" ? (
              <ReceiptsPage />
            ) : page === "Reports & analytics" ? (
              <ReportsPage />
            ) : page === "Partner profile" ? (
              <PartnerPage />
            ) : page === "Home loans" ? (
              <HomeLoansPage />
            ) : page === "Lenders & norms" ? (
              <LendersPage />
            ) : page === "Document vault" ? (
              <DocumentVaultPage />
            ) : page === "Business profile" ? (
              <BusinessProfilePage />
            ) : page === "Automations" ? (
              <Automations />
            ) : page === "Integrations" ? (
              <Integrations />
            ) : page === "Team members" ? (
              <Team />
            ) : page === "Access control" ? (
              <AccessControlPage />
            ) : (
              <Settings />
            )}
          </main>
        </div>
        {pop && (
          <button
            className="popover-dismiss"
            aria-label="Dismiss menu"
            onClick={() => setPop("")}
          />
        )}
        {leadId !== null && <LeadProfile key={leadId} id={leadId} />}{" "}
        {modal && <Dialogs key={`${modal.kind}-${modal.id || 0}`} />}
        {toast && (
          <div className="toast" role="status">
            <span>
              <Check size={15} />
            </span>
            {toast}
            <button
              aria-label="Dismiss notification"
              onClick={() => setToast("")}
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </CRMContext.Provider>
  );
}
