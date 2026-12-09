"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { PROJECT_COLORS } from "@/lib/utils";
import type { ProjectDTO } from "@/types/console";

interface ProjectsViewProps {
  copy: CopyBundle;
  projects: ProjectDTO[];
  onCreateProject: (input: {
    name: string;
    description: string;
    color: string;
  }) => Promise<void>;
  onUpdateProject: (
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      color: string;
      status: "active" | "archived";
    }>
  ) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onOpenProjectTasks: (projectId: string) => void;
}

export function ProjectsView({
  copy,
  projects,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onOpenProjectTasks,
}: ProjectsViewProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [showForm, setShowForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editColor, setEditColor] = useState(PROJECT_COLORS[0]);
  const [editStatus, setEditStatus] = useState<"active" | "archived">("active");
  const [savingEdit, setSavingEdit] = useState(false);

  function startEdit(proj: ProjectDTO) {
    setEditingId(proj.id);
    setEditName(proj.name);
    setEditDesc(proj.description || "");
    setEditColor(proj.color);
    setEditStatus(proj.status);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId || !editName.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      await onUpdateProject(editingId, {
        name: editName.trim(),
        description: editDesc.trim(),
        color: editColor,
        status: editStatus,
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateProject({
      name: name.trim(),
      description: description.trim(),
      color,
    });
    setName("");
    setDescription("");
    setShowForm(false);
  }

  const t = copy.projects;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-normal text-[var(--text-primary)]">
            {t.title}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {t.subtitle}
          </p>
        </div>

        <button
          onClick={() => setShowForm((v) => !v)}
          className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium"
        >
          <Plus className="h-3.5 w-3.5" /> {t.newProject}
        </button>
      </div>

      {showForm && (
        <motion.form
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit}
          className="space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4"
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-2 text-sm outline-none focus:border-[var(--border-strong)]"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.descPlaceholder}
            className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs outline-none focus:border-[var(--border-strong)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">
                {t.colorLabel}
              </span>
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-4 w-4 rounded-full transition ${
                    color === c
                      ? "ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-elevated)]"
                      : "opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-secondary rounded-md px-3 py-1 text-xs"
              >
                {copy.common.cancel}
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="btn-primary rounded-md px-3.5 py-1 text-xs font-medium disabled:opacity-40"
              >
                {copy.common.create}
              </button>
            </div>
          </div>
        </motion.form>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((proj) => {
          const total = proj.stats?.total ?? 0;
          const done = proj.stats?.done ?? 0;
          const inProg = proj.stats?.inProgress ?? 0;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;

          if (editingId === proj.id) {
            return (
              <form
                key={proj.id}
                onSubmit={handleSaveEdit}
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col justify-between space-y-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="space-y-2.5">
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                  <input
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder={t.descPlaceholder}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          className={`h-4 w-4 rounded-full transition ${
                            editColor === c
                              ? "ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-elevated)]"
                              : "opacity-70 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as "active" | "archived")
                      }
                      aria-label={t.statusLabel}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
                    >
                      <option value="active">{t.activeStatus}</option>
                      <option value="archived">{t.archivedStatus}</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="btn-secondary rounded-md px-2.5 py-1 text-xs"
                  >
                    {copy.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={!editName.trim() || savingEdit}
                    className="btn-primary rounded-md px-3 py-1 text-xs font-medium disabled:opacity-40"
                  >
                    {copy.common.save}
                  </button>
                </div>
              </form>
            );
          }

          return (
            <div
              key={proj.id}
              onClick={() => onOpenProjectTasks(proj.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 transition hover:border-[var(--border-strong)]"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: proj.color }}
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-medium text-[var(--text-primary)]">
                          {proj.name}
                        </h3>
                        {proj.status === "archived" && (
                          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                            {t.archivedStatus}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-meta text-[11px] text-[var(--text-muted)]">
                        {t.tasksSummary(total, inProg)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t.editProject}
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(proj);
                      }}
                      className="rounded p-1 text-[var(--text-muted)] opacity-70 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={copy.common.delete}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(proj.id);
                      }}
                      className="rounded p-1 text-[var(--text-muted)] opacity-70 transition hover:text-rose-500 md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {proj.description && (
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {proj.description}
                  </p>
                )}
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-mono-meta text-[var(--text-muted)]">
                    {t.doneSummary(done, total)}
                  </span>
                  <span className="font-mono-meta font-medium text-[var(--text-primary)]">
                    {pct}%
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: proj.color }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-end text-[11px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                  {t.viewTasks} <ArrowRight className="ml-1 h-3 w-3" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
