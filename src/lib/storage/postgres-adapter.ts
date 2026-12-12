import { createSeedState } from "../data/seed";
import { HiringDataStore, LocalDemoStore } from "./local-store";
import { HiringState, HiringStateSchema } from "./types";

export class PostgresStore implements HiringDataStore {
  private readonly workspaceId: string;
  private readonly fallback: LocalDemoStore;

  constructor(workspaceId = "default") {
    this.workspaceId = workspaceId;
    this.fallback = new LocalDemoStore(workspaceId);
  }

  async loadState(): Promise<HiringState> {
    try {
      const res = await fetch(
        `/api/workspace?workspaceId=${encodeURIComponent(this.workspaceId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return this.fallback.loadState();
      const data = (await res.json()) as {
        configured?: boolean;
        state?: unknown;
      };
      if (!data.configured || !data.state) {
        return this.fallback.loadState();
      }
      const parsed = HiringStateSchema.safeParse(data.state);
      if (!parsed.success) return this.fallback.loadState();
      await this.fallback.saveState(parsed.data);
      return parsed.data;
    } catch {
      return this.fallback.loadState();
    }
  }

  async saveState(state: HiringState): Promise<void> {
    await this.fallback.saveState(state);
    try {
      await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: this.workspaceId, state }),
      });
    } catch {
      // Local fallback already saved
    }
  }

  async resetState(): Promise<HiringState> {
    try {
      const res = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: this.workspaceId, action: "reset" }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          configured?: boolean;
          state?: unknown;
        };
        if (data.configured && data.state) {
          const parsed = HiringStateSchema.safeParse(data.state);
          if (parsed.success) {
            await this.fallback.saveState(parsed.data);
            return parsed.data;
          }
        }
      }
    } catch {
      // Fallback below
    }
    const seed = createSeedState();
    await this.fallback.saveState(seed);
    return seed;
  }
}
