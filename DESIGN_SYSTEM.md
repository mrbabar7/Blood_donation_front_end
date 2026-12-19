# Design system: typography & icons

Single source of truth for text and icon styling. Business logic was not changed.

## Typography — `src/theme/typography.ts`
Fonts: Plus Jakarta Sans (UI/body) + Sora (headings h1-h3, numerals, chips), both OFL via `@expo-google-fonts`. Weights loaded: Jakarta 400/500/600/700, Sora 400/500/600/700. Headings pick the display face automatically (`textStyle`). To adopt another family edit `fontFamily` in `typography.ts` and `fontAssets` / `F` in `fonts.ts` only. Urdu text has no glyphs in these Latin faces and falls back to the system Urdu font.

| Role | Size/Line | Default weight |
|---|---|---|
| h1 | 28/36 | bold |
| h2 | 22/28 | semibold |
| h3 | 18/24 | semibold |
| h4 | 16/22 | semibold |
| bodyLarge | 16/24 | medium |
| body | 14/20 | regular |
| bodySmall | 12/16 | regular |
| caption | 12/16 | medium |
| label | 13/18 | medium |
| button / buttonText | 15/20 | semibold (`buttonText` is the public name; `button` is the same style, kept for existing call sites) |

Reusable components: `<AppText variant>` plus thin wrappers in `src/components/Typography.tsx` — `<Heading level={1..4}>` (adds `accessibilityRole="header"`) and `<BodyText size="large|regular|small|caption">`. All Text props pass through.

Helpers: `textStyle(role, weight?, "sans"|"mono")` (family+size+line), `textScale(role)` (size+line, family set elsewhere), `inputStyle/inputScale` (no lineHeight, for TextInput on iOS), `<AppText variant>` (adds Urdu line height + font-scale cap). Weight is expressed through the font family, never `fontWeight`. Headings use the spec weights; body-size text keeps its existing emphasis weight. Legacy `typography.*` in `tokens.ts` now resolves to these tokens.

Font loading: `useAppFonts()` in `app/_layout.tsx` resolves on success, error, or after 4 s, so the app never blocks; the native splash stays up meanwhile.

## Icons — `src/theme/iconTokens.ts`, `src/components/Icon.tsx`
Colors (light): primary #0F172A, secondary #64748B, active #0F766E, white #FFFFFF; dark-mode counterparts provided. Sizes: small 18, medium 22, large 26. Use `<Icon name="…" />` (Ionicons) or `<Icon symbol="…" />` (Material Symbols) with `size` and `tone`. Status colors (red/amber/green/indigo) are intentionally passed via `color`/`tone="danger|warning|success|info"`.
Library audit: Material Symbols has only 79 extracted glyphs; Ionicons has full coverage and its typed names are used as props (Button, StatTile, AppModal, BadgePill). Both sit behind `Icon`; migrating a glyph later is changing `name` to `symbol`. Stroke can't be set per icon in either family (baked outlines).
Icons 14–16px (compact pills) and 30px+ (hero) keep numeric sizes on purpose.

## Buttons — loading state

- `src/components/AppButton.tsx` — design-token button (teal/red/outline, same colours as before). Props: `isLoading`, `loadingLabel`, `disabled`, `icon`/`ionIcon`, `height` (default 52), `style`. While loading: non-interactive, **full opacity**, inline contrasting `ActivityIndicator` in the icon slot, optional `loadingLabel`, fixed height (no size jump), `accessibilityState.busy`, announced label follows the visible label, RTL order. Used by Login, Sign Up, Google sign-in, Continue as Donor/Seeker and the donor-mode switch prompt.
- `src/components/Button.tsx` — theme-token button used by modals/sheets. Existing `loading` prop still works; `isLoading` and `loadingLabel` added; the spinner is now inline next to the label instead of replacing it at 50 % opacity.
- `src/utils/pressLock.ts` — synchronous duplicate-tap guard shared by both (state alone is one render late). Releases when the handler's promise settles (resolve **or** reject); sync handlers hold it 600 ms.
- Contract for callers: drive `isLoading` from the real async call and reset it in `finally`. Never fake success.
- Not migrated on purpose: `SmallButton`/`LargeButton` (DesignKit) and `PrimaryButton` (AuthKit) already have inline-spinner loading; compact controls keep their own height tokens.

