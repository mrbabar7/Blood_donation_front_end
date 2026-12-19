import React, { createContext, useCallback, useContext, useState } from "react";
import AppModal, { AppModalButton, AppModalTone } from "../components/AppModal";

// Drop-in replacement for React Native's Alert.alert — same call shape
// (title, message?, buttons?) — but renders the app's own themed AppModal
// instead of the bare OS dialog, so every confirmation/error/info popup in
// the app looks and feels consistent instead of like a native browser alert.
export type AlertButtonStyle = "default" | "cancel" | "destructive";
export type AlertButton = {
  text?: string;
  onPress?: () => void;
  style?: AlertButtonStyle;
};

type ShowAlert = (title: string, message?: string, buttons?: AlertButton[]) => void;

type AlertState = {
  visible: boolean;
  title: string;
  message?: string;
  buttons?: AppModalButton[];
  tone: AppModalTone;
};

const NOOP: ShowAlert = () => {};
const AlertCtx = createContext<ShowAlert>(NOOP);

const variantForStyle = (style: AlertButtonStyle | undefined, isLast: boolean): AppModalButton["variant"] => {
  if (style === "destructive") return "danger";
  if (style === "cancel") return "outline";
  return isLast ? "primary" : "outline";
};

export function AlertProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AlertState>({ visible: false, title: "", tone: "primary" });

  const close = useCallback(() => {
    setState((s) => ({ ...s, visible: false }));
  }, []);

  const alert = useCallback<ShowAlert>((title, message, buttons) => {
    const hasDestructive = buttons?.some((b) => b.style === "destructive");
    const resolvedButtons: AppModalButton[] | undefined =
      buttons && buttons.length > 0
        ? buttons.map((b, i) => ({
            label: b.text || "OK",
            variant: variantForStyle(b.style, i === buttons.length - 1),
            onPress: () => {
              close();
              b.onPress?.();
            },
          }))
        : undefined;

    setState({
      visible: true,
      title,
      message,
      buttons: resolvedButtons,
      tone: hasDestructive ? "danger" : "primary",
    });
  }, [close]);

  return (
    <AlertCtx.Provider value={alert}>
      {children}
      <AppModal
        visible={state.visible}
        onClose={close}
        title={state.title}
        message={state.message}
        tone={state.tone}
        buttons={state.buttons}
      />
    </AlertCtx.Provider>
  );
}

// Usage mirrors Alert.alert exactly: const alert = useAlert(); alert(title, message, buttons)
export const useAlert = () => useContext(AlertCtx);
