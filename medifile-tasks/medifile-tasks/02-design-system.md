# Task 02 — Design System & Reusable Components

**Phase:** Foundation · **Depends on:** 01

## Goal
A clean, minimal, premium healthcare UI shared by user and hospital dashboards.

## Tokens (`tailwind.config.ts`)
| Token | Hex | Use |
|---|---|---|
| `bg` | `#FFFFFF` | Primary background |
| `ink` | `#00050D` | Primary text |
| `surface` | `#F5F5F5` | Secondary background |
| `accent` | `#C46EA1` | Primary accent / buttons |
| `accent-dark` | `#5B1343` | Secondary accent / hover / headings |
| `line` | `#E8E8E8` | Borders |
| `success` | `#27865B` | |
| `warning` | `#D99A32` | |
| `error` | `#D94B4B` | |

- Font: **Inter** (or Manrope) via Google Fonts
- Radius: `rounded-xl` (12px) / `rounded-2xl` (16px)
- Shadows: subtle only (`shadow-sm`, custom `0 1px 3px rgba(0,5,13,.06)`)
- No heavy gradients; Framer Motion only for small fades/slides (respect `prefers-reduced-motion`)

## Components to build (`src/components/`)
**common/** — Button (variants: primary, secondary, ghost, danger; loading state), Input, Select, Textarea, Checkbox, Badge (status colours), Card, Modal, ConfirmDialog, Toast/ToastProvider, Spinner, Skeleton, EmptyState, ErrorState, Avatar, Tabs, Table, Pagination, FileDropzone, SearchInput, Logo

**layout/** — PublicNavbar, Footer, DashboardLayout (Sidebar + Topbar + content), Sidebar (collapsible on mobile), Topbar (notifications bell, profile menu), ProtectedRoute (role-aware)

**dashboard/** — StatCard, ActivityList, SectionHeader

**forms/** — FormField wrapper with label, hint, error (react-hook-form + zod)

## Subtasks
- [ ] Tailwind config with tokens above
- [ ] Global styles + focus-visible rings (accessibility)
- [ ] Build each component with typed props
- [ ] Responsive sidebar (drawer below `md`)
- [ ] Public `logo.svg`

## Acceptance criteria
- All colours come from tokens (no stray hex in components)
- Keyboard-navigable; contrast meets WCAG AA
- Layout works at 360px width without horizontal scroll
