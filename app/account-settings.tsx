// import React, { useEffect, useState } from "react";
// import { View, Text, ScrollView, Pressable } from "react-native";
// import { useRouter } from "expo-router";
// import * as ImagePicker from "expo-image-picker";
// import { userApi } from "../src/api/user";
// import { donorApi } from "../src/api/donor";
// import { apiError } from "../src/api/client";
// import { useAuth } from "../src/context/AuthContext";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import ScreenLoader from "../src/components/ScreenLoader";
// import DeleteAccountModal from "../src/components/DeleteAccountModal";
// import { AuthHeader } from "../src/components/AuthKit";
// import {
//   Card,
//   FormField,
//   SectionLabel,
//   SmallButton,
// } from "../src/components/DesignKit";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle } from "../src/theme/typography";
// import Icon from "../src/components/Icon";
// import UserAvatar from "../src/components/UserAvatar";

// export default function AccountSettings() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { user: authUser, signOut, updateUser } = useAuth();
//   const align = isRTL ? "right" : "left";

//   const [loading, setLoading] = useState(true);
//   const [email, setEmail] = useState("");
//   const [profilePicture, setProfilePicture] = useState("");
//   const [uploadingPicture, setUploadingPicture] = useState(false);

//   const [name, setName] = useState("");
//   // `phone` is the verified number currently on the account. It only changes
//   // after the server confirms the SMS code (see verifyPhoneOtp below).
//   const [phone, setPhone] = useState("");
//   const [savingInfo, setSavingInfo] = useState(false);

//   // Server-decided: only manual (email + password) accounts manage a password.
//   const [canChangePassword, setCanChangePassword] = useState(false);

//   // Mobile number change / add (SMS verification)
//   const [phoneEditing, setPhoneEditing] = useState(false);
//   const [newPhone, setNewPhone] = useState("+92");
//   const [phoneOtp, setPhoneOtp] = useState("");
//   const [phoneOtpRequested, setPhoneOtpRequested] = useState(false);
//   const [requestingPhoneOtp, setRequestingPhoneOtp] = useState(false);
//   const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);

//   // Phone-only accounts start with no email: show "No email added" + an Add
//   // Email action instead of an empty field.
//   const [addingEmail, setAddingEmail] = useState(false);

//   const [newEmail, setNewEmail] = useState("");
//   const [emailOtp, setEmailOtp] = useState("");
//   const [otpRequested, setOtpRequested] = useState(false);
//   const [requestingOtp, setRequestingOtp] = useState(false);
//   const [verifyingOtp, setVerifyingOtp] = useState(false);
//   const [resendingOtp, setResendingOtp] = useState(false);

//   const [currentPassword, setCurrentPassword] = useState("");
//   const [newPassword, setNewPassword] = useState("");
//   const [confirmPassword, setConfirmPassword] = useState("");
//   const [changingPassword, setChangingPassword] = useState(false);

//   const [deleting, setDeleting] = useState(false);
//   const [deleteModalVisible, setDeleteModalVisible] = useState(false);

//   useEffect(() => {
//     userApi
//       .getProfile()
//       .then((res) => {
//         const u = res.data.user;
//         setName(u.fullName ?? "");
//         setPhone(u.phone ?? "");
//         setCanChangePassword(!!u.canChangePassword);
//         setEmail(u.email ?? "");
//         setProfilePicture(u.profilePicture ?? "");
//       })
//       .catch((err: any) =>
//         alert(t("couldntLoadProfile"), apiError(err).message),
//       )
//       .finally(() => setLoading(false));
//   }, []);

//   // Uploaded server-side to the app's image store (Cloudinary — see
//   // utils/imageUpload.js) via PUT /user/profile-picture, which also saves the
//   // URL on the user. Local state, the shared auth user (drawer, headers,
//   // Profile ...) and the success message are only updated AFTER that call
//   // has succeeded.
//   const pickProfilePicture = async () => {
//     const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
//     if (status !== "granted") {
//       return alert(t("permissionNeededTitle"), t("locationAccessDistanceDesc"));
//     }
//     const result = await ImagePicker.launchImageLibraryAsync({
//       mediaTypes: ImagePicker.MediaTypeOptions.Images,
//       quality: 0.5,
//       base64: true,
//       aspect: [1, 1],
//       allowsEditing: true,
//     });
//     if (result.canceled || !result.assets?.[0]?.base64) return;
//     const mime = result.assets[0].mimeType || "image/jpeg";
//     const dataUri = `data:${mime};base64,${result.assets[0].base64}`;
//     setUploadingPicture(true);
//     try {
//       const res = await userApi.updateProfilePicture(dataUri);
//       const url = res.data.user.profilePicture;
//       setProfilePicture(url);
//       await updateUser({ profilePicture: url });
//       alert(t("savedTitle"), t("profileUpdatedBody"));
//     } catch (err: any) {
//       alert(t("couldntSave"), apiError(err).message);
//     } finally {
//       setUploadingPicture(false);
//     }
//   };

//   const saveInfo = async () => {
//     if (!name.trim()) return alert(t("missingNameTitle"), t("fillFullName"));
//     setSavingInfo(true);
//     try {
//       // Name only: the mobile number is changed exclusively through the
//       // verified SMS flow below, never through this save.
//       const res = await userApi.updateProfile({
//         fullName: name.trim(),
//       });
//       await updateUser({ name: res.data.user.fullName });
//       alert(t("savedTitle"), t("profileUpdatedBody"));
//     } catch (err: any) {
//       alert(t("couldntSave"), apiError(err).message);
//     } finally {
//       setSavingInfo(false);
//     }
//   };

//   const startPhoneEdit = () => {
//     setPhoneEditing(true);
//     setPhoneOtpRequested(false);
//     setPhoneOtp("");
//     setNewPhone("+92");
//   };

//   // Backing out at any point leaves the current number untouched: nothing is
//   // stored server-side until the code is verified.
//   const cancelPhoneEdit = () => {
//     setPhoneEditing(false);
//     setPhoneOtpRequested(false);
//     setPhoneOtp("");
//     setNewPhone("+92");
//   };

//   const normalizedNewPhone = newPhone.replace(/[\s-]/g, "");
//   const newPhoneValid = /^\+?[1-9]\d{7,14}$/.test(normalizedNewPhone);

