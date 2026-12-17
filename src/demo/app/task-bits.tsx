"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { CakeSlice, Check, Clock, Pencil, Play, RotateCcw } from "lucide-react";
import { can } from "@/lib/permissions";
import { bhutanDateKey, bhutanTimeKey, fromBhutanLocal } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useDemo, useNow } from "../store";
import { staffName } from "../logic";
import { Avatar, Modal, Tag, toast } from "../ui";
import type { Task } from "../types";
import { whenText } from "./order-bits";

const PRIORITY_TONE = { low: "neutral", normal: "neutral", high: "warn", urgent: "bad" } as const;

export function TaskItem({ task, compact, onEdit }: { task: Task; compact?: boolean; onEdit?: (t: Task) => void }) {
  const { state, me, setTaskStatus } = useDemo();
  const now = useNow();
  const order = task.orderId ? state.orders.find((o) => o.id === task.orderId) : undefined;
  const overdue = task.status !== "completed" && new Date(task.dueAt).getTime() < now;
  const mayUpdate = can(me.role, "tasks.manage") || task.assignedTo === me.id;
  const done = task.status === "completed";

  return (
    <div className={cn("rounded-2xl border bg-surface p-4", overdue ? "border-red-200" : "border-line", done && "opacity-70")}>
      <div className="flex items-start gap-3">
        <button
          disabled={!mayUpdate}
          onClick={() => {
            setTaskStatus(task.id, done ? "pending" : "completed");
            if (!done) toast("Task completed");
          }}
          className={cn(
            "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2",
            done ? "border-ok bg-ok text-white" : "border-line hover:border-ok",
          )}
          aria-label={done ? "Mark not done" : "Mark done"}
        >
          {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("font-medium", done && "line-through")}>{task.title}</p>
          {!compact && task.notes ? <p className="mt-0.5 text-sm text-muted">{task.notes}</p> : null}
          {!compact && order?.cake ? (
            <p className="mt-1 text-sm">
              <CakeSlice className="mr-1 inline size-4 text-pink-600" />
              Theme: {order.cake.theme} · Message: “{order.cake.message}”
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={cn("flex items-center gap-1", overdue ? "font-semibold text-bad" : "text-muted")}>
              <Clock className="size-3.5" />
              {overdue ? "Overdue · " : ""}
              {whenText(task.dueAt)}
            </span>
            {task.priority !== "normal" ? <Tag tone={PRIORITY_TONE[task.priority]}>{task.priority}</Tag> : null}
            {task.status === "in_progress" ? <Tag tone="brand">In progress</Tag> : null}
            {order ? (
              <Link href={`/demo/app/orders/${order.id}`} className="font-mono text-brand hover:underline">
                {order.orderNo}
              </Link>
            ) : null}
            {!compact ? (
              <span className="flex items-center gap-1.5 text-muted">
                <Avatar name={staffName(state, task.assignedTo)} className="size-5 text-[9px]" />
                {staffName(state, task.assignedTo)}
              </span>
            ) : null}
          </div>
        </div>
        {!compact && mayUpdate ? (
          <div className="flex shrink-0 gap-1">
            {task.status === "pending" ? (
              <Button size="sm" variant="secondary" onClick={() => setTaskStatus(task.id, "in_progress")}>
                <Play className="size-3.5" /> Start
              </Button>
            ) : task.status === "in_progress" ? (
              <Button size="sm" onClick={() => setTaskStatus(task.id, "completed")}>
                <Check className="size-3.5" /> Done
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setTaskStatus(task.id, "pending")} aria-label="Reopen">
                <RotateCcw className="size-3.5" />
              </Button>
            )}
            {onEdit && can(me.role, "tasks.manage") ? (
              <Button size="sm" variant="ghost" onClick={() => onEdit(task)} aria-label="Edit">
                <Pencil className="size-3.5" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function TaskForm({ task, open, onClose }: { task: Partial<Task> | null; open: boolean; onClose: () => void }) {
  const { state, saveTask, deleteTask } = useDemo();
  const now = useNow();
  const due = task?.dueAt ? new Date(task.dueAt) : new Date(now + 3 * 3_600_000);
  const [title, setTitle] = useState(task?.title ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [assignedTo, setAssignedTo] = useState(task?.assignedTo ?? "");
  const [priority, setPriority] = useState<Task["priority"]>(task?.priority ?? "normal");
  const [date, setDate] = useState(bhutanDateKey(due));
  const [time, setTime] = useState(bhutanTimeKey(due));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task?.id ? "Edit task" : "New task"}
      footer={
        <>
          {task?.id ? (
            <Button
              variant="ghost"
              className="mr-auto text-bad"
              onClick={() => {
                deleteTask(task.id!);
                onClose();
              }}
            >
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim()}
            onClick={() => {
              saveTask({ ...task, title: title.trim(), notes, assignedTo: assignedTo || undefined, priority, dueAt: fromBhutanLocal(date, time).toISOString() });
              toast(task?.id ? "Task updated" : "Task created");
              onClose();
            }}
          >
            Save task
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field id="t-title" label="Task">
          <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bake 40 milk loaves" autoFocus />
        </Field>
        <Field id="t-notes" label="Notes / instructions">
          <Textarea id="t-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="t-date" label="Due date">
            <Input id="t-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field id="t-time" label="Time">
            <Input id="t-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field id="t-assign" label="Assign to">
            <Select id="t-assign" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">Unassigned</option>
              {state.staff.filter((s) => s.active).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="t-prio" label="Priority">
            <Select id="t-prio" value={priority} onChange={(e) => setPriority(e.target.value as Task["priority"])}>
              {["low", "normal", "high", "urgent"].map((p) => (
                <option key={p} value={p} className="capitalize">
                  {p[0].toUpperCase() + p.slice(1)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}
