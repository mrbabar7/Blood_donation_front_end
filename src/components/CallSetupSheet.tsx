// import React from "react";
// import { Modal, ScrollView, Text, View, StyleSheet } from "react-native";
// import { textStyle } from "../theme/typography";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { useSafeAreaInsets } from "react-native-safe-area-context";
// import { useDesign } from "../theme/redesign";
// import Button from "./Button";
// import CallAlertsChecklist, { CALL_SETUP_KEY, useCallCopy } from "./CallAlertsChecklist";

// /**
//  * Second step of the first-launch flow (Android): after the normal permission sheet, a sheet on
//  * top of the splash that walks the user through the call-ringing settings (battery, auto-start,
//  * full-screen alerts). Shown once; reachable again from Profile > Call alerts setup.
//  * onDone() is always called exactly once and the user is never blocked.
//  */
// export default function CallSetupSheet({ onDone }: { onDone: () => void }) {
//   const d = useDesign();
//   const insets = useSafeAreaInsets();
//   const { c, isRTL } = useCallCopy();
//   const doneRef = React.useRef(false);

//   const finish = async () => {
//     if (doneRef.current) return;
//     doneRef.current = true;
//     try {
//       await AsyncStorage.setItem(CALL_SETUP_KEY, "1");
//     } catch {}
//     onDone();
//   };
//   const align = isRTL ? ("right" as const) : ("left" as const);

//   return (
//     <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={() => {}}>
//       <View style={[styles.scrim, { backgroundColor: d.scrim }]}>
//         <View style={[styles.sheet, { backgroundColor: d.surface, paddingBottom: Math.max(24, insets.bottom + 16) }]}>
//           <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{c.title}</Text>
//           <Text style={[styles.body, { color: d.muted, textAlign: align }]}>{c.intro}</Text>
//           <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
//             <CallAlertsChecklist />
//           </ScrollView>
//           <View style={{ marginTop: 14 }}>
//             <Button label={c.cont} onPress={finish} />
//           </View>
//         </View>
//       </View>
//     </Modal>
//   );
// }

// const styles = StyleSheet.create({
//   scrim: { flex: 1, justifyContent: "flex-end" },
//   sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 24, maxHeight: "92%" },
//   title: { ...textStyle("h3") },
//   body: { ...textStyle("body"), marginTop: 6, marginBottom: 14 },
// });

import React from "react";
import { Modal, ScrollView, Text, View, StyleSheet } from "react-native";
import { textStyle } from "../theme/typography";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../theme/redesign";
import Button from "./Button";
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
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { c, isRTL } = useCallCopy();
  const doneRef = React.useRef(false);

  const finish = async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      await AsyncStorage.setItem(CALL_SETUP_KEY, "1");
    } catch {}
    onDone();
  };
  const align = isRTL ? ("right" as const) : ("left" as const);

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {}}
    >
      <View style={[styles.scrim, { backgroundColor: d.scrim }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: d.surface,
              paddingBottom: Math.max(24, insets.bottom + 16),
            },
          ]}
        >
          <Text style={[styles.title, { color: d.ink, textAlign: align }]}>
            {c.title}
          </Text>
          <Text style={[styles.body, { color: d.muted, textAlign: align }]}>
            {c.intro}
          </Text>
          <ScrollView
            style={{ flexGrow: 0 }}
            showsVerticalScrollIndicator={false}
          >
            <CallAlertsChecklist />
          </ScrollView>
          <View style={{ marginTop: 14 }}>
            <Button label={c.cont} onPress={finish} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 24,
    maxHeight: "92%",
  },
  title: { ...textStyle("h3") },
  body: { ...textStyle("body"), marginTop: 6, marginBottom: 14 },
});