//   const requestPhoneOtp = async (isResend = false) => {
//     if (!newPhoneValid) return alert(t("errorTitle"), t("missingMobileBody"));
//     setRequestingPhoneOtp(true);
//     try {
//       await userApi.requestPhoneChange(normalizedNewPhone);
//       setPhoneOtpRequested(true);
//       if (isResend) setPhoneOtp("");
//       alert(
//         t("mobileCodeSentTitle"),
//         t("mobileCodeSentBody").replace("{n}", normalizedNewPhone),
//       );
//     } catch (err: any) {
//       alert(t("couldntSendSmsCode"), apiError(err).message);
//     } finally {
//       setRequestingPhoneOtp(false);
//     }
//   };

//   const verifyPhoneOtp = async () => {
//     if (!phoneOtp.trim()) return alert(t("errorTitle"), t("enterFullCode"));
//     setVerifyingPhoneOtp(true);
//     try {
//       const res = await userApi.verifyPhoneChange(
//         normalizedNewPhone,
//         phoneOtp.trim(),
//       );
//       setPhone(res.data.phone);
//       cancelPhoneEdit();
//       alert(t("mobileUpdatedTitle"), t("mobileUpdatedBody"));
//     } catch (err: any) {
//       // Expired / wrong / too-many-attempts: the old number stays active and
//       // the code field stays open so the user can retry or resend.
//       alert(t("couldntVerifyMobile"), apiError(err).message);
//     } finally {
//       setVerifyingPhoneOtp(false);
//     }
//   };

//   const requestEmailOtp = async () => {
//     if (!newEmail.trim()) return alert(t("errorTitle"), t("missingEmailBody"));
//     setRequestingOtp(true);
//     try {
//       await userApi.requestEmailChange(newEmail.trim());
//       setOtpRequested(true);
//       alert(t("emailChangeRequestedTitle"), t("newCodeSentToEmail"));
//     } catch (err: any) {
//       alert(t("couldntRequestEmailChange"), apiError(err).message);
//     } finally {
//       setRequestingOtp(false);
//     }
//   };

//   const resendEmailOtp = async () => {
//     setResendingOtp(true);
//     try {
//       await userApi.resendEmailChangeOtp();
//       setEmailOtp("");
//       alert(t("codeResentTitle"), t("newCodeSentToEmail"));
//     } catch (err: any) {
//       alert(t("couldntResendEmailChangeCode"), apiError(err).message);
//     } finally {
//       setResendingOtp(false);
//     }
//   };

//   // Lets the user back out of the OTP step if they mistyped the new address.
//   const changeEmailAddress = () => {
//     setOtpRequested(false);
//     setEmailOtp("");
//   };

//   const cancelAddEmail = () => {
//     setAddingEmail(false);
//     setOtpRequested(false);
//     setNewEmail("");
//     setEmailOtp("");
//   };

//   const verifyEmailOtp = async () => {
//     if (!emailOtp.trim()) return alert(t("errorTitle"), t("enterFullCode"));
//     setVerifyingOtp(true);
//     try {
//       const res = await userApi.verifyEmailChange(emailOtp.trim());
//       setEmail(res.data.newEmail);
//       setNewEmail("");
//       setEmailOtp("");
//       setOtpRequested(false);
//       setAddingEmail(false);
//       await updateUser({ email: res.data.newEmail });
//       alert(t("emailUpdatedTitle"), t("emailUpdatedBody"));
//     } catch (err: any) {
//       alert(t("couldntVerifyEmailChange"), apiError(err).message);
//     } finally {
//       setVerifyingOtp(false);
//     }
//   };

//   const changePassword = async () => {
//     if (!currentPassword || !newPassword)
//       return alert(t("errorTitle"), t("missingPasswordFieldsBody"));
//     if (newPassword !== confirmPassword)
//       return alert(t("errorTitle"), t("passwordsDontMatch"));
//     setChangingPassword(true);
//     try {
//       await userApi.changePassword(currentPassword, newPassword);
//       setCurrentPassword("");
//       setNewPassword("");
//       setConfirmPassword("");
//       alert(t("passwordChangedTitle"), t("passwordChangedBody"));
//     } catch (err: any) {
//       alert(t("couldntChangePassword"), apiError(err).message);
//     } finally {
//       setChangingPassword(false);
//     }
//   };

//   const confirmDeleteAccount = async () => {
//     setDeleting(true);
//     try {
//       await donorApi.deleteAccount();
//       setDeleteModalVisible(false);
//       await signOut();
//       router.replace("/guest-home");
//     } catch (err: any) {
//       setDeleteModalVisible(false);
//       alert(t("couldntDeleteAccount"), apiError(err).message);
//     } finally {
//       setDeleting(false);
//     }
//   };

//   const header = (
//     <AuthHeader
//       title={t("accountSettingsTitle")}
//       onBack={() => router.back()}
//     />
//   );

//   if (loading) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         {header}
//         <ScreenLoader />
//       </View>
//     );
//   }

//   const gap = { height: 12 } as const;
//   // Phone-only accounts can have no email: show "No email added" + Add Email
//   // until they choose to add one. Accounts with an email keep the change form.
//   const hasEmail = !!email;
//   const showEmailForm = hasEmail || addingEmail;

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       {header}
//       <ScrollView
//         contentContainerStyle={{
//           paddingHorizontal: 17,
//           paddingTop: 15,
//           paddingBottom: 100,
//         }}
//         keyboardShouldPersistTaps="handled"
//       >
//         {/* IDENTITY */}
//         <SectionLabel>{t("setIdentity")}</SectionLabel>
//         <Card style={{ marginTop: 5, padding: 15 }}>
//           <Pressable
//             onPress={pickProfilePicture}
//             disabled={uploadingPicture}
//             accessibilityRole="button"
//             style={{
//               flexDirection: isRTL ? "row-reverse" : "row",
//               alignItems: "center",
//               marginBottom: 14,
//               opacity: uploadingPicture ? 0.6 : 1,
//             }}
//           >
//             <UserAvatar
//               uri={profilePicture}
//               name={name || authUser?.name}
//               size={44}
//             />
//             <Text
//               style={{
//                 ...textStyle("label", "semibold"),
//                 color: d.teal,
//                 marginHorizontal: 12,
//               }}
//             >
//               {t("changePhotoLabel")}
//             </Text>
//           </Pressable>

