import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import AppText from "../src/components/AppText";
import DeleteAccountModal from "../src/components/DeleteAccountModal";
import { DetailHeader, SmallButton } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import { SettingsCard, SettingsFailed, SettingsRow, SettingsRowsLoading, SettingsSection, settingsPage } from "../src/components/SettingsKit";
import Skeleton, { SkeletonGroup } from "../src/components/Skeleton";
import UserAvatar from "../src/components/UserAvatar";
import { ContactSheet, NameSheet, PasswordSheet } from "../src/account/AccountSheets";
import { apiError } from "../src/api/client";
import { donorApi } from "../src/api/donor";
import { userApi, type AccountProfile } from "../src/api/user";
import { useAlert } from "../src/context/AlertContext";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { resetTo } from "../src/navigation/stackReset";
import { forgetWorkspace } from "../src/navigation/workspaceStore";
import { useDesign } from "../src/theme/redesign";
import { accountDeletionRefused } from "../src/utils/lifecycleListModel";

type Sheet = "name" | "mobile" | "email" | "password" | "delete";

export default function AccountSettings() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const toast = useToast();
  const router = useRouter();
  const { user: authUser, signOut, updateUser } = useAuth();
  // undefined: loading, null: could not be loaded
  const [account, setAccount] = useState<AccountProfile | null | undefined>(undefined);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const close = () => setSheet(null);

  const load = useCallback(() => {
    setAccount(undefined);
    userApi.getProfile().then((res) => setAccount(res.data.user)).catch(() => setAccount(null));
  }, []);
  useEffect(load, [load]);

  const saved = (patch: Partial<AccountProfile>, title: string) => {
    setAccount((old) => old && { ...old, ...patch });
    close();
    toast(title);
  };

  // The phone's own picker needs no permission: it hands over only the chosen photo.
  const pickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.5, base64: true, aspect: [1, 1], allowsEditing: true });
      const photo = result.canceled ? null : result.assets?.[0];
      if (!photo?.base64) return;
      setUploading(true);
      const res = await userApi.updateProfilePicture(`data:${photo.mimeType || "image/jpeg"};base64,${photo.base64}`);
      const { profilePicture } = res.data.user;
      await updateUser({ profilePicture });
      saved({ profilePicture }, t("accPhotoSaved"));
    } catch (err) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setUploading(false);
    }
  };

  const confirmDeleteAccount = async () => {
    setDeleting(true);

    try {
      await donorApi.deleteAccount();

      close();

      await forgetWorkspace(authUser?.userId);

      await signOut();

      resetTo(router, "/guest-home");
    } catch (err: any) {
      close();

      // New Request Lifecycle (RL-51, K.4): refused while committed, with the
      // owner's wording from the server and a link to that request.
      const refused = accountDeletionRefused(err);
      if (refused) {
        alert(t("couldntDeleteAccount"), refused.message || t("lc2DeleteCommitted"), [
          { text: t("cancel"), style: "cancel" },
          ...(refused.cardId
            ? [{ text: t("lc2OpenRequest"), onPress: () => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: refused.cardId as string } } as any) }]
            : []),
        ]);
        return;
      }
      alert(t("couldntDeleteAccount"), apiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  const page = () => {
    if (account === undefined)
      return (
        <View testID="account-loading" style={settingsPage}>
          <SkeletonGroup style={[styles.photo, { gap: 14 }]}>
            <Skeleton width={88} height={88} radius={44} />
            <Skeleton width={110} height={16} />
          </SkeletonGroup>
          <SettingsSection title={t("accPersonal")}><SettingsRowsLoading rows={3} tile /></SettingsSection>
        </View>
      );
    if (account === null)
      return (
        <View style={[settingsPage, { paddingTop: 16 }]}>
          <SettingsCard>
            <SettingsFailed testID="account-failed" title={t("accLoadFailed")} body={t("setLoadFailedBody")} onRetry={load} />
          </SettingsCard>
        </View>
      );
    return (
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        <Pressable testID="account-photo" onPress={pickPhoto} disabled={uploading} accessibilityRole="button" accessibilityState={{ busy: uploading }} accessibilityLabel={t("changePhotoLabel")} style={({ pressed }) => [styles.photo, { opacity: pressed ? 0.8 : 1 }]}>
          <View>
            <UserAvatar uri={account.profilePicture} name={account.fullName || authUser?.name} size={88} fontSize={34} backgroundColor={d.buttonBottom} textColor="#FFFFFF" />
            <View style={[styles.camera, { backgroundColor: d.surface, borderColor: d.border }]}>
              {uploading ? <ActivityIndicator size="small" color={d.teal} /> : <Icon name="camera-outline" size={18} color={d.teal} />}
            </View>
          </View>
          <AppText variant="button" style={{ color: d.teal, marginTop: 12 }}>{t("changePhotoLabel")}</AppText>
        </Pressable>

        <SettingsSection title={t("accPersonal")}>
          <SettingsRow testID="account-name" symbol="person" label={t("fullNameLabel")} hint={account.fullName} onPress={() => setSheet("name")} />
          <SettingsRow
            testID="account-mobile"
            icon="phone-portrait-outline"
            label={t("mobileNumberLabel")}
            hint={account.phone ? `\u2066${account.phone}\u2069` : t("noMobileAdded")}
            value={t(account.phone ? "verifiedWord" : "accAdd")}
            valueTone={account.phone ? "ok" : "action"}
            onPress={() => setSheet("mobile")}
          />
          <SettingsRow
            testID="account-email"
            symbol="mail"
            label={t("emailSection")}
            hint={account.email || t("noEmailAdded")}
            value={t(account.email ? "verifiedWord" : "accAdd")}
            valueTone={account.email ? "ok" : "action"}
            onPress={() => setSheet("email")}
            last
          />
        </SettingsSection>

        {account.canChangePassword && (
          <SettingsSection title={t("accSecurity")}>
            <SettingsRow testID="account-password" symbol="lock" label={t("accPassword")} hint={t("accPasswordHint")} onPress={() => setSheet("password")} last />
          </SettingsSection>
        )}

        <SettingsSection title={t("deleteAccountHeading")}>
          <View style={{ padding: 16, gap: 14 }}>
            <AppText variant="body" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{t("deleteAccountShortBody")}</AppText>
            <SmallButton label={t("deleteMyAccount")} variant="dangerOutline" height={50} style={{ borderRadius: 30 }} disabled={deleting} onPress={() => setSheet("delete")} />
          </View>
        </SettingsSection>

        <NameSheet
          visible={sheet === "name"}
          onClose={close}
          name={account.fullName}
          onSaved={(fullName) => {
            void updateUser({ name: fullName });
            saved({ fullName }, t("accNameSaved"));
          }}
        />
        <ContactSheet kind="mobile" current={account.phone} visible={sheet === "mobile"} onClose={close} onSaved={(phone) => saved({ phone }, t("mobileUpdatedTitle"))} />
        <ContactSheet
          kind="email"
          current={account.email}
          visible={sheet === "email"}
          onClose={close}
          onSaved={(email) => {
            void updateUser({ email });
            saved({ email }, t("emailUpdatedTitle"));
          }}
        />
        <PasswordSheet visible={sheet === "password"} onClose={close} onSaved={() => saved({}, t("passwordChangedTitle"))} />
        <DeleteAccountModal visible={sheet === "delete"} loading={deleting} onCancel={close} onConfirm={confirmDeleteAccount} />
        <BottomInset />
      </ScrollView>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("accountSettingsTitle")} onBack={() => router.back()} />
      {page()}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { alignSelf: "center", alignItems: "center", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 },
  camera: { position: "absolute", right: -4, bottom: -2, width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
