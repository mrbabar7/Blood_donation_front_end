// The two full-screen photo views: check a photo before sending it, and look at one.
import React, { useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "../AppText";
import ConversationImage from "./ConversationImage";
import { isUrduText, RoundButton } from "./parts";
import { textStyle } from "../../theme/typography";
import { useChatText } from "../../i18n/chatTranslations";
import type { PhotoFile } from "../../api/chats";
import type { LocalMessage } from "../../chat/model";

export function PhotoPreview({ photo, caption, maxLength, onSend, onClose }: { photo: PhotoFile; caption: string; maxLength: number; onSend: (caption: string) => void; onClose: () => void }) {
  const { t, isRTL } = useChatText();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(caption);
  const rtl = text ? isUrduText(text) : isRTL;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: "#0B1211", paddingTop: insets.top }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", paddingHorizontal: 4, minHeight: 56 }}>
          <RoundButton icon="close" label={t("cancel")} onPress={onClose} color="#FFFFFF" />
          <AppText accessibilityRole="header" variant="h4" style={{ color: "#FFFFFF", flex: 1, textAlign: isRTL ? "right" : "left", paddingHorizontal: 6 }}>{t("chatPhotoPreview")}</AppText>
        </View>
        <Image source={{ uri: photo.uri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={t("chatPhoto")} />
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "flex-end", gap: 8, padding: 10, paddingBottom: Math.max(insets.bottom, 10) }}>
          <TextInput value={text} onChangeText={setText} multiline maxLength={maxLength} placeholder={t("chatCaption")} placeholderTextColor="#A9BBB6" accessibilityLabel={t("chatCaption")}
            style={{ ...textStyle("bodyLarge"), flex: 1, minHeight: 46, maxHeight: 120, borderRadius: 23, backgroundColor: "#22302D", color: "#FFFFFF", paddingHorizontal: 16, paddingVertical: 11, textAlign: rtl ? "right" : "left" }} />
          <RoundButton testID="photo-send" icon="send" label={t("chatSend")} onPress={() => onSend(text.trim())} color="#FFFFFF" background="#0D8772" size={46} flip={isRTL} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PhotoViewer({ message, title, onClose }: { message: LocalMessage; title: string; onClose: () => void }) {
  const { t, isRTL } = useChatText();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000000" }}>
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent contentContainerStyle={{ width, height }} showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
          <ConversationImage full path={message.image?.path ?? ""} localUri={message.file?.uri} failedText={t("chatPhotoFailed")} label={t("chatPhoto")} />
        </ScrollView>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", minHeight: insets.top + 56, paddingHorizontal: 4, backgroundColor: "rgba(0,0,0,0.5)" }}>
          <RoundButton icon="close" label={t("chatClose")} onPress={onClose} color="#FFFFFF" />
          <AppText variant="bodySmall" numberOfLines={1} style={{ color: "#FFFFFF", flex: 1, textAlign: isRTL ? "right" : "left", paddingHorizontal: 6 }}>{title}</AppText>
        </View>
        {message.text ? (
          <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <AppText variant="body" style={{ color: "#FFFFFF", textAlign: isUrduText(message.text) ? "right" : "left" }}>{message.text}</AppText>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