//           <FormField
//             label={t("fullNameLabel")}
//             value={name}
//             onChangeText={setName}
//           />
//           <View
//             style={{
//               marginTop: 12,
//               alignItems: isRTL ? "flex-end" : "flex-start",
//             }}
//           >
//             <SmallButton
//               label={t("saveChanges")}
//               variant="primary"
//               height={44}
//               onPress={saveInfo}
//               disabled={savingInfo}
//               style={{ borderRadius: 14 }}
//             />
//           </View>
//           <View
//             style={{
//               height: 1,
//               backgroundColor: d.borderSoft,
//               marginVertical: 16,
//             }}
//           />
//           {/* MOBILE NUMBER — shown for every sign-in method when present;
//               changing it needs an SMS code and only then replaces it. */}
//           <Text
//             style={{
//               ...textStyle("label", "semibold"),
//               color: d.ink,
//               marginBottom: 6,
//               textAlign: align,
//             }}
//           >
//             {t("mobileNumberLabel")}
//           </Text>
//           <View
//             style={{
//               flexDirection: isRTL ? "row-reverse" : "row",
//               alignItems: "center",
//             }}
//           >
//             {!!phone && (
//               <Icon symbol="verified" size="small" color={d.okIcon} />
//             )}
//             <Text
//               style={{
//                 flex: 1,
//                 ...textStyle("label"),
//                 color: phone ? d.ink : d.text2,
//                 marginHorizontal: 8,
//                 textAlign: align,
//               }}
//               numberOfLines={1}
//             >
//               {phone || t("noMobileAdded")}
//             </Text>
//             {!!phone && (
//               <Text
//                 style={{ ...textStyle("bodySmall", "semibold"), color: d.okText }}
//               >
//                 {t("verifiedWord")}
//               </Text>
//             )}
//           </View>
//           {!phoneEditing ? (
//             <View
//               style={{
//                 marginTop: 10,
//                 alignItems: isRTL ? "flex-end" : "flex-start",
//               }}
//             >
//               <SmallButton
//                 label={phone ? t("changeMobileAction") : t("addMobileAction")}
//                 variant="outline"
//                 ink
//                 height={40}
//                 style={{ borderRadius: 14 }}
//                 onPress={startPhoneEdit}
//               />
//             </View>
//           ) : (
//             <View style={{ marginTop: 12 }}>
//               <FormField
//                 label={t("newMobileLabel")}
//                 value={newPhone}
//                 onChangeText={(v) => {
//                   setNewPhone(v);
//                   // Editing the number invalidates any code already sent.
//                   if (phoneOtpRequested) {
//                     setPhoneOtpRequested(false);
//                     setPhoneOtp("");
//                   }
//                 }}
//                 keyboardType="phone-pad"
//                 autoCapitalize="none"
//                 placeholder="+92 300 1234567"
//               />
//               <Text
//                 style={{
//                   ...textStyle("bodySmall"),
//                   color: d.text2,
//                   marginTop: 6,
//                   textAlign: align,
//                 }}
//               >
//                 {t("mobileChangeNote")}
//               </Text>
//               {!phoneOtpRequested ? (
//                 <View
//                   style={{
//                     marginTop: 12,
//                     flexDirection: isRTL ? "row-reverse" : "row",
//                     alignItems: "center",
//                   }}
//                 >
//                   <SmallButton
//                     label={t("sendSmsCode")}
//                     variant="primary"
//                     height={44}
//                     style={{ borderRadius: 14 }}
//                     onPress={() => requestPhoneOtp(false)}
//                     disabled={requestingPhoneOtp || !newPhoneValid}
//                   />
//                   <Pressable
//                     onPress={cancelPhoneEdit}
//                     accessibilityRole="button"
//                     style={{ marginHorizontal: 16, paddingVertical: 10 }}
//                   >
//                     <Text
//                       style={{
//                         ...textStyle("label", "semibold"),
//                         color: d.teal,
//                       }}
//                     >
//                       {t("cancelLabel")}
//                     </Text>
//                   </Pressable>
//                 </View>
//               ) : (
//                 <>
//                   <View style={{ marginTop: 12 }}>
//                     <FormField
//                       label={t("verificationCodeLabel")}
//                       value={phoneOtp}
//                       onChangeText={setPhoneOtp}
//                       keyboardType="number-pad"
//                       maxLength={6}
//                     />
//                   </View>
//                   <View
//                     style={{
//                       marginTop: 14,
//                       alignItems: isRTL ? "flex-end" : "flex-start",
//                     }}
//                   >
//                     <SmallButton
//                       label={t("verifyAndUpdateMobile")}
//                       variant="primary"
//                       height={44}
//                       style={{ borderRadius: 14 }}
//                       onPress={verifyPhoneOtp}
//                       disabled={verifyingPhoneOtp}
//                     />
//                   </View>
//                   <View
//                     style={{
//                       flexDirection: isRTL ? "row-reverse" : "row",
//                       justifyContent: "space-between",
//                       marginTop: 12,
//                     }}
//                   >
//                     <Pressable
//                       onPress={() => requestPhoneOtp(true)}
//                       disabled={requestingPhoneOtp}
//                       accessibilityRole="button"
//                     >
//                       <Text
//                         style={{
//                           ...textStyle("label", "semibold"),
//                           color: d.teal,
//                           opacity: requestingPhoneOtp ? 0.5 : 1,
//                         }}
//                       >
//                         {t("resendVerificationCode")}
//                       </Text>
//                     </Pressable>
//                     <Pressable onPress={cancelPhoneEdit} accessibilityRole="button">
//                       <Text
//                         style={{
//                           ...textStyle("label", "semibold"),
//                           color: d.teal,
//                         }}
//                       >
//                         {t("cancelLabel")}
//                       </Text>
//                     </Pressable>
//                   </View>
//                 </>
//               )}
//             </View>
//           )}
//         </Card>

