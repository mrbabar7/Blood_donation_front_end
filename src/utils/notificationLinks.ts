// Known top-level segments in app/ (see app/_layout.tsx and app/(tabs)/_layout.tsx).
// Notification "link" values are set by the backend (notificationController.js),
// so a route renamed on one side without the other is exactly what caused the
// "routing mismatch" error — this whitelist catches that case before navigating,
// instead of letting expo-router try to push an unmatched route.
const KNOWN_ROUTE_PREFIXES = [
  "/(tabs)/home", "/(tabs)/requests", "/(tabs)/chats", "/(tabs)/calls", "/(tabs)/alerts", "/(tabs)/profile", "/(tabs)/services",
  "/about", "/contact", "/directories", "/donor-card", "/edit-profile", "/guest-home",
  "/heroes", "/language", "/login",
  "/notification-preferences", "/onboarding", "/otp", "/phone-login",
  "/privacy-data", "/reviews", "/role-select", "/team",
  "/help-center", "/guided-search", "/legal/terms", "/legal/privacy",
  "/call-history", "/chat/", "/directory/", "/donor-profile/",
  "/organization", "/organization/",
  "/ambulance-trip/", "/ambulance-trips", "/ambulance-request/",
  "/blood-request/", "/blood-bank/",
  "/hospital-request/", "/hospital-requests", "/hospital/",
  "/conversation/",
];

export const isKnownRoute = (link: string): boolean =>
  KNOWN_ROUTE_PREFIXES.some((p) => (p.endsWith("/") ? link.startsWith(p) : link === p || link.startsWith(`${p}?`)));
