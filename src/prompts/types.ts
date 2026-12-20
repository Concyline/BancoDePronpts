export interface PromptRecord {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface CreatePromptInput {
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
}

export type PromptStatusFilter = "active" | "trashed" | "all";

export interface PromptListOptions {
  query?: string | undefined;
  category?: string | undefined;
  tag?: string | undefined;
  cursor?: string | undefined;
  limit: number;
  status: PromptStatusFilter;
}

export interface PromptListResult {
  items: PromptRecord[];
  nextCursor: string | null;
}

export interface AuditRecord {
  id: number;
  promptId: string;
  action: "create" | "update" | "soft_delete" | "restore" | "permanent_delete";
  actor: "public" | "admin" | "system";
  createdAt: number;
  details: Record<string, unknown>;
}

export interface PromptStats {
  active: number;
  trashed: number;
  categories: number;
  lastActionAt: number | null;
}

export interface PromptFacet {
  name: string;
  count: number;
}

export interface PromptFacets {
  categories: PromptFacet[];
  tags: PromptFacet[];
}

export interface RecentPublicDeletions {
  /** Exclusões públicas na janela cujos prompts ainda estão na lixeira. */
  count: number;
  /** IDs desses prompts, do mais recente para o mais antigo, até o limite pedido. */
  promptIds: string[];
}

export interface PromptRepository {
  list(options: PromptListOptions): Promise<PromptListResult>;
  stats(): Promise<PromptStats>;
  facets(): Promise<PromptFacets>;
  get(id: string): Promise<PromptRecord | null>;
  findByFingerprint(fingerprint: string, excludePromptId?: string): Promise<PromptRecord[]>;
  semanticCandidates(
    input: CreatePromptInput,
    limit: number,
    excludePromptId?: string,
  ): Promise<PromptRecord[]>;
  create(input: CreatePromptInput, createdAt: number): Promise<PromptRecord>;
  update(id: string, input: CreatePromptInput, updatedAt: number): Promise<PromptRecord | null>;
  softDelete(id: string, deletedAt: number): Promise<{ prompt: PromptRecord; changed: boolean } | null>;
  restore(id: string, restoredAt: number): Promise<{ prompt: PromptRecord; changed: boolean } | null>;
  permanentDelete(id: string, deletedAt: number): Promise<PromptRecord | null>;
  purgeExpiredTrash(cutoff: number, purgedAt: number, retentionDays: number): Promise<number>;
  listAudit(limit: number): Promise<AuditRecord[]>;
  recentPublicDeletions(since: number, limit: number): Promise<RecentPublicDeletions>;
}