//         {/* EMAIL ADDRESS */}
//         <SectionLabel style={{ marginTop: 15 }}>
//           {t("emailSection")}
//         </SectionLabel>
//         <Card style={{ marginTop: 5, padding: 15 }}>
//           {hasEmail ? (
//           <View
//             style={{
//               flexDirection: isRTL ? "row-reverse" : "row",
//               alignItems: "center",
//               marginBottom: 14,
//             }}
//           >
//             <Icon symbol="verified" size="small" color={d.okIcon} />
//             <Text
//               style={{
//                 flex: 1,
//                 ...textStyle("label"),
//                 color: d.ink,
//                 marginHorizontal: 8,
//                 textAlign: align,
//               }}
//               numberOfLines={1}
//             >
//               {email}
//             </Text>
//             <Text
//               style={{ ...textStyle("bodySmall", "semibold"), color: d.okText }}
//             >
//               {t("verifiedWord")}
//             </Text>
//           </View>
//           ) : (
//             <Text
//               style={{
//                 ...textStyle("label"),
//                 color: d.text2,
//                 textAlign: align,
//                 marginBottom: showEmailForm ? 14 : 0,
//               }}
//             >
//               {t("noEmailAdded")}
//             </Text>
//           )}
//           {!showEmailForm && (
//             <View
//               style={{
//                 marginTop: 12,
//                 alignItems: isRTL ? "flex-end" : "flex-start",
//               }}
//             >
//               <SmallButton
//                 label={t("addEmailAction")}
//                 variant="primary"
//                 height={44}
//                 style={{ borderRadius: 14 }}
//                 onPress={() => setAddingEmail(true)}
//               />
//             </View>
//           )}
//           {showEmailForm && (
//           <>
//           <FormField
//             label={t("newEmailShort")}
//             value={newEmail}
//             onChangeText={setNewEmail}
//             keyboardType="email-address"
//             autoCapitalize="none"
//             placeholder="new@email.com"
//           />
//           {!otpRequested ? (
//             <View
//               style={{
//                 marginTop: 14,
//                 alignItems: isRTL ? "flex-end" : "flex-start",
//               }}
//             >
//               <SmallButton
//                 label={t("sendVerificationCode")}
//                 variant="outline"
//                 ink
//                 height={45}
//                 style={{ borderRadius: 14 }}
//                 onPress={requestEmailOtp}
//                 disabled={requestingOtp || !newEmail.trim()}
//               />
//             </View>
//           ) : (
//             <>
//               <View style={{ marginTop: 12 }}>
//                 <FormField
//                   label={t("verificationCodeLabel")}
//                   value={emailOtp}
//                   onChangeText={setEmailOtp}
//                   keyboardType="number-pad"
//                   maxLength={6}
//                 />
//               </View>
//               <View
//                 style={{
//                   marginTop: 14,
//                   alignItems: isRTL ? "flex-end" : "flex-start",
//                 }}
//               >
//                 <SmallButton
//                   label={t("verifyAndUpdateEmail")}
//                   variant="primary"
//                   height={44}
//                   style={{ borderRadius: 14 }}
//                   onPress={verifyEmailOtp}
//                   disabled={verifyingOtp}
//                 />
//               </View>
//               <View
//                 style={{
//                   flexDirection: isRTL ? "row-reverse" : "row",
//                   justifyContent: "space-between",
//                   marginTop: 12,
//                 }}
//               >
//                 <Pressable onPress={resendEmailOtp} disabled={resendingOtp}>
//                   <Text
//                     style={{
//                       ...textStyle("label", "semibold"),
//                       color: d.teal,
//                       opacity: resendingOtp ? 0.5 : 1,
//                     }}
//                   >
//                     {t("resendVerificationCode")}
//                   </Text>
//                 </Pressable>
//                 <Pressable onPress={changeEmailAddress}>
//                   <Text
//                     style={{
//                       ...textStyle("label", "semibold"),
//                       color: d.teal,
//                     }}
//                   >
//                     {t("changeEmailAction")}
//                   </Text>
//                 </Pressable>
//               </View>
//             </>
//           )}
//           <Text
//             style={{
//               ...textStyle("bodySmall"),
//               color: d.text2,
//               marginTop: 10,
//               textAlign: align,
//             }}
//           >
//             {t("emailChangeNote")}
//           </Text>
//           {!hasEmail && (
//             <Pressable
//               onPress={cancelAddEmail}
//               accessibilityRole="button"
//               style={{
//                 marginTop: 8,
//                 paddingVertical: 8,
//                 alignSelf: isRTL ? "flex-end" : "flex-start",
//               }}
//             >
//               <Text
//                 style={{ ...textStyle("label", "semibold"), color: d.teal }}
//               >
//                 {t("cancelLabel")}
//               </Text>
//             </Pressable>
//           )}
//           </>
//           )}
//         </Card>

//         {/* PASSWORD — manual (email + password) accounts only. The backend
//             also rejects password changes for every other sign-in method. */}
//         {canChangePassword && (
//           <>
//         <SectionLabel style={{ marginTop: 15 }}>
//           {t("passwordSection")}
//         </SectionLabel>
//         <Card style={{ marginTop: 5, padding: 15 }}>
//           <FormField
//             label={t("currentPasswordLabel")}
//             value={currentPassword}
//             onChangeText={setCurrentPassword}
//             secureTextEntry
//             autoCapitalize="none"
//           />
//           <View style={gap} />
//           <FormField
//             label={t("newPasswordLabel")}
//             value={newPassword}
//             onChangeText={setNewPassword}
//             secureTextEntry
//             autoCapitalize="none"
//           />
//           <View style={gap} />
//           <FormField
//             label={t("confirmNewPasswordLabel")}
//             value={confirmPassword}
//             onChangeText={setConfirmPassword}
//             secureTextEntry
//             autoCapitalize="none"
//           />
//           <View
//             style={{
//               marginTop: 14,
//               alignItems: isRTL ? "flex-end" : "flex-start",
//             }}
//           >
//             <SmallButton
//               label={t("changePasswordButton")}
//               variant="outline"
//               ink
//               height={45}
//               style={{ borderRadius: 14 }}
//               onPress={changePassword}
//               disabled={changingPassword}
//             />
//           </View>
//         </Card>
//           </>
//         )}

//         {/* Delete account */}
//         <Card tone="danger" style={{ marginTop: 48, padding: 15 }}>
//           <Text
//             style={{
//               ...textStyle("body", "semibold"),
//               color: d.ink,
//               textAlign: align,
//             }}
//           >
//             {t("deleteAccountHeading")}
//           </Text>
//           <Text
//             style={{
//               ...textStyle("label", "regular"),
//               color: d.text2,
//               marginTop: 8,
//               textAlign: align,
//             }}
//           >
//             {t("deleteAccountShortBody")}
//           </Text>
//           <View
//             style={{
//               marginTop: 14,
//               alignItems: isRTL ? "flex-end" : "flex-start",
//             }}
//           >
//             <SmallButton
//               label={t("deleteMyAccount")}
//               variant="dangerOutline"
//               height={36}
//               style={{ borderRadius: 10 }}
//               onPress={() => setDeleteModalVisible(true)}
//               disabled={deleting}
//             />
//           </View>
//         </Card>

