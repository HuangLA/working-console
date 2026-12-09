"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Archive,
  ArrowUpRight,
  Lightbulb,
  Pin,
  Plus,
  Search,
} from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";
import { formatRelativeTime } from "@/lib/utils";
import type { IdeaDTO, IdeaStatus, Locale } from "@/types/console";
import { SourceBadge } from "../ui/badges";

interface InboxViewProps {
  copy: CopyBundle;
  locale: Locale;
  ideas: IdeaDTO[];
  onQuickAddIdea: (title: string) => Promise<void>;
  onSelectIdea: (idea: IdeaDTO) => void;
  onPromoteIdea: (id: string) => Promise<void>;
  onTogglePin: (idea: IdeaDTO) => Promise<void>;
  onArchiveIdea: (id: string) => Promise<void>;
}

export function InboxView({
  copy,
  locale,
  ideas,
  onQuickAddIdea,
  onSelectIdea,
  onPromoteIdea,
  onTogglePin,
  onArchiveIdea,
}: InboxViewProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const [statusFilter, setStatusFilter] = useState<IdeaStatus>("inbox");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const idea of ideas) {
      if (idea.status === statusFilter) {
        idea.tags.forEach((t) => set.add(t));
      }
    }
    return Array.from(set);
  }, [ideas, statusFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (idea.status !== statusFilter) return false;
      if (tagFilter !== "all" && !idea.tags.includes(tagFilter)) return false;
      if (
        q &&
        !idea.title.toLowerCase().includes(q) &&
        !idea.content.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ideas, statusFilter, tagFilter, query]);

  async function handleInlineAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim() || adding) return;
    setAdding(true);
    try {
      await onQuickAddIdea(quickTitle.trim());
      setQuickTitle("");
      setStatusFilter("inbox");
    } finally {
      setAdding(false);
    }
  }

  const t = copy.inbox;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-editorial text-3xl font-normal text-[var(--text-primary)]">
          {t.title}
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {t.subtitle}
        </p>
      </div>

      <form
        onSubmit={handleInlineAdd}
        className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-1.5 pl-3 focus-within:border-[var(--border-strong)]"
      >
        <Lightbulb className="h-4 w-4 shrink-0 text-amber-500" />
        <input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={t.placeholder}
          className="w-full bg-transparent py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim() || adding}
          className="btn-primary inline-flex shrink-0 items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" /> {t.recordBtn}
        </button>
      </form>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-0.5">
          {(
            [
              { id: "inbox", label: t.statusInbox },
              { id: "promoted", label: t.statusPromoted },
              { id: "archived", label: t.statusArchived },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setTagFilter("all");
                }}
                className={`relative rounded-md px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="inbox-status-pill"
                    transition={{ type: "spring", stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-1.5 pr-3 pl-8 text-xs outline-none focus:border-[var(--border-strong)]"
          />
        </div>
      </div>

      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setTagFilter("all")}
            className={`rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition ${
              tagFilter === "all"
                ? "border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]"
                : "border-[var(--border-hairline)] text-[var(--text-muted)]"
            }`}
          >
            {t.allTags}
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setTagFilter(tag)}
              className={`font-mono-meta rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                tagFilter === tag
                  ? "border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]"
                  : "border-[var(--border-hairline)] text-[var(--text-muted)]"
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-hairline)] py-12 text-center text-xs text-[var(--text-muted)]">
          {t.empty}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((idea) => (
            <div
              key={idea.id}
              onClick={() => onSelectIdea(idea)}
              className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 transition hover:border-[var(--border-strong)]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[13px] font-medium leading-snug text-[var(--text-primary)]">
                    {idea.title}
                  </h3>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePin(idea);
                    }}
                    className={`rounded p-1 transition ${
                      idea.pinned
                        ? "text-amber-500"
                        : "text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-amber-500"
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                </div>

                {idea.content && (
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {idea.content}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <SourceBadge source={idea.source} />
                  {idea.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="font-mono-meta rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono-meta text-[10px] text-[var(--text-muted)]">
                    {formatRelativeTime(idea.updatedAt, locale)}
                  </span>
                  {idea.status === "inbox" && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onArchiveIdea(idea.id);
                        }}
                        className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onPromoteIdea(idea.id);
                        }}
                        className="btn-secondary inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                      >
                        {t.promoteBtn} <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
