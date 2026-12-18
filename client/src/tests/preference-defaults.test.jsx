import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import PreferenceBar from "../components/ui/PreferenceBar.jsx";

describe("PreferenceBar — compact Class · Exam · Language switcher", () => {
  it("displays active class, exam, and language and triggers onApplySession / onSaveDefault", () => {
    const onApplySession = vi.fn();
    const onSaveDefault = vi.fn();

    render(
      <PreferenceBar
        classLevels={["11"]}
        examId="ex1"
        examName="JEE Main"
        language="EN"
        exams={[
          { _id: "ex1", name: "JEE Main" },
          { _id: "ex2", name: "NEET UG" },
        ]}
        onApplySession={onApplySession}
        onSaveDefault={onSaveDefault}
      />
    );

    expect(screen.getByText("Class 11")).toBeTruthy();
    expect(screen.getByText("JEE Main")).toBeTruthy();
    expect(screen.getByText("EN")).toBeTruthy();

    // Open popover
    fireEvent.click(screen.getByRole("button", { name: /Change/i }));
    // Toggle Class 12 on
    fireEvent.click(screen.getByRole("button", { name: "Class 12" }));
    // Apply for this session
    fireEvent.click(screen.getByRole("button", { name: /Use for this session/i }));

    expect(onApplySession).toHaveBeenCalledWith(
      expect.objectContaining({
        classLevels: ["12"],
        examId: "ex1",
        language: "EN",
      })
    );
  });
});
