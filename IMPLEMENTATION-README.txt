BLOOD DONATION APP — STARTUP FLOW REPLACEMENTS

Apply these files to the root of your existing project, preserving the folder structure.
When asked, replace existing files. Create the new files that do not already exist.

REPLACED:
- app.json
- app/_layout.tsx
- app/index.tsx
- app/onboarding.tsx
- src/components/AnimatedSplash.tsx
- src/components/CallSetupSheet.tsx
- src/services/splashService.ts
- src/context/SocketContext.tsx

NEW:
- app/permissions.tsx
- src/components/BloodGroupsSplash.tsx
- src/components/SplashAnimation.tsx

The existing src/components/FirstRunPermissions.tsx and
src/services/permissionService.ts are intentionally reused without changes:
they already implement the sequential permission prompts, granted-permission
skipping, denied/blocked handling, Settings return checks, and the one-time
completion flag.

EXPECTED FLOW:
1. Native plain-mint splash frame.
2. Blood group connectivity animation.
3. Branding animation (logo, app name, tagline).
4. Existing onboarding on first launch.
5. Existing first-run permission flow.
6. Android call setup sheet (once).
7. Guest home, role selection, or authenticated home.

NOTES:
- The native splash is static; it now uses only the same mint background so it
  blends into the first React animation.
- Existing feature-level permission checks remain in place. If a user skips a
  first-run permission, the relevant feature can still request it when needed.
- The first-run completion key remains blood_donation_has_asked_permissions.
- The Android call setup key remains call_setup_prompted_v1.

PUSH-PERMISSION DETAIL:
SocketContext now reads notification permission state but does not request it
during login/socket startup. This prevents a second unexpected notification
prompt after a user has skipped or denied the first-run flow. The existing
first-run screen and CallAlertsChecklist remain the places that explain/request
notification permission.
