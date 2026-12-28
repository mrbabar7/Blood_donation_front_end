// Every choice inside a conversation, as one bottom sheet at a time.
import React, { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import AppText from "../AppText";
import LifecycleButton from "../LifecycleButton";
import LifecycleSheet, { SheetTitle } from "../LifecycleSheet";
import { SheetRow } from "./parts";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import { apiError } from "../../api/client";
import { canDeleteForEveryone, canEdit, ms, type LocalMessage } from "../../chat/model";
import { chatClock } from "../../chat/context";
import { lang as langOf } from "../../utils/lifecycleTime";
import type { Conversation, MuteChoice } from "../../api/chats";
import { useShownName } from "../../hooks/useShownName";

export const REACTIONS = ["❤️", "👍", "🙏", "😊", "😮", "😢"];
export type Sheet =
  | { kind: "message" | "delete" | "reactions"; message: LocalMessage }
  | { kind: "menu" | "mute" | "block" | "clear" | "remove" | "attach" };

const MUTES: { mute: MuteChoice; key: string }[] = [
  { mute: "8h", key: "chatMute8h" },
  { mute: "1w", key: "chatMute1w" },
  { mute: "always", key: "chatMuteAlways" },
];
export const isMuted = (state: { mutedUntil: string | null }, now: number) => ms(state.mutedUntil) > now;

export function MuteChoices({ onChoose }: { onChoose: (m: MuteChoice) => Promise<unknown> | void }) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  return (
    <>
      <SheetTitle>{t("chatMuteTitle")}</SheetTitle>
      <AppText variant="bodySmall" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{t("chatMuteBody")}</AppText>
      {MUTES.map((o) => <SheetRow key={o.mute} icon="notifications-off-outline" title={t(o.key)} onPress={() => void onChoose(o.mute)} />)}
    </>
  );
}

export function ConfirmBody({ title, lines, confirm, onConfirm, onCancel }: { title: string; lines: string[]; confirm: string; onConfirm: () => Promise<unknown>; onCancel: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <SheetTitle>{title}</SheetTitle>
      {lines.map((l) => (
        <View key={l} style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10 }}>
          {lines.length > 1 ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: d.teal, marginTop: 7 }} /> : null}
          <AppText variant="body" style={{ color: d.text2, flex: 1, textAlign: isRTL ? "right" : "left" }}>{l}</AppText>
        </View>
      ))}
      <LifecycleButton testID="chat-confirm" kind="ending" label={confirm} busy={busy} onPress={async () => {
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
        }
      }} />
      <LifecycleButton label={t("cancel")} onPress={onCancel} />
    </>
  );
}

