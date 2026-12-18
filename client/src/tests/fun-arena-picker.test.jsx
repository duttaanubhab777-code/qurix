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

describe("FunArenaPicker — Popup Dropdown Arena & Spotlight selection", () => {
  it("opens Arena and Spotlight popup sheets with live counts and collapsible upcoming spotlights", async () => {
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
      expect(screen.getAllByText(/Marvel Studios/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText("20 Qs").length).toBeGreaterThan(0);
    });

    // Open Spotlight popup sheet
    fireEvent.click(screen.getByRole("button", { name: /Choose Spotlights/i }));
    expect(screen.getByText(/Avengers: Endgame/i)).toBeTruthy();
    expect(screen.getByText(/Unsorted \/ General/i)).toBeTruthy();
    // Upcoming spotlight is collapsed behind disclosure
    expect(screen.getByText(/Upcoming spotlights \(1\)/i)).toBeTruthy();

    fireEvent.click(screen.getByText(/Avengers: Endgame/i));
    expect(onChangeSpotlights).toHaveBeenCalledWith(["avengers-endgame"]);

    // Close Spotlight sheet & open Arena popup sheet
    fireEvent.click(screen.getByRole("button", { name: /^Done$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Choose Fun Arena/i }));

    fireEvent.click(screen.getByText("Anime"));
    expect(onChangeArenas).toHaveBeenCalledWith(["marvel-studios", "anime"]);
  });
});