//         <DeleteAccountModal
//           visible={deleteModalVisible}
//           loading={deleting}
//           onCancel={() => setDeleteModalVisible(false)}
//           onConfirm={confirmDeleteAccount}
//         />
//       </ScrollView>
//     </View>
//   );
// }

import React, { useEffect, useState } from "react";

import { View, Text, ScrollView, Pressable } from "react-native";

import { useRouter } from "expo-router";

import * as ImagePicker from "expo-image-picker";

import { userApi } from "../src/api/user";

import { donorApi } from "../src/api/donor";

import { apiError } from "../src/api/client";

import { useAuth } from "../src/context/AuthContext";

import { useLanguage } from "../src/context/LanguageContext";

import { useAlert } from "../src/context/AlertContext";

import ScreenLoader from "../src/components/ScreenLoader";

import DeleteAccountModal from "../src/components/DeleteAccountModal";
import { accountDeletionRefused } from "../src/utils/lifecycleListModel";

import { AuthHeader } from "../src/components/AuthKit";

import {
  Card,
  FormField,
  SectionLabel,
  SmallButton,
} from "../src/components/DesignKit";

import { useDesign } from "../src/theme/redesign";

import { textStyle } from "../src/theme/typography";

import Icon from "../src/components/Icon";

import UserAvatar from "../src/components/UserAvatar";

