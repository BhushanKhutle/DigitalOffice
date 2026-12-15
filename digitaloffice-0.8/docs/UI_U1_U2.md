# UI/UX phases U1 + U2 (frontend only)

Status: **code written, NOT built or tested** (chat environment cannot run npm/Docker).
No backend, API, database, calculation or print-layout change. No new npm packages.

## Files
Created
- `frontend/src/components/icons.tsx` - inline SVG icon set (`<Icon name="invoice" />`)
- `frontend/src/components/Dialog.tsx` - accessible `Dialog`; `DialogsProvider` + `useDialogs()` with `confirm()` / `prompt()` (replacements for window.confirm / window.prompt, used from U3)
- `frontend/src/components/Toast.tsx` - `ToastProvider` + `useToast()` (success messages that fade out, used from U3)

Modified
- `frontend/src/components/ui.tsx` - existing components keep names/props. Added: visible keyboard focus ring (`focusRing`), `Button loading`, `Badge dot`, `StatusBadge` / `statusLabel` (PAID -> "Paid", PARTIAL -> "Part paid"...), `Skeleton`, `SkeletonRows`, `EmptyState`, `StatCard`; `Alert` gets an icon and role=alert/status; `PageHeader` slightly smaller on phones; `Th scope="col"`.
- `frontend/src/components/AppLayout.tsx` - sidebar icons; collapsible sections (remembered in the browser; the section of the current page always stays open); "Signed in as Owner"; mobile: top bar with menu button + slide-in drawer containing the full menu, business switcher, user and **Sign out** (previously missing on mobile); "Skip to content" link; same role/permission filtering as before.
- `frontend/src/App.tsx` - wraps the app in `ToastProvider` + `DialogsProvider`.
- `frontend/src/index.css` - hides number-input spinner arrows; honours "reduce motion".

## Browser checklist (after deploy, Ctrl+F5)
1. Desktop: sidebar shows icons; the current page is highlighted; clicking a section title (e.g. PEOPLE) collapses/expands it, and it stays that way after reload.
2. Press Tab repeatedly: a blue focus ring is visible on links and buttons.
3. Narrow the window below ~768 px (or phone): top bar with the menu button + page name; the menu slides in from the left, shows business, role, all links and Sign out; tapping a link or outside / Escape closes it.
4. Staff user: Purchases and Reports still hidden.
5. Invoice form: qty/rate fields have no up/down arrows; everything else unchanged.
6. Smoke test unchanged: 128/128 (API is untouched).
