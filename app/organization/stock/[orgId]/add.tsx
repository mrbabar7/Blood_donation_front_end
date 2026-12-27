import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import Skeleton from "../../../../src/components/Skeleton";
import { useAlert } from "../../../../src/context/AlertContext";
import { bloodStockApi, type StockOverview } from "../../../../src/api/bloodStock";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../../../src/organizations/wizard";
import { pktToday } from "../../../../src/organizations/workspace";
import { SOURCE_KEY, actionKeys, emptyStockForm, splitBagNumbers, stockPayload, type StockForm } from "../../../../src/organizations/bloodStock";
import { BankDateField, LoadFailed } from "../../../../src/organizations/BankFormParts";
import { BankButton, BankCard, BankHeader, BankText, useBankLook } from "../../../../src/organizations/BankKit";
import { BankChoice, BankError, BankField, BankFooter, BankNote, FieldName, GroupGrid } from "../../../../src/organizations/BankParts";
import { useStockText } from "../../../../src/organizations/BloodStockParts";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";

// Adds a batch: bags of one blood group and component that expire together. They start in
// testing and can't be given until the bank clears them.
function AddBatchScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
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
  const err = (k: string) => (errors[k] === "invalidDate" ? t("chooseDate") : errors[k] ? (errors[k].includes(" ") ? errors[k] : t(errors[k], { n: data?.maxUnits ?? 200 })) : undefined);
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

  const numbers = splitBagNumbers(form.bagNumbers).length;
  const optional = (key: string) => `${t(key)} (${t("optional")})`;
  const shelfLife = data?.usualShelfLifeDays[form.component];

  if (failed) return <LoadFailed title={t("addBatch")} text={t("couldntLoadStock")} onBack={goBack} onRetry={load} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("addBatch")} subtitle={branches.length === 1 ? branch?.name : undefined} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!data ? (
            <BankCard>
              <Skeleton width="60%" height={18} />
              <Skeleton width="100%" height={54} />
            </BankCard>
          ) : !branches.length ? (
            <BankNote icon="shield" text={t("stockReadOnly")} />
          ) : (
            <>
              <BankText>{t("addBatchIntro")}</BankText>
              {branches.length > 1 && (
                <BankChoice label={t("branchLabel")} options={branches.map((b) => ({ id: b.id, label: b.name }))} value={branch?.id ?? ""} onSelect={(id) => { setBranchId(id); setErrors(({ branchId: _, ...rest }) => rest); }} error={errors.branchId} />
              )}
              <View style={{ gap: 6 }}>
                <FieldName text={t("bloodGroupLabel")} />
                <GroupGrid value={form.bloodGroup} onChange={(g) => set("bloodGroup", g)} />
                <BankError text={errors.bloodGroup} />
              </View>
              <BankChoice label={t("componentLabel")} options={data.components.map((x) => ({ id: x, label: names.component(x) }))} value={form.component} onSelect={(x) => set("component", x)} error={errors.component} />
              <BankField label={t("numberOfUnits")} value={form.units} onChangeText={(x) => set("units", x.replace(/[^0-9]/g, ""))} keyboardType="number-pad" maxLength={3} error={err("units")} />
              <View style={{ flexDirection: row, gap: 12 }}>
                <View style={{ flex: 1 }}><BankDateField past span={3} label={t("collectedOnLabel")} value={form.collectedOn} onChange={(x) => set("collectedOn", x)} error={err("collectedOn")} /></View>
                <View style={{ flex: 1 }}><BankDateField today span={3} label={t("expiresOnShort")} value={form.expiresOn} onChange={(x) => set("expiresOn", x)} error={err("expiresOn")} /></View>
              </View>
              {!!shelfLife && <BankText size="small">{t("usualShelfLife", { component: names.component(form.component), n: shelfLife })}</BankText>}
              <BankField label={optional("expiryTimeLabel")} hint={t("expiryTimeHint")} placeholder="23:59" value={form.expiresTime} onChangeText={(x) => set("expiresTime", x)} keyboardType="numbers-and-punctuation" maxLength={5} error={err("expiresTime")} />
              <BankField label={optional("batchReference")} hint={t("batchReferenceHint")} value={form.reference} onChangeText={(x) => set("reference", x)} autoCapitalize="characters" autoCorrect={false} maxLength={60} error={err("reference")} />

              <BankText size="section" style={{ marginTop: 8 }}>{t("moreDetails")}</BankText>
              <BankChoice label={t("sourceLabel")} options={data.sources.map((s) => ({ id: s, label: t(SOURCE_KEY[s] ?? "sourceOther") }))} value={form.source} onSelect={(s) => set("source", s)} error={errors.source} />
              {form.source !== "donation" && <BankField label={optional("sourceNameLabel")} value={form.sourceName} onChangeText={(x) => set("sourceName", x)} maxLength={120} />}
              <BankField label={optional("unitNumbersLabel")} hint={numbers ? t("unitNumbersEntered", { n: numbers }) : t("unitNumbersHint")} value={form.bagNumbers} onChangeText={(x) => set("bagNumbers", x)} multiline autoCapitalize="characters" autoCorrect={false} error={err("bagNumbers")} />
              <BankField label={optional("noteLabel")} value={form.note} onChangeText={(x) => set("note", x)} maxLength={300} />
            </>
          )}
        </ScrollView>
        {!!data && branches.length > 0 && (
          <BankFooter>
            <View style={{ gap: 8 }}>
              {Object.keys(errors).length > 0 && <BankError text="checkMarkedFields" />}
              <BankButton kind="primary" label={t("addToStock")} loading={busy} onPress={() => save()} />
            </View>
          </BankFooter>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

export default function AddBatchRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <AddBatchScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 } });
