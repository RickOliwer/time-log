/** The low-balance emails: the hours are running low, or they have run out. */
export const ALERT_KINDS = ["low", "empty"] as const;

export type AlertKind = (typeof ALERT_KINDS)[number];
