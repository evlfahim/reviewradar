export const REVIEWRADAR_VERSION = "0.1.0";

export interface SmokeResult {
  ok: boolean;
  message: string;
}

export function smokeCheck(): SmokeResult {
  return { ok: true, message: `reviewradar-core ${REVIEWRADAR_VERSION} ready` };
}

export * from "./types.js";
export * from "./store.js";
export * from "./connectors/github.js";
export * from "./connectors/vault.js";
export * from "./connectors/calendar.js";
export * from "./ranking.js";
export * from "./actions.js";
