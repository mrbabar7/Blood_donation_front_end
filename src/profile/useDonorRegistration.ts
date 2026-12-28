// The donor registration form: its answers, its checks and saving it.
import { useState } from "react";
import { donorApi } from "../api/donor";
import { apiError } from "../api/client";
import type { DonorTypeValue } from "../components/DonorTypePicker";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";
import { useLocationForm } from "../hooks/useLocationForm";
import { placeErrors } from "../location/form";
import { missingField, type DonorAnswers } from "./registrationRules";

export function useDonorRegistration({ name, onSaved, onFailed }: { name: string; onSaved: () => void; onFailed: () => void }) {
  const { t } = useLanguage();
  const alert = useAlert();
  const [answers, setAnswers] = useState<DonorAnswers>({ fullName: name, age: "", gender: "", bloodType: "", mobileNumber: "" });
  const [donorKind, setDonorKind] = useState<DonorTypeValue>({ donorType: "VOLUNTARY", compensationRange: null });
  const place = useLocationForm({ withLine: false });
  const [placeChecked, setPlaceChecked] = useState(false);
  const placeProblems = placeErrors(place.value, place.regions);
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<DonorAnswers>) => setAnswers((a) => ({ ...a, ...patch }));

  const save = async () => {
    const missing = missingField(answers);
    if (missing) return alert(t(missing.title), t(missing.body));
    if (Object.keys(placeProblems).length) {
      setPlaceChecked(true);
      return alert(t("missingLocationTitle"), t("selectProvinceCity"));
    }
    setSaving(true);
    try {
      await donorApi.register({
        fullName: answers.fullName.trim(),
        age: Number(answers.age),
        gender: answers.gender,
        bloodType: answers.bloodType,
        mobileNumber: answers.mobileNumber.trim(),
        province: place.value.province,
        district: place.value.city,
        location: place.value.coords ?? undefined,
        donorType: donorKind.donorType,
        compensationRange: donorKind.donorType === "COMPENSATION" ? donorKind.compensationRange : null,
      });
      onSaved();
      alert(t("successTitle"), t("donorProfileLiveBody"));
    } catch (err: any) {
      onFailed();
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return { answers, set, donorKind, setDonorKind, place, placeProblems: placeChecked ? placeProblems : undefined, saving, save };
}

export type DonorRegistration = ReturnType<typeof useDonorRegistration>;