export default function AccountSettings() {
  const d = useDesign();

  const { t, isRTL } = useLanguage();

  const alert = useAlert();

  const router = useRouter();

  const { user: authUser, signOut, updateUser } = useAuth();

  const align = isRTL ? "right" : "left";

  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState("");

  const [profilePicture, setProfilePicture] = useState("");

  const [uploadingPicture, setUploadingPicture] = useState(false);

  const [name, setName] = useState("");

  // `phone` is the verified number currently on the account. It only changes

  // after the server confirms the SMS code (see verifyPhoneOtp below).

  const [phone, setPhone] = useState("");

  const [savingInfo, setSavingInfo] = useState(false);

  // Server-decided: only manual (email + password) accounts manage a password.

  const [canChangePassword, setCanChangePassword] = useState(false);

  // Mobile number change / add (SMS verification)

  const [phoneEditing, setPhoneEditing] = useState(false);

  const [newPhone, setNewPhone] = useState("+92");

  const [phoneOtp, setPhoneOtp] = useState("");

  const [phoneOtpRequested, setPhoneOtpRequested] = useState(false);

  const [requestingPhoneOtp, setRequestingPhoneOtp] = useState(false);

  const [verifyingPhoneOtp, setVerifyingPhoneOtp] = useState(false);

  // Phone-only accounts start with no email: show "No email added" + an Add

  // Email action instead of an empty field.

  const [addingEmail, setAddingEmail] = useState(false);

  const [newEmail, setNewEmail] = useState("");

  const [emailOtp, setEmailOtp] = useState("");

  const [otpRequested, setOtpRequested] = useState(false);

  const [requestingOtp, setRequestingOtp] = useState(false);

  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [resendingOtp, setResendingOtp] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [changingPassword, setChangingPassword] = useState(false);

  const [deleting, setDeleting] = useState(false);

  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  useEffect(() => {
    userApi

      .getProfile()

      .then((res) => {
        const u = res.data.user;

        setName(u.fullName ?? "");

        setPhone(u.phone ?? "");

        setCanChangePassword(!!u.canChangePassword);

        setEmail(u.email ?? "");

        setProfilePicture(u.profilePicture ?? "");
      })

      .catch((err: any) =>
        alert(t("couldntLoadProfile"), apiError(err).message),
      )

      .finally(() => setLoading(false));
  }, []);

  // Uploaded server-side to the app's image store (Cloudinary — see

  // utils/imageUpload.js) via PUT /user/profile-picture, which also saves the

  // URL on the user. Local state, the shared auth user (drawer, headers,

  // Profile ...) and the success message are only updated AFTER that call

  // has succeeded.

  const pickProfilePicture = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== "granted") {
      return alert(t("permissionNeededTitle"), t("locationAccessDistanceDesc"));
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,

      quality: 0.5,

      base64: true,

      aspect: [1, 1],

      allowsEditing: true,
    });

    if (result.canceled || !result.assets?.[0]?.base64) return;

    const mime = result.assets[0].mimeType || "image/jpeg";

    const dataUri = `data:${mime};base64,${result.assets[0].base64}`;

    setUploadingPicture(true);

    try {
      const res = await userApi.updateProfilePicture(dataUri);

      const url = res.data.user.profilePicture;

      setProfilePicture(url);

      await updateUser({ profilePicture: url });

      alert(t("savedTitle"), t("profileUpdatedBody"));
    } catch (err: any) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setUploadingPicture(false);
    }
  };

  const saveInfo = async () => {
    if (!name.trim()) return alert(t("missingNameTitle"), t("fillFullName"));

    setSavingInfo(true);

    try {
      // Name only: the mobile number is changed exclusively through the

      // verified SMS flow below, never through this save.

      const res = await userApi.updateProfile({
        fullName: name.trim(),
      });

      await updateUser({ name: res.data.user.fullName });

      alert(t("savedTitle"), t("profileUpdatedBody"));
    } catch (err: any) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSavingInfo(false);
    }
  };

  const startPhoneEdit = () => {
    setPhoneEditing(true);

    setPhoneOtpRequested(false);

    setPhoneOtp("");

    setNewPhone("+92");
  };

  // Backing out at any point leaves the current number untouched: nothing is

  // stored server-side until the code is verified.

  const cancelPhoneEdit = () => {
    setPhoneEditing(false);

    setPhoneOtpRequested(false);

    setPhoneOtp("");

    setNewPhone("+92");
  };

  const normalizedNewPhone = newPhone.replace(/[\s-]/g, "");

  const newPhoneValid = /^\+?[1-9]\d{7,14}$/.test(normalizedNewPhone);

  const requestPhoneOtp = async (isResend = false) => {
    if (!newPhoneValid) return alert(t("errorTitle"), t("missingMobileBody"));

    setRequestingPhoneOtp(true);

    try {
      await userApi.requestPhoneChange(normalizedNewPhone);

      setPhoneOtpRequested(true);

      if (isResend) setPhoneOtp("");

      alert(
        t("mobileCodeSentTitle"),

        t("mobileCodeSentBody").replace("{n}", normalizedNewPhone),
      );
    } catch (err: any) {
      alert(t("couldntSendSmsCode"), apiError(err).message);
    } finally {
      setRequestingPhoneOtp(false);
    }
  };

  const verifyPhoneOtp = async () => {
    if (!phoneOtp.trim()) return alert(t("errorTitle"), t("enterFullCode"));

    setVerifyingPhoneOtp(true);

    try {
      const res = await userApi.verifyPhoneChange(
        normalizedNewPhone,

        phoneOtp.trim(),
      );

      setPhone(res.data.phone);

      cancelPhoneEdit();

      alert(t("mobileUpdatedTitle"), t("mobileUpdatedBody"));
    } catch (err: any) {
      // Expired / wrong / too-many-attempts: the old number stays active and

      // the code field stays open so the user can retry or resend.

      alert(t("couldntVerifyMobile"), apiError(err).message);
    } finally {
      setVerifyingPhoneOtp(false);
    }
  };

  const requestEmailOtp = async () => {
    if (!newEmail.trim()) return alert(t("errorTitle"), t("missingEmailBody"));

    setRequestingOtp(true);

    try {
      await userApi.requestEmailChange(newEmail.trim());

      setOtpRequested(true);

      alert(t("emailChangeRequestedTitle"), t("newCodeSentToEmail"));
    } catch (err: any) {
      alert(t("couldntRequestEmailChange"), apiError(err).message);
    } finally {
      setRequestingOtp(false);
    }
  };

  const resendEmailOtp = async () => {
    setResendingOtp(true);

    try {
      await userApi.resendEmailChangeOtp();

      setEmailOtp("");

      alert(t("codeResentTitle"), t("newCodeSentToEmail"));
    } catch (err: any) {
      alert(t("couldntResendEmailChangeCode"), apiError(err).message);
    } finally {
      setResendingOtp(false);
    }
  };

  // Lets the user back out of the OTP step if they mistyped the new address.

  const changeEmailAddress = () => {
    setOtpRequested(false);

    setEmailOtp("");
  };

  const cancelAddEmail = () => {
    setAddingEmail(false);

    setOtpRequested(false);

    setNewEmail("");

    setEmailOtp("");
  };

  const verifyEmailOtp = async () => {
    if (!emailOtp.trim()) return alert(t("errorTitle"), t("enterFullCode"));

    setVerifyingOtp(true);

    try {
      const res = await userApi.verifyEmailChange(emailOtp.trim());

      setEmail(res.data.newEmail);

      setNewEmail("");

      setEmailOtp("");

      setOtpRequested(false);

      setAddingEmail(false);

      await updateUser({ email: res.data.newEmail });

      alert(t("emailUpdatedTitle"), t("emailUpdatedBody"));
    } catch (err: any) {
      alert(t("couldntVerifyEmailChange"), apiError(err).message);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const changePassword = async () => {
    if (!currentPassword || !newPassword)
      return alert(t("errorTitle"), t("missingPasswordFieldsBody"));

    if (newPassword !== confirmPassword)
      return alert(t("errorTitle"), t("passwordsDontMatch"));

    setChangingPassword(true);

    try {
      await userApi.changePassword(currentPassword, newPassword);

      setCurrentPassword("");

      setNewPassword("");

      setConfirmPassword("");

      alert(t("passwordChangedTitle"), t("passwordChangedBody"));
    } catch (err: any) {
      alert(t("couldntChangePassword"), apiError(err).message);
    } finally {
      setChangingPassword(false);
    }
  };

  const confirmDeleteAccount = async () => {
    setDeleting(true);

    try {
      await donorApi.deleteAccount();

      setDeleteModalVisible(false);

      await signOut();

      router.replace("/guest-home");
    } catch (err: any) {
      setDeleteModalVisible(false);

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

  const header = (
    <AuthHeader
      title={t("accountSettingsTitle")}
      onBack={() => router.back()}
    />
  );

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        {header}
        <ScreenLoader />
      </View>
    );
  }

  const gap = { height: 14 } as const;
  const hasEmail = !!email;
  const showEmailForm = hasEmail || addingEmail;

  const sectionTitleStyle = {
    ...textStyle("label", "semibold"),
    color: d.ink,
    textAlign: align as "left" | "right",
  } as const;

  const helperStyle = {
    ...textStyle("bodySmall"),
    color: d.text2,
    textAlign: align as "left" | "right",
    lineHeight: 19,
  } as const;

  const cardStyle = {
    marginTop: 10,
    padding: 17,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: d.borderSoft,
  } as const;

  const sectionHeading = (title: string, subtitle: string) => (
    <View
      style={{
        marginTop: 23,
        marginBottom: 2,
        alignItems: isRTL ? "flex-end" : "flex-start",
      }}
    >
      <SectionLabel>{title}</SectionLabel>
      <Text style={[helperStyle, { marginTop: 4 }]}>{subtitle}</Text>
    </View>
  );

  const divider = (
    <View
      style={{
        height: 1,
        backgroundColor: d.borderSoft,
        marginVertical: 18,
      }}
    />
  );

  const statusPill = (label: string) => (
    <View
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 30,
        backgroundColor: d.canvasAlt,
        borderWidth: 1,
        borderColor: d.borderSoft,
      }}
    >
      <Icon symbol="verified" size="small" color={d.okIcon} />
      <Text
        style={{
          ...textStyle("bodySmall", "semibold"),
          color: d.okText,
          marginHorizontal: 5,
        }}
      >
        {label}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {header}

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 17,
          paddingTop: 13,
          paddingBottom: 110,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Intro */}
        <View
          style={{
            borderRadius: 24,
            padding: 18,
            backgroundColor: d.teal,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: d.borderSoft,
          }}
        >
          <View
            style={{
              position: "absolute",
              width: 116,
              height: 116,
              borderRadius: 58,
              borderWidth: 18,
              borderColor: "rgba(255,255,255,0.08)",
              right: isRTL ? undefined : -30,
              left: isRTL ? -30 : undefined,
              top: -38,
            }}
          />
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 13,
                backgroundColor: "rgba(255,255,255,0.16)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.22)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon symbol="verified" size="small" color="#FFFFFF" />
            </View>
            <Text
              style={{
                ...textStyle("label", "semibold"),
                color: "#FFFFFF",
                marginHorizontal: 11,
              }}
            >
              {t("accountSettingsTitle")}
            </Text>
          </View>
          <Text
            style={{
              ...textStyle("bodySmall"),
              color: "rgba(255,255,255,0.88)",
              textAlign: align,
              lineHeight: 20,
            }}
          >
            {t("setIdentity")}
          </Text>
        </View>

        {/* Identity */}
        {sectionHeading(t("setIdentity"), t("fullNameLabel"))}
        <Card style={cardStyle}>
          <Pressable
            onPress={pickProfilePicture}
            disabled={uploadingPicture}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              padding: 12,
              borderRadius: 18,
              backgroundColor: d.canvasAlt,
              borderWidth: 1,
              borderColor: d.borderSoft,
              opacity: uploadingPicture ? 0.55 : pressed ? 0.78 : 1,
            })}
          >
            <View
              style={{
                padding: 3,
                borderRadius: 50,
                borderWidth: 2,
                borderColor: d.teal,
              }}
            >
              <UserAvatar
                uri={profilePicture}
                name={name || authUser?.name}
                size={58}
              />
            </View>
            <View
              style={{
                flex: 1,
                marginHorizontal: 12,
                alignItems: isRTL ? "flex-end" : "flex-start",
              }}
            >
              <Text style={sectionTitleStyle}>{t("changePhotoLabel")}</Text>
              <Text style={[helperStyle, { marginTop: 4 }]}>
                {name || authUser?.name || t("changePhotoLabel")}
              </Text>
            </View>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                backgroundColor: d.canvasAlt,
                borderWidth: 1,
                borderColor: d.borderSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon symbol="verified" size="small" color={d.teal} />
            </View>
          </Pressable>

          <View style={{ height: 18 }} />
          <FormField
            label={t("fullNameLabel")}
            value={name}
            onChangeText={setName}
          />
          <View
            style={{
              marginTop: 15,
              alignItems: isRTL ? "stretch" : "flex-end",
            }}
          >
            <SmallButton
              label={t("saveChanges")}
              variant="primary"
              height={47}
              onPress={saveInfo}
              disabled={savingInfo}
              style={{ borderRadius: 15, minWidth: 145 }}
            />
          </View>

          {divider}

          {/* Mobile number */}
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <Text style={sectionTitleStyle}>{t("mobileNumberLabel")}</Text>
            {!!phone && statusPill(t("verifiedWord"))}
          </View>

          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              padding: 13,
              borderRadius: 15,
              backgroundColor: d.canvasAlt,
              borderWidth: 1,
              borderColor: d.borderSoft,
            }}
          >
            {!!phone && (
              <Icon symbol="verified" size="small" color={d.okIcon} />
            )}
            <Text
              style={{
                flex: 1,
                ...textStyle("label", "semibold"),
                color: phone ? d.ink : d.text2,
                marginHorizontal: 8,
                textAlign: align,
              }}
              numberOfLines={1}
            >
              {phone || t("noMobileAdded")}
            </Text>
          </View>

          {!phoneEditing ? (
            <View
              style={{
                marginTop: 14,
                alignItems: isRTL ? "stretch" : "flex-end",
              }}
            >
              <SmallButton
                label={phone ? t("changeMobileAction") : t("addMobileAction")}
                variant="outline"
                ink
                height={44}
                style={{ borderRadius: 14, minWidth: 145 }}
                onPress={startPhoneEdit}
              />
            </View>
          ) : (
            <View
              style={{
                marginTop: 15,
                padding: 14,
                borderRadius: 17,
                backgroundColor: d.canvasAlt,
                borderWidth: 1,
                borderColor: d.borderSoft,
              }}
            >
              <FormField
                label={t("newMobileLabel")}
                value={newPhone}
                onChangeText={(v) => {
                  setNewPhone(v);
                  if (phoneOtpRequested) {
                    setPhoneOtpRequested(false);
                    setPhoneOtp("");
                  }
                }}
                keyboardType="phone-pad"
                autoCapitalize="none"
                placeholder="+92 300 1234567"
              />
              <Text style={[helperStyle, { marginTop: 7 }]}>
                {t("mobileChangeNote")}
              </Text>

              {!phoneOtpRequested ? (
                <View
                  style={{
                    marginTop: 14,
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <SmallButton
                    label={t("sendSmsCode")}
                    variant="primary"
                    height={45}
                    style={{ borderRadius: 14 }}
                    onPress={() => requestPhoneOtp(false)}
                    disabled={requestingPhoneOtp || !newPhoneValid}
                  />
                  <Pressable
                    onPress={cancelPhoneEdit}
                    accessibilityRole="button"
                    style={{ marginHorizontal: 15, paddingVertical: 11 }}
                  >
                    <Text
                      style={{
                        ...textStyle("label", "semibold"),
                        color: d.teal,
                      }}
                    >
                      {t("cancelLabel")}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={{ marginTop: 14 }}>
                    <FormField
                      label={t("verificationCodeLabel")}
                      value={phoneOtp}
                      onChangeText={setPhoneOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                  <View
                    style={{
                      marginTop: 14,
                      alignItems: isRTL ? "stretch" : "flex-end",
                    }}
                  >
                    <SmallButton
                      label={t("verifyAndUpdateMobile")}
                      variant="primary"
                      height={46}
                      style={{ borderRadius: 14, minWidth: 180 }}
                      onPress={verifyPhoneOtp}
                      disabled={verifyingPhoneOtp}
                    />
                  </View>
                  <View
                    style={{
                      flexDirection: isRTL ? "row-reverse" : "row",
                      justifyContent: "space-between",
                      marginTop: 14,
                    }}
                  >
                    <Pressable
                      onPress={() => requestPhoneOtp(true)}
                      disabled={requestingPhoneOtp}
                      accessibilityRole="button"
                    >
                      <Text
                        style={{
                          ...textStyle("label", "semibold"),
                          color: d.teal,
                          opacity: requestingPhoneOtp ? 0.5 : 1,
                        }}
                      >
                        {t("resendVerificationCode")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={cancelPhoneEdit}
                      accessibilityRole="button"
                    >
                      <Text
                        style={{
                          ...textStyle("label", "semibold"),
                          color: d.teal,
                        }}
                      >
                        {t("cancelLabel")}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          )}
        </Card>

        {/* Email */}
        {sectionHeading(t("emailSection"), t("emailChangeNote"))}
        <Card style={cardStyle}>
          {hasEmail ? (
            <View
              style={{
                flexDirection: isRTL ? "row-reverse" : "row",
                alignItems: "center",
                padding: 13,
                borderRadius: 15,
                backgroundColor: d.canvasAlt,
                borderWidth: 1,
                borderColor: d.borderSoft,
              }}
            >
              <Icon symbol="verified" size="small" color={d.okIcon} />
              <Text
                style={{
                  flex: 1,
                  ...textStyle("label", "semibold"),
                  color: d.ink,
                  marginHorizontal: 8,
                  textAlign: align,
                }}
                numberOfLines={1}
              >
                {email}
              </Text>
              {statusPill(t("verifiedWord"))}
            </View>
          ) : (
            <View
              style={{
                padding: 14,
                borderRadius: 15,
                backgroundColor: d.canvasAlt,
                borderWidth: 1,
                borderColor: d.borderSoft,
              }}
            >
              <Text style={[sectionTitleStyle, { color: d.text2 }]}>
                {t("noEmailAdded")}
              </Text>
            </View>
          )}

          {!showEmailForm && (
            <View
              style={{
                marginTop: 14,
                alignItems: isRTL ? "stretch" : "flex-end",
              }}
            >
              <SmallButton
                label={t("addEmailAction")}
                variant="primary"
                height={45}
                style={{ borderRadius: 14, minWidth: 145 }}
                onPress={() => setAddingEmail(true)}
              />
            </View>
          )}

          {showEmailForm && (
            <>
              <View style={{ marginTop: hasEmail ? 17 : 0 }}>
                <FormField
                  label={t("newEmailShort")}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="new@email.com"
                />
              </View>
              {!otpRequested ? (
                <View
                  style={{
                    marginTop: 14,
                    alignItems: isRTL ? "stretch" : "flex-end",
                  }}
                >
                  <SmallButton
                    label={t("sendVerificationCode")}
                    variant="outline"
                    ink
                    height={46}
                    style={{ borderRadius: 14, minWidth: 185 }}
                    onPress={requestEmailOtp}
                    disabled={requestingOtp || !newEmail.trim()}
                  />
                </View>
              ) : (
                <>
                  <View style={{ marginTop: 14 }}>
                    <FormField
                      label={t("verificationCodeLabel")}
                      value={emailOtp}
                      onChangeText={setEmailOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                  <View
                    style={{
                      marginTop: 14,
                      alignItems: isRTL ? "stretch" : "flex-end",
                    }}
                  >
                    <SmallButton
                      label={t("verifyAndUpdateEmail")}
                      variant="primary"
                      height={46}
                      style={{ borderRadius: 14, minWidth: 185 }}
                      onPress={verifyEmailOtp}
                      disabled={verifyingOtp}
                    />
                  </View>
                  <View
                    style={{
                      flexDirection: isRTL ? "row-reverse" : "row",
                      justifyContent: "space-between",
                      marginTop: 14,
                    }}
                  >
                    <Pressable
                      onPress={resendEmailOtp}
                      disabled={resendingOtp}
                      accessibilityRole="button"
                    >
                      <Text
                        style={{
                          ...textStyle("label", "semibold"),
                          color: d.teal,
                          opacity: resendingOtp ? 0.5 : 1,
                        }}
                      >
                        {t("resendVerificationCode")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={changeEmailAddress}
                      accessibilityRole="button"
                    >
                      <Text
                        style={{
                          ...textStyle("label", "semibold"),
                          color: d.teal,
                        }}
                      >
                        {t("changeEmailAction")}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
              <Text style={[helperStyle, { marginTop: 12 }]}>
                {t("emailChangeNote")}
              </Text>
              {!hasEmail && (
                <Pressable
                  onPress={cancelAddEmail}
                  accessibilityRole="button"
                  style={{
                    marginTop: 9,
                    paddingVertical: 8,
                    alignSelf: isRTL ? "flex-end" : "flex-start",
                  }}
                >
                  <Text
                    style={{ ...textStyle("label", "semibold"), color: d.teal }}
                  >
                    {t("cancelLabel")}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </Card>

        {/* Password */}
        {canChangePassword && (
          <>
            {sectionHeading(t("passwordSection"), t("changePasswordButton"))}
            <Card style={cardStyle}>
              <FormField
                label={t("currentPasswordLabel")}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                autoCapitalize="none"
              />
              <View style={gap} />
              <FormField
                label={t("newPasswordLabel")}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoCapitalize="none"
              />
              <View style={gap} />
              <FormField
                label={t("confirmNewPasswordLabel")}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                autoCapitalize="none"
              />
              <View
                style={{
                  marginTop: 16,
                  alignItems: isRTL ? "stretch" : "flex-end",
                }}
              >
                <SmallButton
                  label={t("changePasswordButton")}
                  variant="primary"
                  height={47}
                  style={{ borderRadius: 15, minWidth: 175 }}
                  onPress={changePassword}
                  disabled={changingPassword}
                />
              </View>
            </Card>
          </>
        )}

        {/* Destructive action */}
        <View
          style={{
            marginTop: 28,
            padding: 17,
            borderRadius: 22,
            backgroundColor: d.canvasAlt,
            borderWidth: 1,
            borderColor: d.borderSoft,
          }}
        >
          <View
            style={{
              flexDirection: isRTL ? "row-reverse" : "row",
              alignItems: "center",
              marginBottom: 9,
            }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 13,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "rgba(220, 38, 38, 0.09)",
                borderWidth: 1,
                borderColor: "rgba(220, 38, 38, 0.18)",
              }}
            >
              <Text
                style={{ color: "#DC2626", ...textStyle("label", "semibold") }}
              >
                !
              </Text>
            </View>
            <Text
              style={{
                ...textStyle("body", "semibold"),
                color: d.ink,
                marginHorizontal: 11,
              }}
            >
              {t("deleteAccountHeading")}
            </Text>
          </View>
          <Text style={helperStyle}>{t("deleteAccountShortBody")}</Text>
          <View
            style={{
              marginTop: 16,
              alignItems: isRTL ? "stretch" : "flex-end",
            }}
          >
            <SmallButton
              label={t("deleteMyAccount")}
              variant="dangerOutline"
              height={44}
              style={{ borderRadius: 14, minWidth: 155 }}
              onPress={() => setDeleteModalVisible(true)}
              disabled={deleting}
            />
          </View>
        </View>

        <DeleteAccountModal
          visible={deleteModalVisible}
          loading={deleting}
          onCancel={() => setDeleteModalVisible(false)}
          onConfirm={confirmDeleteAccount}
        />
      </ScrollView>
    </View>
  );
}
