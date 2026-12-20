import type { ReplayStore } from ".";
export function createSqliteReplayStore(filename: string): ReplayStore & { close(): void };
