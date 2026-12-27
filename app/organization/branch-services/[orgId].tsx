import React, { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { useAlert } from "../../../src/context/AlertContext";
import { workspaceApi, type BloodBankOptions, type BloodProfile } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { servicesFormFrom, servicesPayload, type BloodServicesForm } from "../../../src/organizations/registration";
import { BloodServicesFields, useOptionNames } from "../../../src/organizations/BloodBankFields";
import { BankButton, BankCard, BankHeader, BankText, useBankLook } from "../../../src/organizations/BankKit";
import { BankError, BankFooter, BankNote } from "../../../src/organizations/BankParts";
import { useStockText } from "../../../src/organizations/BloodStockParts";
import { Fact, LoadCard } from "../../../src/organizations/BloodRequestParts";

// What one branch of a blood bank offers and how to reach it. The licence kind and the
// doctor are only shown: they were reviewed and change with a licence renewal.
function BranchServicesScreen() {
  const { c } = useBankLook();
  const { t } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; branchId: string; name?: string }>();
  const orgId = String(params.orgId);
  const branchId = String(params.branchId);
  const [profile, setProfile] = useState<BloodProfile | null>(null);
  const [options, setOptions] = useState<BloodBankOptions | null>(null);
  const [form, setForm] = useState<BloodServicesForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [saving, setSaving] = useState(false);
  const typed = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await workspaceApi.bloodProfile(orgId, branchId);
      // Coming back to the page never replaces what is being typed.
      if (typed.current) return;
      setProfile(r.profile);
      setOptions(r.options);
      setForm(servicesFormFrom(r.profile));
    } catch (e) {
      setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, branchId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/branches/[orgId]", params: { orgId } }));

  const save = async () => {
    if (!form || !profile || saving) return;
    setSaving(true);
    setErrors({});
    try {
      await workspaceApi.updateBloodProfile(orgId, branchId, { ...servicesPayload(form), ...(profile.updatedAt ? { updatedAt: profile.updatedAt } : {}) });
      typed.current = false;
      goBack();
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (errorCode(e) === "STALE") {
        alert(t("couldntSave"), t("branchChanged"));
        typed.current = false;
        load();
      } else if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("branchServices")} subtitle={params.name ? String(params.name) : undefined} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!profile || !form ? (
            <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadBranchServices")} onRetry={() => { setState("loading"); load(); }} />
          ) : (
            <>
              {profile.canEdit ? <BankText>{t("branchServicesIntro")}</BankText> : <BankNote icon="shield" text={t("branchServicesView")} />}
              <BloodServicesFields
                value={form}
                options={options}
                errors={errors}
                locked={() => !profile.canEdit || saving}
                onChange={(key, value) => {
                  typed.current = true;
                  setForm((f) => (f ? { ...f, [key]: value } : f));
                }}
              />
              <BankText size="section" style={{ marginTop: 8 }}>{t("stepLicenceDoctor")}</BankText>
              <BankCard>
                <Fact label={t("licenceKind")} value={profile.licenceKind ? names.licenceKind(profile.licenceKind, options) : t("notProvided")} />
                <Fact label={t("doctorSection")} value={profile.doctor.fullName || t("notProvided")} />
                <Fact label={t("pmdcNumber")} value={profile.doctor.pmdcNumber} />
                <BankText size="small">{t("licenceAndDoctorNote")}</BankText>
              </BankCard>
            </>
          )}
        </ScrollView>
        {profile?.canEdit && (
          <BankFooter>
            <View style={{ gap: 8 }}>
              {Object.keys(errors).length > 0 && <BankError text="checkMarkedFields" />}
              <BankButton kind="primary" label={t("save")} onPress={save} loading={saving} />
            </View>
          </BankFooter>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

export default function BranchServicesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <BranchServicesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 } });
