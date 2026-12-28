import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AppButton from "./AppButton";
import BottomSheet, { SheetTitle } from "./BottomSheet";
import StickyFooter from "./StickyFooter";
import CallAlertsChecklist, {
  CALL_SETUP_KEY,
  useCallCopy,
} from "./CallAlertsChecklist";

/**
 * Second step of first-run setup (Android): after the app permission flow, this sheet walks the
 * user through call-ringing settings (battery, auto-start, full-screen alerts). Shown once;
 * reachable again from Profile > Call alerts setup.
 * onDone() is always called exactly once and the user is never blocked.
 */
export default function CallSetupSheet({ onDone }: { onDone: () => void }) {
  const { c } = useCallCopy();
  const doneRef = React.useRef(false);

  const finish = async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      await AsyncStorage.setItem(CALL_SETUP_KEY, "1");
    } catch {}
    onDone();
  };

  return (
    <BottomSheet visible onClose={finish} testID="call-setup">
      <SheetTitle>{c.title}</SheetTitle>
      <CallAlertsChecklist />
      <StickyFooter>
        <AppButton label={c.cont} onPress={finish} />
      </StickyFooter>
    </BottomSheet>
  );
}
