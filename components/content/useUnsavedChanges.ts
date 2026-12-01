"use client";

import { type RefObject, useEffect } from "react";

export function useUnsavedChanges(
  dirty: boolean,
  saving: RefObject<boolean>,
  recoveryKey?: string,
) {
  useEffect(() => {
    if (!dirty) return;
    function preventUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    let discardOnNavigation = false;
    function beforeNavigate(event: Event) {
      discardOnNavigation = false;
      if (event.defaultPrevented) return;
      if (saving.current) {
        event.preventDefault();
        return;
      }
      if (!window.confirm("Discard your unsaved changes and leave?")) {
        event.preventDefault();
        return;
      }
      discardOnNavigation = true;
    }
    function navigated() {
      if (discardOnNavigation && recoveryKey) {
        try {
          sessionStorage.removeItem(recoveryKey);
        } catch {
          /* Tab storage is optional. */
        }
      }
    }
    window.addEventListener("beforeunload", preventUnload);
    window.addEventListener("studio:before-navigate", beforeNavigate);
    window.addEventListener("studio:navigated", navigated);
    return () => {
      window.removeEventListener("beforeunload", preventUnload);
      window.removeEventListener("studio:before-navigate", beforeNavigate);
      window.removeEventListener("studio:navigated", navigated);
    };
  }, [dirty, saving, recoveryKey]);
}
