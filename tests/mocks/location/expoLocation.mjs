// expo-location as the tests need it: `phone` says what the phone answers next.
export const Accuracy = { Lowest: 1, Low: 2, Balanced: 3, High: 4, Highest: 5 };
const fresh = () => ({
  permission: { status: "granted", canAskAgain: true },
  answer: null, // what the person picks when asked; null: nobody may ask
  services: true,
  enable: null, // null: the "switch location on" window may not appear
  position: null, // coords, "hang", an Error, or a function of the accuracy
  last: null,
  names: [], // list, "hang" or an Error
  typed: [],
  calls: [],
});
export let phone = fresh();
export const resetPhone = (over = {}) => Object.assign((phone = fresh()), over);
const give = (v) => (v === "hang" ? new Promise(() => {}) : v instanceof Error ? Promise.reject(v) : Promise.resolve(v));
export const getForegroundPermissionsAsync = async () => phone.permission;
export const requestForegroundPermissionsAsync = async () => {
  phone.calls.push("ask");
  if (!phone.answer) throw new Error("asked without need");
  return (phone.permission = phone.answer);
};
export const hasServicesEnabledAsync = async () => phone.services;
export const enableNetworkProviderAsync = async () => {
  phone.calls.push("enable");
  if (phone.enable !== true) throw new Error("declined");
  phone.services = true;
};
export const getCurrentPositionAsync = ({ accuracy } = {}) => {
  phone.calls.push(`position:${accuracy}`);
  const p = typeof phone.position === "function" ? phone.position(accuracy) : phone.position;
  return p === "hang" || p instanceof Error ? give(p) : Promise.resolve({ coords: p });
};
export const getLastKnownPositionAsync = () => {
  phone.calls.push("last");
  return give(phone.last && { coords: phone.last });
};
export const reverseGeocodeAsync = () => (phone.calls.push("names"), give(phone.names));
export const geocodeAsync = (text) => (phone.calls.push(`find:${text}`), give(phone.typed));