export default function ConversationSheets({ sheet, conversation: c, now, myId, onSheet, act }: {
  sheet: Sheet | null;
  conversation: Conversation;
  now: number;
  myId: string;
  onSheet: (s: Sheet | null) => void;
  act: {
    reply: (m: LocalMessage) => void;
    edit: (m: LocalMessage) => void;
    retry: (m: LocalMessage) => void;
    discard: (m: LocalMessage) => void;
    report: (m: LocalMessage | null) => void;
    openRequest: (() => void) | null;
    photo: (from: "library" | "camera") => void;
    location: () => void;
    react: (m: LocalMessage, emoji: string | null) => Promise<unknown>;
    deleteForMe: (m: LocalMessage) => Promise<unknown>;
    deleteForEveryone: (m: LocalMessage) => Promise<unknown>;
    mute: (m: MuteChoice) => Promise<unknown>;
    clear: () => Promise<unknown>;
    remove: () => Promise<unknown>;
    setBlocked: (on: boolean) => Promise<unknown>;
  };
}) {
  const d = useDesign();
  const shown = useShownName();
  const { t, isRTL, language } = useChatText();
  const [error, setError] = useState<string | null>(null);
  if (!sheet) return null;
  const close = () => {
    setError(null);
    onSheet(null);
  };
  const go = (next: Sheet) => {
    setError(null);
    onSheet(next);
  };
  /** Closes when it worked; a refusal is shown inside the sheet. */
  const run = async (job: () => Promise<unknown>) => {
    setError(null);
    try {
      await job();
      close();
    } catch (err) {
      setError(apiError(err).message);
    }
  };
  const then = (job: () => void) => () => {
    close();
    // iOS can't show the next sheet or picker while this one is still leaving
    if (Platform.OS === "ios") setTimeout(job, 400);
    else job();
  };
  const name = shown(c.other.name);
  const align = isRTL ? ("right" as const) : ("left" as const);
  const m = "message" in sheet ? sheet.message : null;
  const mine = m?.reactions.find((r) => r.userId === myId)?.emoji ?? null;

  return (
    <LifecycleSheet visible onClose={close} error={error} testID="chat-sheet">
      {sheet.kind === "message" && m ? (
        m.local ? (
          <>
            {m.local === "failed" ? <SheetRow icon="refresh" title={t("chatTryAgain")} onPress={then(() => act.retry(m))} /> : null}
            {m.local === "failed" ? <SheetRow icon="trash-outline" danger title={t("chatRemoveUnsent")} onPress={then(() => act.discard(m))} /> : <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{t("chatTickSending")}</AppText>}
          </>
        ) : (
          <>
            {c.access.write && m.type !== "deleted" ? (
              <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", backgroundColor: d.surface, borderRadius: 26, padding: 5 }}>
                {REACTIONS.map((emoji) => (
                  <Pressable key={emoji} testID={`react-${emoji}`} onPress={() => run(() => act.react(m, mine === emoji ? null : emoji))} accessibilityRole="button" accessibilityLabel={t("chatReactWith", { emoji })} accessibilityState={{ selected: mine === emoji }}
                    style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: mine === emoji ? d.tealTint : "transparent", borderWidth: mine === emoji ? 1.5 : 0, borderColor: d.teal }}>
                    <AppText style={{ fontSize: 25, lineHeight: 34 }}>{emoji}</AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {c.access.write && m.type !== "deleted" ? <SheetRow icon="arrow-undo-outline" title={t("chatReply")} onPress={then(() => act.reply(m))} /> : null}
            {canEdit(m, c.access.write, now) ? <SheetRow testID="chat-edit" icon="create-outline" title={t("chatEditUntil", { time: chatClock(ms(m.editableUntil), langOf(language)) })} onPress={then(() => act.edit(m))} /> : null}
            {m.type === "deleted" || m.from === "me" ? null : <SheetRow icon="flag-outline" title={t("chatReport")} onPress={then(() => act.report(m))} />}
            <SheetRow testID="chat-delete" icon="trash-outline" danger title={t("chatDelete")} onPress={() => go({ kind: "delete", message: m })} />
          </>
        )
      ) : null}
      {sheet.kind === "delete" && m ? (
        <>
          <SheetTitle>{t("chatDeleteTitle")}</SheetTitle>
          {canDeleteForEveryone(m, now) ? <SheetRow testID="chat-delete-all" icon="trash-outline" danger title={t("chatDeleteForAll")} body={t("chatDeleteForAllBody")} onPress={() => run(() => act.deleteForEveryone(m))} /> : null}
          <SheetRow testID="chat-delete-me" icon="eye-off-outline" title={t("chatDeleteForMe")} body={t("chatDeleteForMeBody")} onPress={() => run(() => act.deleteForMe(m))} />
          {m.from === "me" && m.type !== "deleted" && !canDeleteForEveryone(m, now) ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("chatDeleteTooOld")}</AppText> : null}
          <LifecycleButton label={t("cancel")} onPress={close} />
        </>
      ) : null}
      {sheet.kind === "reactions" && m ? (
        <>
          <SheetTitle>{t("chatReactionsTitle")}</SheetTitle>
          {m.reactions.map((r) => {
            const own = r.userId === myId;
            return <SheetRow key={r.userId} title={`${r.emoji}  ${own ? t("chatYou") : shown(r.name)}`} body={own && c.access.write ? t("chatRemoveReaction") : undefined} onPress={own && c.access.write ? () => run(() => act.react(m, null)) : undefined} />;
          })}
        </>
      ) : null}
      {sheet.kind === "attach" ? (
        <>
          <SheetRow icon="image-outline" title={t("chatPhotoLibrary")} onPress={then(() => act.photo("library"))} />
          <SheetRow icon="camera-outline" title={t("chatCamera")} onPress={then(() => act.photo("camera"))} />
          {c.canShareLocation ? <SheetRow testID="chat-location-open" icon="location-outline" title={t("chatShareLocation")} body={t("chatShareLocationBody")} onPress={then(act.location)} /> : null}
        </>
      ) : null}
      {sheet.kind === "menu" ? (
        <>
          {act.openRequest ? <SheetRow icon="document-text-outline" title={t("chatOpenRequest")} onPress={then(act.openRequest)} /> : null}
          {isMuted(c.state, now) ? (
            <SheetRow icon="notifications-outline" title={t("chatUnmute")} onPress={() => run(() => act.mute("off"))} />
          ) : (
            <SheetRow icon="notifications-off-outline" title={t("chatMuteTitle")} onPress={() => go({ kind: "mute" })} />
          )}
          {c.canManage ? <SheetRow testID="chat-clear" icon="remove-circle-outline" title={t("chatClear")} onPress={() => go({ kind: "clear" })} /> : null}
          {c.canManage ? <SheetRow testID="chat-remove" icon="trash-outline" title={t("chatRemove")} onPress={() => go({ kind: "remove" })} /> : null}
          <SheetRow icon="flag-outline" title={t("chatReportPerson")} onPress={then(() => act.report(null))} />
          {c.blockedByMe ? (
            <SheetRow testID="chat-unblock" icon="lock-open-outline" title={t("chatUnblock", { name })} onPress={() => run(() => act.setBlocked(false))} />
          ) : c.canBlock ? (
            <SheetRow testID="chat-block" icon="ban-outline" danger title={t("chatBlock", { name })} onPress={() => go({ kind: "block" })} />
          ) : null}
        </>
      ) : null}
      {sheet.kind === "mute" ? <MuteChoices onChoose={(mute) => run(() => act.mute(mute))} /> : null}
      {sheet.kind === "clear" ? <ConfirmBody title={t("chatClearTitle")} lines={[t("chatClearBody", { name })]} confirm={t("chatClear")} onConfirm={() => run(act.clear)} onCancel={close} /> : null}
      {sheet.kind === "remove" ? <ConfirmBody title={t("chatRemoveTitle")} lines={[t("chatRemoveBody", { name })]} confirm={t("chatRemove")} onConfirm={() => run(act.remove)} onCancel={close} /> : null}
      {sheet.kind === "block" ? (
        <ConfirmBody
          title={t("chatBlockTitle", { name })}
          lines={(c.kind === "blood_request" ? ["chatBlock1", "chatBlock2", "chatBlock3", "chatBlock4", "chatBlock5"] : ["chatBlockOrg1", "chatBlockOrg2", ...(c.key[0] === "s" ? ["chatBlockOrg3"] : [])]).map((k) => t(k, { name }))}
          confirm={t("chatBlockConfirm")}
          onConfirm={() => run(() => act.setBlocked(true))}
          onCancel={close}
        />
      ) : null}
    </LifecycleSheet>
  );
}
