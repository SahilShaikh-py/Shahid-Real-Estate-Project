"use client";
import { dateLabel, timeLabel } from "@/lib/model";
import { PERMISSION_GROUPS, PERMISSION_KEYS, ROLES } from "@/lib/permissions";
import {
  Check,
  ClipboardList,
  LockKeyhole,
  Save,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import { useState } from "react";
import { useCRM } from "./context";
import { Avatar, Empty } from "./ui";
import { Heading } from "./WorkPages";

export default function AccessControlPage() {
  const { data, act, busy, notify } = useCRM();
  const [tab, setTab] = useState("Permissions");
  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>(
    () => {
      const out: Record<string, Record<string, boolean>> = {};
      for (const role of ROLES) {
        const row = data.permissionsByRole.find((p) => p.role === role);
        out[role] = Object.fromEntries(
          PERMISSION_KEYS.map((k) => [k, row ? row[k] === true : false]),
        );
      }
      return out;
    },
  );
  const canAccess = data.permissions.manageAccess;
  const canTeam = data.permissions.manageTeam;
  if (!canAccess && !canTeam)
    return (
      <div className="page-enter">
        <Heading
          title="Access & controls"
          description="Role-based permissions keep every client record appropriately scoped."
        />
        <div className="panel">
          <Empty icon={LockKeyhole} title="Administrator access required">
            Ask a workspace administrator to review your access.
          </Empty>
        </div>
      </div>
    );
  return (
    <div className="page-enter">
      <Heading
        title="Access & controls"
        description="Decide exactly what each role can see and do — enforced on the server."
      >
        <span className="access-badge">
          <LockKeyhole size={13} />
          Role-based access
        </span>
      </Heading>
      <div className="access-summary">
        <div className="panel access-hero-card">
          <div className="access-shield">
            <ShieldCheck size={26} />
          </div>
          <div>
            <b>Least privilege, by default</b>
            <p>
              Staff and Channel Partners only see their assigned clients. Every
              client, team, and business mutation checks the role matrix on the
              server.
            </p>
          </div>
          <button
            className="btn secondary"
            onClick={() => setTab("Permissions")}
          >
            Review matrix
          </button>
        </div>
        <div className="panel access-roles">
          {ROLES.map((role) => (
            <div key={role}>
              <span
                className={`role-dot ${role.replace(" ", "-").toLowerCase()}`}
              />
              <b>{data.members.filter((m) => m.role === role).length}</b>
              <small>{role}</small>
            </div>
          ))}
        </div>
      </div>
      <section className="panel">
        <div className="tabs">
          {[
            ["Permissions", "shield"],
            ["Team access", "team"],
            ["Audit log", "log"],
          ].map(([label]) => (
            <button
              key={label}
              className={tab === label ? "active" : ""}
              onClick={() => setTab(label)}
            >
              {label}
              {label === "Audit log" && <small>{data.audit.length}</small>}
            </button>
          ))}
        </div>
        {tab === "Permissions" && (
          <div className="matrix-wrap">
            <div className="matrix-info">
              <ShieldCheck size={16} />
              <span>
                <b>Changes apply immediately</b> The Admin role always keeps
                full access, and administrators cannot remove their own access
                route.
              </span>
            </div>
            <div className="table-scroll">
              <table className="permission-matrix">
                <thead>
                  <tr>
                    <th>Capability</th>
                    {ROLES.map((role) => (
                      <th key={role}>
                        <span>{role}</span>
                        <small>
                          {data.members.filter((m) => m.role === role).length}{" "}
                          member
                          {data.members.filter((m) => m.role === role)
                            .length === 1
                            ? ""
                            : "s"}
                        </small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSION_GROUPS.map((group) => (
                    <GroupRows
                      key={group.label}
                      label={group.label}
                      items={group.items}
                      matrix={matrix}
                      setMatrix={setMatrix}
                      lockAdmin={!canAccess}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="matrix-save">
              <span>
                {canAccess
                  ? "Permissions are applied to every API mutation, client scope, and export."
                  : "Only an administrator with Manage access can change the matrix."}
              </span>
              <button
                className="btn primary"
                disabled={!canAccess || busy}
                onClick={async () => {
                  const res = await act("permissions.save", { matrix });
                  if (res.ok)
                    notify("Access permissions saved — enforcement is live");
                }}
              >
                <Save size={15} />
                Save permissions
              </button>
            </div>
          </div>
        )}
        {tab === "Team access" && (
          <div className="table-scroll">
            <table className="data-table team-access-table">
              <thead>
                <tr>
                  <th>Team member</th>
                  <th>Role</th>
                  <th>Service areas</th>
                  <th>Assigned clients</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => {
                  const books = data.clients.filter(
                    (c) => c.ownerId === m.id,
                  ).length;
                  return (
                    <tr key={m.id}>
                      <td>
                        <div className="person-cell">
                          <Avatar
                            name={m.name}
                            color={m.color}
                            photo={m.name === "Alex Morgan"}
                          />
                          <span>
                            <b>
                              {m.name}
                              {m.id === data.currentMember.id && (
                                <span className="soft-badge tiny">You</span>
                              )}
                            </b>
                            <small>{m.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <select
                          aria-label={`Role for ${m.name}`}
                          className="inline-select"
                          value={m.role}
                          disabled={
                            !canTeam ||
                            busy ||
                            (m.role === "Admin" &&
                              data.members.filter(
                                (x) => x.role === "Admin" && x.active,
                              ).length < 2)
                          }
                          onChange={(e) =>
                            act("member.update", {
                              id: m.id,
                              role: e.target.value,
                            })
                          }
                        >
                          {ROLES.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="muted">
                        {m.serviceAreas || "All service areas"}
                      </td>
                      <td>
                        <span className="assigned-pill">
                          <UsersRound size={12} />
                          {books}
                        </span>
                      </td>
                      <td>
                        <button
                          className={`toggle ${m.active ? "on" : ""}`}
                          role="switch"
                          aria-checked={m.active}
                          aria-label={`${m.active ? "Deactivate" : "Activate"} ${m.name}`}
                          disabled={
                            !canTeam || busy || m.id === data.currentMember.id
                          }
                          onClick={() =>
                            act("member.update", {
                              id: m.id,
                              active: !m.active,
                            })
                          }
                        >
                          <i />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {tab === "Audit log" && (
          <div className="audit-list">
            {data.audit.map((a) => (
              <div className="audit-row" key={a.id}>
                <span className="notice-icon neutral">
                  <ClipboardList size={15} />
                </span>
                <span>
                  <b>{a.action}</b>
                  <p>{a.detail}</p>
                  <small>
                    {a.actorName} · {dateLabel(a.createdAt)} at{" "}
                    {timeLabel(a.createdAt)}
                  </small>
                </span>
              </div>
            ))}
            {!data.audit.length && (
              <Empty icon={ClipboardList} title="No audit history yet">
                Assignments, role changes, and access updates will appear here.
              </Empty>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function GroupRows({
  label,
  items,
  matrix,
  setMatrix,
  lockAdmin,
}: {
  label: string;
  items: { key: string; label: string; hint: string }[];
  matrix: Record<string, Record<string, boolean>>;
  setMatrix: React.Dispatch<
    React.SetStateAction<Record<string, Record<string, boolean>>>
  >;
  lockAdmin: boolean;
}) {
  return (
    <>
      <tr className="group-row">
        <td colSpan={4}>{label}</td>
      </tr>
      {items.map((item) => (
        <tr key={item.key}>
          <td>
            <b>{item.label}</b>
            <small>{item.hint}</small>
          </td>
          {ROLES.map((role) => {
            const checked =
              role === "Admin" ? true : !!matrix[role]?.[item.key];
            return (
              <td key={role}>
                <button
                  className={`permission-toggle ${checked ? "on" : ""}`}
                  role="switch"
                  aria-checked={checked}
                  aria-label={`${item.label} for ${role}`}
                  disabled={role === "Admin" || lockAdmin}
                  onClick={() =>
                    setMatrix((prev) => ({
                      ...prev,
                      [role]: { ...prev[role], [item.key]: !checked },
                    }))
                  }
                >
                  {checked ? <Check size={13} /> : <X size={13} />}
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
