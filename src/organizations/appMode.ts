import AsyncStorage from "@react-native-async-storage/async-storage";

// The person's third mode, "Other Services" (their organization workspace), sits beside
// the Donor and Seeker roles without changing them: the Donor/Seeker role stays saved,
// so switching back returns to exactly where they were. Stored on this phone only.
// What the person may do inside an organization is always decided by the server.
const SERVICES_MODE_KEY = "blood_donation_services_mode";

export async function isServicesMode(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SERVICES_MODE_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function enterServicesMode(): Promise<void> {
  await AsyncStorage.setItem(SERVICES_MODE_KEY, "1");
}

export async function leaveServicesMode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SERVICES_MODE_KEY);
  } catch {
    // Nothing stored means Donor/Seeker mode anyway.
  }
}
