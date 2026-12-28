import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import { isUrduText, RoundButton } from "./parts";
import { useDesign } from "../../theme/redesign";
import { textStyle } from "../../theme/typography";
import { useChatText } from "../../i18n/chatTranslations";
import { previewOf, type LocalMessage } from "../../chat/model";
import { useShownName } from "../../hooks/useShownName";

export type ComposerHandle = { focus: () => void; /** Text for an edit, or "" when it ends. */ setText: (text: string) => void; text: () => string };

type Props = {
  myId: string;
  maxLength: number;
  bottom: number;
  reply: LocalMessage | null;
  editing: LocalMessage | null;
  saving: boolean;
  suggestions: string[];
  suggestionsHidden: boolean;
  onHideSuggestions: (hidden: boolean) => void;
  onSuggestion: (text: string) => void;
  onSend: (text: string) => void;
  onSaveEdit: (text: string) => void;
  onCancel: () => void;
  /** Left out where only text can be sent (Help Chat). */
  onAttach?: () => void;
  onTyping: (on: boolean) => void;
};

// Where a message is written, with the reply or edit it belongs to and the optional
// suggestions above it. The text lives here, so typing redraws nothing else.
export default forwardRef<ComposerHandle, Props>(function Composer({ myId, maxLength, bottom, reply, editing, saving, suggestions, suggestionsHidden, onHideSuggestions, onSuggestion, onSend, onSaveEdit, onCancel, onAttach, onTyping }, ref) {
  const d = useDesign();
  const shown = useShownName();
  const { t, isRTL } = useChatText();
  const [text, setText] = useState("");
  const latest = useRef(text);
  latest.current = text;
  const input = useRef<TextInput>(null);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus(), setText, text: () => latest.current }), []);
  const row = isRTL ? ("row-reverse" as const) : ("row" as const);
  const align = isRTL ? ("right" as const) : ("left" as const);
  const target = editing ?? reply;
  const quoted = target ? previewOf(target) : null;
  const ready = !!text.trim() && !saving;
  const rtlInput = text ? isUrduText(text) : isRTL;

  const submit = () => {
    if (!ready) return;
    if (editing) return onSaveEdit(text.trim());
    onSend(text.trim());
    setText("");
  };
  const showSuggestions = suggestions.length > 0 && !target && !text;

  return (
    <View style={{ backgroundColor: d.surface, borderTopWidth: 1, borderColor: d.border, paddingBottom: bottom }}>
      {showSuggestions && !suggestionsHidden ? (
        <View testID="chat-suggestions" accessibilityLabel={t("chatSuggestions")} style={{ flexDirection: row, alignItems: "center", paddingTop: 6 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexDirection: row, gap: 8, paddingHorizontal: 12, flexGrow: 1 }}>
            {suggestions.map((s) => (
              <Pressable key={s} onPress={() => onSuggestion(s)} accessibilityRole="button" accessibilityHint={t("chatSuggestions")}
                style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", borderRadius: 20, borderWidth: 1, borderColor: d.teal, backgroundColor: pressed ? d.divider : d.tealTint, paddingHorizontal: 13 })}>
                <AppText variant="bodySmall" weight="medium" style={{ color: d.dark ? d.ink : "#075A4B" }}>{s}</AppText>
              </Pressable>
            ))}
          </ScrollView>
          <RoundButton icon="close" label={t("chatSuggestHide")} onPress={() => onHideSuggestions(true)} color={d.text2} size={40} />
        </View>
      ) : null}
      {target && quoted ? (
        <View style={{ flexDirection: row, alignItems: "center", marginHorizontal: 12, marginTop: 8, borderRadius: 14, overflow: "hidden", backgroundColor: d.canvasAlt }}>
          <View style={{ width: 4, alignSelf: "stretch", backgroundColor: d.teal }} />
          <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 6 }}>
            <AppText variant="caption" weight="semibold" numberOfLines={1} style={{ color: d.teal, textAlign: align }}>
              {editing ? t("chatEditing") : t("chatReplyTo", { name: target.senderId === myId ? t("chatYou") : shown(target.senderName) })}
            </AppText>
            <AppText variant="bodySmall" numberOfLines={1} style={{ color: d.text2, textAlign: align }}>{quoted.key ? t(quoted.key) : quoted.text}</AppText>
          </View>
          <RoundButton icon="close" label={t(editing ? "chatCancelEdit" : "chatCancelReply")} onPress={onCancel} color={d.text2} />
        </View>
      ) : null}
      <View style={{ flexDirection: row, alignItems: "flex-end", gap: 6, paddingHorizontal: 8, paddingTop: 8 }}>
        {editing || !onAttach ? null : <RoundButton testID="chat-attach" icon="add" label={t("chatAttach")} onPress={onAttach} color={d.teal} background={d.tealTint} />}
        <View style={{ flex: 1, flexDirection: row, alignItems: "flex-end", borderRadius: 22, borderWidth: 1, borderColor: d.border, backgroundColor: d.canvasAlt }}>
          <TextInput
            ref={input}
            testID="chat-input"
            value={text}
            onChangeText={(v) => {
              setText(v);
              if (!editing) onTyping(!!v.trim());
            }}
            onBlur={() => onTyping(false)}
            multiline
            maxLength={maxLength}
            placeholder={t("chatWrite")}
            placeholderTextColor={d.muted}
            accessibilityLabel={t("chatWrite")}
            style={{ ...textStyle("bodyLarge"), lineHeight: rtlInput ? 28 : 22, flex: 1, minHeight: 42, maxHeight: 130, color: d.ink, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 9, textAlign: rtlInput ? "right" : "left", writingDirection: rtlInput ? "rtl" : "ltr" }}
          />
          {showSuggestions && suggestionsHidden ? <RoundButton icon="bulb-outline" label={t("chatSuggestShow")} onPress={() => onHideSuggestions(false)} color={d.text2} size={42} /> : null}
        </View>
        <RoundButton testID="chat-send" icon={editing ? "checkmark" : "send"} label={t(editing ? "chatSaveEdit" : "chatSend")} onPress={submit} disabled={!ready} color="#FFFFFF" background={d.buttonBottom} flip={isRTL && !editing} />
      </View>
      {text.length > maxLength - 100 ? (
        <AppText variant="caption" style={{ color: text.length >= maxLength ? d.red : d.text2, textAlign: isRTL ? "left" : "right", paddingHorizontal: 16, paddingTop: 3 }}>{`${text.length}/${maxLength}`}</AppText>
      ) : null}
    </View>
  );
});
