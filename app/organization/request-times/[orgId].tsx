import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { useAlert } from "../../../src/context/AlertContext";
import { workspaceApi, type RequestTime, type RequestTimes } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { REQUEST_TIME_KEY, timeErrors, timeSteps } from "../../../src/organizations/workspace";
import { spanView } from "../../../src/organizations/bloodRequests";
import { BankButton, BankCard, BankHeader, BankPill, BankText, useBankLook, PAGE_END } from "../../../src/organizations/BankKit";
import { BankChoice, BankError, BankFooter, BankNote, UnitStepper } from "../../../src/organizations/BankParts";
import { useStockText } from "../../../src/organizations/BloodStockParts";
import { LoadCard } from "../../../src/organizations/BloodRequestParts";

// How long requests wait and blood is held: for the whole blood bank, or for one branch.
function RequestTimesScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [branchId, setBranchId] = useState(params.branchId ? String(params.branchId) : "");
  const [data, setData] = useState<RequestTimes | null>(null);
  // Changes not saved yet; null goes back to the usual time.
  const [changes, setChanges] = useState<Record<string, number | null>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [saving, setSaving] = useState(false);
  const shown = useRef(branchId);

  const load = useCallback(async () => {
    try {
      const next = await workspaceApi.requestTimes(orgId, branchId);
      if (shown.current === branchId) setData(next);
    } catch (e) {
      if (shown.current === branchId) setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, branchId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    workspaceApi.branches(orgId).then((r) => setBranches(r.branches.filter((b) => b.status === "active").map((b) => ({ id: b.id, name: b.name })))).catch(() => {});
  }, [orgId]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const pick = (id: string) => {
    if (id === branchId) return;
    shown.current = id;
    setData(null);
    setState("loading");
    setChanges({});
    setErrors({});
    setBranchId(id);
  };
  const change = (key: string, value: number | null) => {
    setErrors({});
    setChanges((c) => ({ ...c, [key]: value }));
  };

  const save = async () => {
    if (!data || saving) return;
    // The usual time behind a time that is reset isn't known here, so only the server checks it.
    const reset = Object.values(changes).includes(null);
    const local = reset ? {} : timeErrors(Object.fromEntries(data.settings.map((s) => [s.key, changes[s.key] ?? s.value])));
    setErrors(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      setData(await workspaceApi.updateRequestTimes(orgId, changes, branchId));
      setChanges({});
      alert(t("saved"), t("timesSaved"));
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
    } finally {
      setSaving(false);
    }
  };

  const span = (minutes: number) => {
    const s = spanView(minutes);
    return t(s.key, { n: s.n });
  };
  const setting = (s: RequestTime) => {
    const text = REQUEST_TIME_KEY[s.key];
    const label = text ? t(text.label) : s.label;
    const resets = changes[s.key] === null;
    const value = changes[s.key] ?? s.value;
    const steps = timeSteps({ ...s, value });
    const own = !resets && (changes[s.key] != null || s.own !== null);
    return (
      <BankCard key={s.key}>
        <View style={{ gap: 2 }}>
          <BankText size="strong">{label}</BankText>
          {!!text && <BankText>{t(text.hint)}</BankText>}
        </View>
        {data?.canEdit ? (
          <UnitStepper id={`time-${s.key}`} value={steps.indexOf(value)} min={0} max={steps.length - 1} text={resets ? t("timeUsual") : span(value)} less={`${t("timeShorter")}, ${label}`} more={`${t("timeLonger")}, ${label}`} onChange={(i) => change(s.key, steps[i])} />
        ) : (
          <BankText size="card">{span(value)}</BankText>
        )}
        <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 30 }}>
          <BankPill tone={own ? "maroon" : "plain"} label={t(resets ? "timeWillReset" : own ? "timeOwn" : "timeUsual")} />
          {data?.canEdit && own && (
            <Pressable onPress={() => (s.own === null ? setChanges(({ [s.key]: _, ...rest }) => rest) : change(s.key, null))} accessibilityRole="button" accessibilityLabel={`${t("timeUseUsual")}, ${label}`} hitSlop={12} style={({ pressed }) => ({ flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
              <BankText size="link" color={c.maroonInk}>{t("timeUseUsual")}</BankText>
            </Pressable>
          )}
        </View>
        <BankError text={errors[s.key]} />
      </BankCard>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("requestTimes")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <BankText>{t("requestTimesIntro")}</BankText>
        {(branches.length > 1 || !!branchId) && (
          <View style={{ gap: 8 }}>
            <BankChoice options={[{ id: "", label: t("wholeBloodBank") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={pick} />
            {!!branchId && <BankText size="small">{t("requestTimesBranchIntro")}</BankText>}
          </View>
        )}
        {!data ? (
          <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadTimes")} onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <>
            {!data.canEdit && <BankNote icon="shield" text={t(branchId ? "branchServicesView" : "requestTimesView")} />}
            {data.settings.map(setting)}
          </>
        )}
      </ScrollView>
      {!!data?.canEdit && (
        <BankFooter>
          <View style={{ gap: 8 }}>
            {Object.keys(errors).length > 0 && <BankError text="checkMarkedFields" />}
            <BankButton kind="primary" label={t("save")} onPress={save} loading={saving} disabled={!Object.keys(changes).length} />
          </View>
        </BankFooter>
      )}
    </View>
  );
}

export default function RequestTimesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestTimesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END } });
