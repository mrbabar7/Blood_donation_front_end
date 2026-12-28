// "Other services" on the Seeker and Donor Homes: the three directories, one under the other.
import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { HomeDivider, HomePanel, HomeRow, HomeTitle } from "./HomeKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useOrgText } from "../i18n/organizationTranslations";

export type DirType = "bloodbanks" | "hospitals" | "ambulances";
export const DIRECTORY_TYPES: DirType[] = ["bloodbanks", "ambulances", "hospitals"];

export default function DirectoryGrid() {
  const d = useDesign();
  const router = useRouter();
  const { t } = useLanguage();
  const { t: orgT } = useOrgText();
  const look = {
    bloodbanks: { title: t("orgTypeBloodbanks"), line: orgT("servicesBloodBanksBody"), icon: "drop", bg: d.garnetTint, fg: d.garnetInk },
    ambulances: { title: t("orgTypeAmbulances"), line: orgT("servicesAmbulanceBody"), icon: "ambulance", bg: d.warnBg, fg: d.warnText },
    hospitals: { title: t("orgTypeHospitals"), line: orgT("servicesHospitalsBody"), icon: "hospital", bg: d.tealTint, fg: d.teal },
  } as const;
  return (
    <View>
      <HomeTitle title={t("directoriesLabel")} />
      <HomePanel style={{ paddingVertical: 4 }}>
        {DIRECTORY_TYPES.map((type, i) => (
          <React.Fragment key={type}>
            {i > 0 && <HomeDivider />}
            <HomeRow
              testID={`home-dir-${type}`}
              icon={{ line: look[type].icon }}
              bg={look[type].bg}
              fg={look[type].fg}
              title={look[type].title}
              line={look[type].line}
              onPress={() => router.push({ pathname: "/directory/[type]", params: { type } })}
            />
          </React.Fragment>
        ))}
      </HomePanel>
    </View>
  );
}
