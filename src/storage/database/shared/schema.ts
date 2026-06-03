import { pgTable, varchar, text, timestamp, numeric, index, serial } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ============================================================
// 笔记表
// ============================================================
export const notes = pgTable(
  "notes",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    content: text("content").notNull(),
    summary: text("summary"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("notes_created_at_idx").on(table.created_at),
    index("notes_updated_at_idx").on(table.updated_at),
  ]
);

// ============================================================
// 标签表
// ============================================================
export const tags = pgTable(
  "tags",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 64 }).notNull().unique(),
    color: varchar("color", { length: 7 }).default("#6B7D8E"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("tags_name_idx").on(table.name),
  ]
);

// ============================================================
// 笔记-标签关联表
// ============================================================
export const note_tags = pgTable(
  "note_tags",
  {
    note_id: varchar("note_id", { length: 36 })
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    tag_id: varchar("tag_id", { length: 36 })
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("note_tags_note_id_idx").on(table.note_id),
    index("note_tags_tag_id_idx").on(table.tag_id),
  ]
);

// ============================================================
// 笔记间关联表（AI 发现的知识关联）
// ============================================================
export const note_links = pgTable(
  "note_links",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    source_note_id: varchar("source_note_id", { length: 36 })
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    target_note_id: varchar("target_note_id", { length: 36 })
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    strength: numeric("strength", { precision: 3, scale: 2 }).notNull().default("0.50"),
    reason: text("reason"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("note_links_source_idx").on(table.source_note_id),
    index("note_links_target_idx").on(table.target_note_id),
    index("note_links_strength_idx").on(table.strength),
  ]
);

// 保留系统表
export const healthCheck = pgTable("health_check", {
  id: serial().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).defaultNow(),
});
