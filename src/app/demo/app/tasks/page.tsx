"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardList, Plus, Printer } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { TaskForm, TaskItem } from "@/demo/app/task-bits";
import { RequirePerm } from "@/demo/app/nav";
import { EmptyState, PageHeader, Segmented } from "@/demo/ui";
import type { Task } from "@/demo/types";
import { addDaysKey, dayLabel } from "@/demo/hours";
import { can } from "@/lib/permissions";
import { bhutanDateKey, bhutanDayRange } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";

type View = "day" | "overdue" | "all" | "done";

export default function TasksPage() {
  return (
    <RequirePerm permission="tasks.update_own">
      <Tasks />
    </RequirePerm>
  );
}

function Tasks() {
  const { state, me } = useDemo();
  const today = bhutanDateKey(new Date());
  const [view, setView] = useState<View>("day");
  const [day, setDay] = useState(today);
  const [who, setWho] = useState(me.role === "baker" ? me.id : "");
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const manager = can(me.role, "tasks.manage");

  const base = state.tasks.filter((t) => !who || t.assignedTo === who);
  const now = useNow();
  const { start, end } = bhutanDayRange(day);
  const overdue = base.filter((t) => t.status !== "completed" && new Date(t.dueAt).getTime() < now);

  let list: Task[];
  if (view === "day") list = base.filter((t) => new Date(t.dueAt) >= start && new Date(t.dueAt) < end);
  else if (view === "overdue") list = overdue;
  else if (view === "done") list = base.filter((t) => t.status === "completed").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).slice(0, 40);
  else list = base.filter((t) => t.status !== "completed");
  if (view !== "done") list = [...list].sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed") || a.dueAt.localeCompare(b.dueAt));

  return (
    <div>
      <PageHeader
        title={view === "day" ? "Production list" : "Tasks"}
        description="Tasks are created automatically when an order is confirmed. You can also add your own."
        actions={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
            {manager ? (
              <Button onClick={() => setEditing({})}>
                <Plus className="size-4" /> New task
              </Button>
            ) : null}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: "By day" },
            { value: "overdue", label: "Overdue", count: overdue.length },
            { value: "all", label: "All open" },
            { value: "done", label: "Completed" },
          ]}
        />
        {manager ? (
          <Select value={who} onChange={(e) => setWho(e.target.value)} className="h-10 w-auto min-w-44">
            <option value="">Everyone</option>
            {state.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null}
      </div>

      {view === "day" ? (
        <div className="mb-4 flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setDay(addDaysKey(day, -1))} aria-label="Previous day">
            <ChevronLeft className="size-4" />
          </Button>
          <p className="min-w-40 text-center font-semibold">
            {dayLabel(day, today)}
            {day === today || day === addDaysKey(today, 1) ? (
              <span className="ml-1 font-normal text-muted">
                {new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
              </span>
            ) : null}
          </p>
          <Button variant="secondary" size="sm" onClick={() => setDay(addDaysKey(day, 1))} aria-label="Next day">
            <ChevronRight className="size-4" />
          </Button>
          {day !== today ? (
            <Button variant="ghost" size="sm" onClick={() => setDay(today)}>
              Today
            </Button>
          ) : null}
          <p className="ml-auto text-sm text-muted">
            {list.filter((t) => t.status === "completed").length} of {list.length} done
          </p>
        </div>
      ) : null}

      {list.length === 0 ? (
        <EmptyState icon={<ClipboardList className="size-8" />} title="No tasks here" body={view === "overdue" ? "Nothing overdue. Well done!" : undefined} />
      ) : (
        <div className="space-y-3">
          {list.map((t) => (
            <TaskItem key={t.id} task={t} onEdit={setEditing} />
          ))}
        </div>
      )}

      {editing ? <TaskForm key={editing.id ?? "new"} task={editing} open onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
