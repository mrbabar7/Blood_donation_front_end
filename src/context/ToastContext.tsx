import React, { createContext, useContext } from "react";
import { useActionToast, type ToastMessage } from "../components/ActionToast";

// A confirmation that stays on the screen while the app moves to another page.
const ToastCtx = createContext<(message: string | ToastMessage) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { toast, showToast } = useActionToast();
  return (
    <ToastCtx.Provider value={showToast}>
      {children}
      {toast}
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
