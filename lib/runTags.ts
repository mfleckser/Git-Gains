export const TAGS = ["easy", "hard", "distance", "interval", "race"] as const;
export type Tag = (typeof TAGS)[number];

export type TagColors = { bg: string; text: string };

export const TAG_COLORS: Record<Tag, TagColors> = {
    easy: { bg: "#1B3B2A", text: "#34C759" },
    hard: { bg: "#3B1B1B", text: "#FF453A" },
    distance: { bg: "#1B2A3B", text: "#0A84FF" },
    interval: { bg: "#3B2F1B", text: "#FF9F0A" },
    race: { bg: "#3A3415", text: "#FFD60A" },
};

/** Fallback for tags stored in the DB that aren't in TAGS. */
export const UNKNOWN_TAG_COLORS: TagColors = { bg: "#2C2C2E", text: "#8E8E93" };

export function tagColors(tag: string): TagColors {
    return (TAG_COLORS as Record<string, TagColors>)[tag] ?? UNKNOWN_TAG_COLORS;
}
