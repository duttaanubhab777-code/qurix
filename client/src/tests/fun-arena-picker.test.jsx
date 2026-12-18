import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../services/funArena.api.js", () => ({
  funArenaApi: {
    list: vi.fn().mockResolvedValue({
      data: {
        items: [
          {
            slug: "marvel-studios",
            name: "Marvel Studios",
            tagline: "MCU movies & multiverse",
            icon: "🛡️",
            accent: "rose",
            questionCount: 20,
            unsortedCount: 16,
            spotlights: [
              { slug: "avengers-endgame", title: "Avengers: Endgame", year: 2019, questionCount: 4 },
              { slug: "iron-man-1", title: "Iron Man (2008)", year: 2008, questionCount: 0 },
            ],
          },
          {
            slug: "anime",
            name: "Anime",
            tagline: "Shonen & classics",
            icon: "✨",
            accent: "violet",
            questionCount: 5,
            unsortedCount: 0,
            spotlights: [{ slug: "naruto", title: "Naruto", questionCount: 5 }],
          },
        ],
      },
    }),
  },
}));

import FunArenaPicker from "../components/ui/FunArenaPicker.jsx";

describe("FunArenaPicker — Neon Arena & Spotlight selection", () => {
  it("loads arenas with live question counts and shows spotlights + Unsorted chip", async () => {
    const onChangeArenas = vi.fn();
    const onChangeSpotlights = vi.fn();

    render(
      <FunArenaPicker
        selectedArenas={["marvel-studios"]}
        selectedSpotlights={[]}
        onChangeArenas={onChangeArenas}
        onChangeSpotlights={onChangeSpotlights}
        multiArena
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Marvel Studios")).toBeTruthy();
      expect(screen.getByText("20 Qs")).toBeTruthy();
    });

    expect(screen.getByText(/Avengers: Endgame/i)).toBeTruthy();
    expect(screen.getByText(/Unsorted/i)).toBeTruthy();

    fireEvent.click(screen.getByText(/Avengers: Endgame/i));
    expect(onChangeSpotlights).toHaveBeenCalledWith(["avengers-endgame"]);

    fireEvent.click(screen.getByText("Anime"));
    expect(onChangeArenas).toHaveBeenCalledWith(["marvel-studios", "anime"]);
  });
});
