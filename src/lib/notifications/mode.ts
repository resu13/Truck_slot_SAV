export type NotificationsMode = "mock" | "live";

export function getNotificationsMode(): NotificationsMode {
  const defaultMode = process.env.NODE_ENV === "production" ? "live" : "mock";
  const mode = process.env.NOTIFICATIONS_MODE ?? defaultMode;
  if (mode !== "mock" && mode !== "live") {
    throw new Error("NOTIFICATIONS_MODE doit valoir 'mock' ou 'live'.");
  }
  if (process.env.NODE_ENV === "production" && mode === "mock") {
    throw new Error("NOTIFICATIONS_MODE=mock est interdit en production.");
  }
  return mode;
}
