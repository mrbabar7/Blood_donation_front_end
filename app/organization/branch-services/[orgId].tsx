import React, { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, LargeButton, SectionLabel } from "../../../src/components/DesignKit";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { workspaceApi, type BloodBankOptions, type BloodProfile } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { servicesFormFrom, servicesPayload, type BloodServicesForm } from "../../../src/organizations/registration";
import { BloodServicesFields, useOptionNames } from "../../../src/organizations/BloodBankFields";
import { ErrorText, useStockText } from "../../../src/organizations/BloodStockParts";
import { Fact, LoadCard } from "../../../src/organizations/BloodRequestParts";

// What one branch of a blood bank offers and how to reach it. The licence kind and the
// doctor are only shown: they were reviewed and change with a licence renewal.
function BranchServicesScreen() {
  const d = useDesign();
  const { t, align } = useStockText();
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
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("branchServices")} subtitle={params.name ? String(params.name) : undefined} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!profile || !form ? (
            <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadBranchServices")} onRetry={() => { setState("loading"); load(); }} />
          ) : (
            <>
              <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(profile.canEdit ? "branchServicesIntro" : "branchServicesView")}</Text>
              <Card style={styles.card}>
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
              </Card>
              <SectionLabel style={styles.section}>{t("stepLicenceDoctor")}</SectionLabel>
              <Card style={styles.card}>
                <Fact label={t("licenceKind")} value={profile.licenceKind ? names.licenceKind(profile.licenceKind, options) : t("notProvided")} />
                <Fact label={t("doctorSection")} value={profile.doctor.fullName || t("notProvided")} />
                <Fact label={t("pmdcNumber")} value={profile.doctor.pmdcNumber} />
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("licenceAndDoctorNote")}</Text>
              </Card>
              {profile.canEdit && (
                <>
                  {Object.keys(errors).length > 0 && <ErrorText text="checkMarkedFields" />}
                  <LargeButton label={t("save")} onPress={save} loading={saving} style={{ marginTop: 10 }} />
                </>
              )}
            </>
          )}
        </ScrollView>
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

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  section: { marginTop: 8, marginBottom: 10 },
  body: { ...textStyle("body"), marginBottom: 14 },
  meta: { ...textStyle("bodySmall"), marginTop: 8 },
});
