import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton } from "../../../../src/components/DesignKit";
import Skeleton from "../../../../src/components/Skeleton";
import { useDesign } from "../../../../src/theme/redesign";
import { textStyle } from "../../../../src/theme/typography";
import { useAlert } from "../../../../src/context/AlertContext";
import { bloodStockApi, type StockOverview } from "../../../../src/api/bloodStock";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../../../src/organizations/wizard";
import { pktToday } from "../../../../src/organizations/workspace";
import { BLOOD_GROUPS, SOURCE_KEY, actionKeys, emptyStockForm, splitBagNumbers, stockPayload, type StockForm } from "../../../../src/organizations/bloodStock";
import { Chips, LinesField, useStockText } from "../../../../src/organizations/BloodStockParts";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";

// Adds a batch: bags of one blood group and component that expire together. They start in
// testing and can't be given until the bank clears them.
function AddBagsScreen() {
  const d = useDesign();
  const { t, align, start } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string; bloodGroup?: string; component?: string }>();
  const orgId = String(params.orgId);
  const [data, setData] = useState<StockOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [branchId, setBranchId] = useState(params.branchId ? String(params.branchId) : "");
  const [form, setForm] = useState<StockForm>({ ...emptyStockForm(), bloodGroup: String(params.bloodGroup ?? ""), component: String(params.component ?? "") });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const load = () => {
    setFailed(false);
    bloodStockApi.overview(orgId).then(setData).catch(() => setFailed(true));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [orgId]);

  const branches = (data?.branches ?? []).filter((b) => b.canUpdate);
  const branch = branches.find((b) => b.id === branchId) ?? (branches.length === 1 ? branches[0] : null);
  const set = (k: keyof StockForm, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors(({ [k]: _, ...rest }) => rest);
  };
  const err = (k: string) => (errors[k] ? (errors[k].includes(" ") ? errors[k] : t(errors[k], { n: data?.maxUnits ?? 200 })) : undefined);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/stock/[orgId]", params: { orgId } }));

  const save = async (confirmDates = false) => {
    if (busy || !data) return;
    const { payload, errors: local } = stockPayload(form, { today: pktToday(), maxUnits: data.maxUnits });
    const found: Record<string, string> = { ...local, ...(branch ? {} : { branchId: "chooseBranch" }) };
    setErrors(found);
    if (!branch || Object.keys(found).length) return;
    const body = { ...payload, branchId: branch.id, ...(confirmDates ? { confirmDates: true } : {}) };
    setBusy(true);
    try {
      const batch = await bloodStockApi.receive(orgId, body, keys.keyFor(body));
      keys.done();
      router.replace({ pathname: "/organization/stock/[orgId]/[batchId]", params: { orgId, batchId: batch.id, added: "1" } });
    } catch (e) {
      const code = errorCode(e);
      if (code === "CHECK_DATES") {
        alert(t("checkDatesTitle"), errorMessage(e, t("checkDatesBody")), [
          { text: t("cancel"), style: "cancel" },
          { text: t("datesAreRight"), onPress: () => save(true) },
        ]);
      } else {
        const fields = fieldErrors(e);
        setErrors(fields);
        if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
      }
    } finally {
      setBusy(false);
    }
  };

  const typed = splitBagNumbers(form.bagNumbers).length;
  const optional = (key: string) => `${t(key)} (${t("optional")})`;
  const gap = <View style={{ height: 16 }} />;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("addBags")} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {failed ? (
            <Card style={styles.card}>
              <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("couldntLoadStock")}</Text>
              <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
            </Card>
          ) : !data ? (
            <Card style={styles.card}>
              <Skeleton width="60%" height={18} style={{ marginBottom: 12 }} />
              <Skeleton width="100%" height={54} />
            </Card>
          ) : !branches.length ? (
            <Card style={styles.card}>
              <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("stockReadOnly")}</Text>
            </Card>
          ) : (
            <>
              <Text style={[styles.body, { color: d.text2, textAlign: align, marginBottom: 14 }]}>{t("addBagsIntro")}</Text>
              <Card style={styles.card}>
                {branches.length > 1 && (
                  <>
                    <Chips label={t("branchLabel")} options={branches.map((b) => ({ id: b.id, label: b.name }))} value={branch?.id ?? ""} onSelect={(id) => { setBranchId(id); setErrors(({ branchId: _, ...rest }) => rest); }} error={errors.branchId} />
                    {gap}
                  </>
                )}
                <Chips label={t("bloodGroupLabel")} options={BLOOD_GROUPS.map((g) => ({ id: g, label: g }))} value={form.bloodGroup} onSelect={(g) => set("bloodGroup", g)} error={errors.bloodGroup} />
                {gap}
                <Chips label={t("componentLabel")} options={data.components.map((c) => ({ id: c, label: names.component(c) }))} value={form.component} onSelect={(c) => set("component", c)} error={errors.component} />
                {gap}
                <FormField label={t("numberOfBags")} value={form.units} onChangeText={(x) => set("units", x.replace(/[^0-9]/g, ""))} keyboardType="number-pad" maxLength={3} error={err("units")} />
                {gap}
                <FormField label={t("collectedOnLabel")} placeholder="DD/MM/YYYY" value={form.collectedOn} onChangeText={(x) => set("collectedOn", x)} keyboardType="numbers-and-punctuation" maxLength={10} error={err("collectedOn")} />
                {gap}
                <FormField label={t("expiresOnLabel")} placeholder="DD/MM/YYYY" value={form.expiresOn} onChangeText={(x) => set("expiresOn", x)} keyboardType="numbers-and-punctuation" maxLength={10} error={err("expiresOn")} />
                {!!data.usualShelfLifeDays[form.component] && <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("usualShelfLife", { component: names.component(form.component), n: data.usualShelfLifeDays[form.component] })}</Text>}
                {gap}
                <FormField label={optional("expiryTimeLabel")} placeholder="23:59" value={form.expiresTime} onChangeText={(x) => set("expiresTime", x)} keyboardType="numbers-and-punctuation" maxLength={5} error={err("expiresTime")} />
                <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("expiryTimeHint")}</Text>
              </Card>

              <SectionLabel style={styles.section}>{t("moreDetails")}</SectionLabel>
              <Card style={styles.card}>
                <Chips label={t("sourceLabel")} options={data.sources.map((s) => ({ id: s, label: t(SOURCE_KEY[s] ?? "sourceOther") }))} value={form.source} onSelect={(s) => set("source", s)} error={errors.source} />
                {form.source !== "donation" && (
                  <>
                    {gap}
                    <FormField label={optional("sourceNameLabel")} value={form.sourceName} onChangeText={(x) => set("sourceName", x)} maxLength={120} />
                  </>
                )}
                {gap}
                <LinesField label={optional("bagNumbersLabel")} hint={t("bagNumbersHint")} value={form.bagNumbers} onChangeText={(x) => set("bagNumbers", x)} error={err("bagNumbers")} />
                {typed > 0 && <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("bagNumbersEntered", { n: typed })}</Text>}
                {gap}
                <FormField label={optional("batchReference")} value={form.reference} onChangeText={(x) => set("reference", x)} maxLength={60} error={err("reference")} />
                {gap}
                <FormField label={optional("noteLabel")} value={form.note} onChangeText={(x) => set("note", x)} maxLength={300} />
              </Card>
              {Object.keys(errors).length > 0 && <Text style={[styles.hint, { color: d.red, textAlign: align, marginBottom: 10 }]}>{t("checkMarkedFields")}</Text>}
              <LargeButton label={t("addToStock")} loading={busy} onPress={() => save()} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default function AddBagsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <AddBagsScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 8 },
  card: { marginBottom: 12, padding: 18 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  hint: { ...textStyle("bodySmall"), marginTop: 6 },
});