## Urdu / script fallback

No Urdu-capable font is bundled: Plus Jakarta Sans and Sora are Latin-only, so Urdu glyphs render in the OS fallback face (Android: Noto Naskh/Nastaliq where present; iOS: system Urdu face). The type *scale* is shared; `AppText` adds a 1.3× line-height factor for Urdu. Plain `<Text>` using `textStyle()` does not get that factor. To bundle a script-specific face later: add a Naskh/Nastaliq `@expo-google-fonts` package, register its weights in `fonts.ts`, and make `textStyle`/`AppText` pick it when `language === "ur"`. Must be verified on devices before shipping.

## Intentional typography exceptions
- `app/call-history.tsx:79` — dynamic fontSize (computed) (`fontSize: Math.round(size * 0.36)`)
- `app/chat/[requestId].tsx:1922` — glyph/emoji or display size 28 (`fontSize: 28`)
- `app/edit-profile.tsx:259` — glyph/emoji or display size 34 (`fontSize: 34`)
- `app/guest-home.tsx:639` — micro size 10 (badge/eyebrow in fixed container) (`fontSize: 10`)
- `app/onboarding.tsx:156` — display size 30 (outside 8-role scale) (`fontSize: 30`)
- `app/reviews.tsx:282` — display size 48 (outside 8-role scale) (`fontSize: 48`)
- `src/components/AnnouncementModal.tsx:66` — glyph/emoji or display size 40 (`fontSize: 40`)
- `src/components/AppHeader.tsx:55` — micro size 10 (badge/eyebrow in fixed container) (`fontSize: 10`)
- `src/components/AppHeader.tsx:103` — micro size 9 (badge/eyebrow in fixed container) (`fontSize: 9`)
- `src/components/AppTabBar.tsx:209` — micro size 9 (badge/eyebrow in fixed container) (`fontSize: 9`)
- `src/components/AuthKit.tsx:131` — glyph/emoji or display size 22/24 (`fontSize: compact ? 22 : 24`)
- `src/components/DeleteAccountModal.tsx:59` — glyph/emoji or display size 26 (`fontSize: 26`)
- `src/components/DesignKit.tsx:465` — micro size 10 (badge/eyebrow in fixed container) (`fontSize: 10`)
- `src/components/IncomingCallOverlay.tsx:153` — display size 32 (outside 8-role scale) (`fontSize: 32`)
- `src/components/SideDrawer.tsx:302` — micro size 10 (badge/eyebrow in fixed container) (`fontSize: 10`)

Other deliberate cases: conditional emphasis families (`selected ? F.sansSemi : F.sansMed`) are kept as-is.

## Letter spacing
Decorative `letterSpacing` was removed app-wide (tokens define none) because tracking breaks Urdu/Arabic letter joining. Only the all-digit rating figure in `reviews.tsx` keeps it.

## Known follow-ups
- Verify on device: RTL/Urdu clipping, large accessibility font sizes, Android + iOS, production build.

## 3D depth (dashboard redesign)
- `src/theme/depth.ts`: `cardDepth()` (layered shadow / Android elevation), `buttonDepth()` (darker ledge that sinks when pressed), `shade()`. Used by both `Card` components, `SmallButton` / `LargeButton` (filled variants), the Seeker blood-group keys, the guest Log in / Get started buttons and the bottom bar.
- `AppTabBar`: floating rounded dock, active tab in a tinted tile, raised 3D centre action with a pulse ring; extra bottom padding keeps labels clear of the gesture line.
- `src/components/FadeUp.tsx`: entrance animation (native driver, skipped with OS "reduce motion").
- Donor dashboard shows the four directories (Blood Banks, Hospitals, Ambulances, NGOs) openly; each opens `/directory/[type]`.
- Also: `GlowBackground` (soft tinted top glow on the Donor/Seeker dashboards), `IconTile` in DesignKit (3D tinted icon tile used on Donor stat + quick-action cards), a light-mode glass sheen on both `Card` components, and tinted 3D stat tiles on Guest Home.
