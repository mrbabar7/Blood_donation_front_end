// What the person is told after changing mode.
import type { ToastMessage } from "../components/ActionToast";
import type { TranslationKey } from "../i18n/translations";
import type { WorkspaceMode } from "./workspaceStore";

type Mode = Exclude<WorkspaceMode, null>;
type Translate = (key: TranslationKey) => string;

const ON: Record<Mode, [TranslationKey, TranslationKey]> = {
  donor: ["modeOnDonor", "modeOnDonorBody"],
  seeker: ["modeOnSeeker", "modeOnSeekerBody"],
  services: ["modeOnServices", "modeOnServicesBody"],
};
const STILL: Record<Mode, TranslationKey> = { donor: "modeStillDonor", seeker: "modeStillSeeker", services: "modeStillServices" };

export const modeToast = (t: Translate, mode: Mode): ToastMessage => ({ title: t(ON[mode][0]), body: t(ON[mode][1]) });

export const modeFailedToast = (t: Translate, mode: WorkspaceMode, retry: () => void): ToastMessage => ({
  title: t("modeFailed"),
  body: mode ? t(STILL[mode]) : undefined,
  tone: "failed",
  action: { label: t("retryLabel"), onPress: retry },
});
