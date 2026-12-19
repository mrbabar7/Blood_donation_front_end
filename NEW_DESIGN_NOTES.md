# New design system (from Blood_Donation_App_Screens_new_design.pdf)

All colours live in `src/theme/tokens.ts` (light/dark) and `src/theme/redesign.ts` (`useDesign()`).
Screens should use these tokens; do not hard-code hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | #F1FAF7 | #06100F | page background (mint) |
| `glow` | #D3F4ED | #0B2B26 | soft glow at top of screens |
| `surface` | #FFFFFF | #141D1C | cards, fields |
| `ink` / `text2` / `muted` | #122C28 / #546966 / #647B77 | #F0F8F7 / #AAC0BF / #6F8683 | text |
| `teal` | #0A7A66 | #5FD2AC | links, icons, text accents |
| `buttonTop/Bottom/Edge` | #0D8772 / #0B806B / #003B31 | #0C8672 / #0B806A / #004535 | filled buttons (gradient + 3D edge) |
| `red` | #D12B45 | #F2788A | blood / urgency |

Rule: a **filled** teal element (button, selected chip, bubble) uses `buttonBottom` with white text,
never `teal` (which is light mint in dark mode).

Fonts: Plus Jakarta Sans everywhere (headings ExtraBold). Set once in `src/theme/fonts.ts`.

Shared building blocks:
- `GradientTile` – gradient icon tile with coloured glow (teal / red / amber / indigo)
- `BloodDrop` – red drop with blood group
- `ModeSwitch` – Seeker / Donor mode switch under the Home header
- `HomeHeader`, `TabHeader`, `DetailHeader`, `SmallButton`, `LargeButton`, `Card` in `src/components/DesignKit.tsx`
- `AppButton`, `Button`, `Input`, `Dropdown` – shared form controls (56px, 14px corners)

Radii: fields/buttons 14, cards 24, pills 999. Touch targets: >= 40px plus hit slop.
