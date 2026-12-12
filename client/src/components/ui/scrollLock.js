/**
 * Reference-counted body/html scroll-lock manager (§6.2 / D4).
 * Prevents stacked Modals/Sheets from prematurely unlocking scroll when the inner one closes.
 */
let lockCount = 0;
let savedBodyOverflow = "";
let savedHtmlOverflow = "";

export const lockScroll = () => {
  if (typeof document === "undefined") return;
  if (lockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
  }
  lockCount += 1;
};

export const unlockScroll = () => {
  if (typeof document === "undefined") return;
  if (lockCount <= 0) return;
  lockCount -= 1;
  if (lockCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
    document.documentElement.style.overflow = savedHtmlOverflow;
  }
};

export const getScrollLockCount = () => lockCount;

export const resetScrollLockForTests = () => {
  lockCount = 0;
  if (typeof document !== "undefined") {
    document.body.style.overflow = "";
    document.documentElement.style.overflow = "";
  }
};
