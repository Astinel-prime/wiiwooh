import type { PLAYER_COLORS } from "@wiiwooh/shared";

export type PlayerColor = (typeof PLAYER_COLORS)[number];

export const PLAYER_HEX: Record<PlayerColor, string> = {
  orange: "#FB923C",
  sky: "#38BDF8",
  green: "#4ADE80",
  pink: "#F472B6",
};