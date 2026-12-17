"use client";

import { useState } from "react";
import { Check, KeyRound, Minus, Pencil, UserPlus } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { uid } from "@/demo/logic";
import { Avatar, Modal, PageHeader, Tag, Toggle, toast } from "@/demo/ui";
import type { Staff } from "@/demo/types";
import type { Role } from "@/lib/demo-enums";
import { PERMISSIONS, ROLE_LABELS, type Permission } from "@/lib/permissions";
import { formatBhutanPhone, normalizeBhutanPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";

const ROLES: Role[] = ["owner", "manager", "cashier", "baker"];
const ROLE_HINT: Record<Role, string> = {
  owner: "Full control, including settings, staff and billing.",
  manager: "Runs daily operations: orders, quotes, menu, tasks, reports.",
  cashier: "Takes orders and verifies payments.",
  baker: "Sees assigned production tasks and updates progress.",
};
const PERM_LABELS: Partial<Record<Permission, string>> = {
  "orders.manage": "Manage orders",
  "orders.quote": "Quote custom cakes",
  "payments.verify": "Verify payments",
  "payments.refund": "Record refunds",
  "products.manage": "Menu & inventory",
  "tasks.manage": "Assign tasks",
  "customers.view": "View customers",
  "reports.view": "View reports",
  "staff.manage": "Manage staff",
  "bakery.settings": "Bakery settings & QR",
};

export default function StaffPage() {
  return (
    <RequirePerm permission="staff.manage">
      <StaffList />
    </RequirePerm>
  );
}

function StaffList() {
  const { state, me, saveStaff } = useDemo();
  const [editing, setEditing] = useState<Staff | null>(null);

  return (
    <div>
      <PageHeader
        title="Staff"
        description="Each staff member logs in with their own phone number and sees only what their role allows."
        actions={
          <Button onClick={() => setEditing({ id: uid("s"), name: "", phone: "", role: "baker", active: true, branchId: state.branches[0].id })}>
            <UserPlus className="size-4" /> Add staff
          </Button>
        }
      />

      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {state.staff.map((s) => (
          <div key={s.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${s.active ? "" : "opacity-60"}`}>
            <Avatar name={s.name} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-medium">
                {s.name} {s.id === me.id ? <Tag>You</Tag> : null}
              </p>
              <p className="text-sm text-muted">
                {formatBhutanPhone(s.phone)} · {state.branches.find((b) => b.id === s.branchId)?.name}
              </p>
            </div>
            <Tag tone={s.role === "owner" ? "brand" : "neutral"}>{ROLE_LABELS[s.role]}</Tag>
            <label className="flex items-center gap-2 text-sm text-muted">
              <Toggle
                checked={s.active}
                onChange={(v) => {
                  if (s.role === "owner") return toast("The owner account can't be disabled");
                  saveStaff({ ...s, active: v });
                  toast(v ? `${s.name} can log in again` : `${s.name} can no longer log in`);
                }}
                label={`${s.name} active`}
              />
              Active
            </label>
            <Button size="sm" variant="ghost" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
              <Pencil className="size-4" />
            </Button>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="mb-3 font-semibold">What each role can do</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 text-left font-medium">Permission</th>
                {ROLES.map((r) => (
                  <th key={r} className="px-4 py-3 font-medium">
                    {ROLE_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(Object.keys(PERM_LABELS) as Permission[]).map((p) => (
                <tr key={p}>
                  <td className="px-4 py-2.5">{PERM_LABELS[p]}</td>
                  {ROLES.map((r) => (
                    <td key={r} className="px-4 py-2.5 text-center">
                      {(PERMISSIONS[p] as readonly Role[]).includes(r) ? (
                        <Check className="mx-auto size-4 text-ok" aria-label="Yes" />
                      ) : (
                        <Minus className="mx-auto size-4 text-stone-300" aria-label="No" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing ? <StaffForm staff={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function StaffForm({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const { state, saveStaff } = useDemo();
  const isNew = !state.staff.some((s) => s.id === staff.id);
  const [d, setD] = useState({ ...staff, phone: staff.phone.replace("+975", "") });
  const [err, setErr] = useState("");
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  if (tempPassword) {
    return (
      <Modal open onClose={onClose} title="Staff member added" footer={<Button onClick={onClose}>Done</Button>}>
        <div className="space-y-4 text-center">
          <KeyRound className="mx-auto size-10 text-brand" />
          <p>
            Give <strong>{d.name}</strong> these login details. They&apos;ll be asked to choose a new password the first time.
          </p>
          <div className="rounded-2xl bg-canvas p-4 text-left font-mono text-sm">
            <p>Phone: {d.phone}</p>
            <p>Temporary password: {tempPassword}</p>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? "Add staff member" : `Edit ${staff.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              const phone = normalizeBhutanPhone(d.phone);
              if (!d.name.trim()) return setErr("Enter a name");
              if (!phone) return setErr("Enter a valid Bhutan phone number");
              const password = isNew ? newTempPassword() : undefined;
              saveStaff({ ...d, name: d.name.trim(), phone }, password);
              if (password) setTempPassword(password);
              else {
                toast("Staff member updated");
                onClose();
              }
            }}
          >
            {isNew ? "Add & create login" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field id="st-name" label="Full name">
          <Input id="st-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field id="st-phone" label="Mobile number (used to log in)">
          <Input id="st-phone" type="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} placeholder="17123456" />
        </Field>
        <Field id="st-branch" label="Branch">
          <Select id="st-branch" value={d.branchId} onChange={(e) => setD({ ...d, branchId: e.target.value })}>
            {state.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Role</legend>
          <div className="space-y-2">
            {ROLES.filter((r) => r !== "owner" || staff.role === "owner").map((r) => (
              <label key={r} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${d.role === r ? "border-brand bg-brand-soft" : "border-line"}`}>
                <input type="radio" name="role" checked={d.role === r} onChange={() => setD({ ...d, role: r })} className="mt-1" disabled={staff.role === "owner"} />
                <span>
                  <span className="block font-medium">{ROLE_LABELS[r]}</span>
                  <span className="block text-sm text-muted">{ROLE_HINT[r]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {err ? <FormAlert>{err}</FormAlert> : null}
      </div>
    </Modal>
  );
}

/** A temporary password the new staff member changes on first login, e.g. "bake-k3m9q2xa". */
function newTempPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `bake-${[...bytes].map((b) => chars[b % chars.length]).join("")}`;
}
