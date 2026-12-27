import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import UnitCounter from "../../../src/components/UnitCounter";
import { Card, DetailHeader, LargeButton, SmallButton } from "../../../src/components/DesignKit";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { workspaceApi, type RequestTime, type RequestTimes } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { REQUEST_TIME_KEY, timeErrors, timeSteps } from "../../../src/organizations/workspace";
import { spanView } from "../../../src/organizations/bloodRequests";
import { Chips, ErrorText, useStockText } from "../../../src/organizations/BloodStockParts";
import { LoadCard } from "../../../src/organizations/BloodRequestParts";

// How long requests wait and blood is held: for the whole blood bank, or for one branch.
function RequestTimesScreen() {
  const d = useDesign();
  const { t, align, start } = useStockText();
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
  const row = (s: RequestTime) => {
    const text = REQUEST_TIME_KEY[s.key];
    const resets = changes[s.key] === null;
    const value = changes[s.key] ?? s.value;
    const steps = timeSteps({ ...s, value });
    const own = !resets && (changes[s.key] != null || s.own !== null);
    return (
      <Card key={s.key} style={styles.card}>
        <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{text ? t(text.label) : s.label}</Text>
        {!!text && <Text style={[styles.meta, { color: d.text2, textAlign: align, marginBottom: 12 }]}>{t(text.hint)}</Text>}
        {data?.canEdit ? (
          <UnitCounter id={`time-${s.key}`} value={steps.indexOf(value)} min={0} max={steps.length - 1} text={resets ? t("timeUsual") : span(value)} onChange={(i) => change(s.key, steps[i])} />
        ) : (
          <Text style={[styles.value, { color: d.ink, textAlign: align }]}>{span(value)}</Text>
        )}
        <Text style={[styles.meta, { color: own ? d.garnetInk : d.text2, textAlign: data?.canEdit ? "center" : align, marginTop: 8 }]}>{t(resets ? "timeWillReset" : own ? "timeOwn" : "timeUsual")}</Text>
        {data?.canEdit && own && <SmallButton label={t("timeUseUsual")} height={36} onPress={() => (s.own === null ? setChanges(({ [s.key]: _, ...rest }) => rest) : change(s.key, null))} style={{ alignSelf: start, marginTop: 8 }} />}
        <ErrorText text={errors[s.key]} />
      </Card>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("requestTimes")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("requestTimesIntro")}</Text>
        {(branches.length > 1 || !!branchId) && (
          <View style={{ marginBottom: 14 }}>
            <Chips options={[{ id: "", label: t("wholeBloodBank") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={pick} />
            {!!branchId && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("requestTimesBranchIntro")}</Text>}
          </View>
        )}
        {!data ? (
          <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadTimes")} onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <>
            {!data.canEdit && <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(branchId ? "branchServicesView" : "requestTimesView")}</Text>}
            {data.settings.map(row)}
            {data.canEdit && (
              <>
                {Object.keys(errors).length > 0 && <ErrorText text="checkMarkedFields" />}
                <LargeButton label={t("save")} onPress={save} loading={saving} disabled={!Object.keys(changes).length} style={{ marginTop: 10 }} />
              </>
            )}
          </>
        )}
      </ScrollView>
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

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginBottom: 14 },
  value: { ...textStyle("h3") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
});
