---
name: cozykin-stays-architecture
description: >-
  Complete architectural and module reference for the Cozykin Stays React + Vite
  web application. Use when modifying, extending, debugging, or onboarding onto
  any page, section component, route, dataset, or styling token in this repository.
---

# Cozykin Stays – Project & Module Reference

> [!IMPORTANT]
> **Maintenance Rule:** Keep this skill file inside the project (`.agents/skills/cozykin-stays-architecture/SKILL.md`) and **update it on every change** made to the codebase—including new or modified routes, components, props/state, datasets, dependencies, or styling tokens—so it always reflects the current state of the application.

**Cozykin Stays** (formerly Dwellora) is a client-side React + Vite web application
for smart accommodation search and roommate connectivity, tailored for young
adults aged 18–30 (working professionals, students, fresh graduates, and city
relocators).

## Tech Stack & Scripts

- **Framework:** React `^18.3.1`, React DOM `^18.3.1`
- **Routing:** `react-router-dom` `^7.1.1` (`BrowserRouter`, `Routes`, `Route`)
- **Icons:** `lucide-react` `^0.468.0`
- **Build Tool:** Vite `^6.0.5` (`@vitejs/plugin-react` `^4.3.4`)
- **Fonts:** `Plus Jakarta Sans` (headings) and `Inter` (body) loaded via Google Fonts in `index.html`
- **Package Name:** `cozykin-stays` (`package.json`)

### Commands

```bash
npm run dev      # Start Vite dev server
npm run build    # Production build into dist/
npm run preview  # Preview production build locally
```

---

## Directory Structure

```text
.
├── index.html                  # HTML entry, Google Fonts, page title
├── package.json                # Dependencies and npm scripts
├── vite.config.js              # Vite configuration with React plugin
├── public/images/
│   └── hero-apartment.jpg      # Hero background image asset
└── src/
    ├── main.jsx                # React root mount
    ├── App.jsx                 # BrowserRouter, ScrollToTop, Navbar, Routes, Footer
    ├── index.css               # Global CSS design tokens, typography, buttons, banners
    ├── data/                   # Static mock datasets
    │   ├── roomsData.js
    │   ├── roommatesData.js
    │   └── locationsData.js
    ├── components/             # Reusable UI & section modules (each with paired .css)
    │   ├── Navbar/
    │   ├── Hero/
    │   ├── AboutSection/
    │   ├── FindRoomSection/
    │   ├── FindRoommateSection/
    │   ├── HowItWorksSection/
    │   ├── SafetySection/
    │   ├── LocationSection/
    │   ├── ContactSection/
    │   └── Footer/
    └── pages/                  # Route-level page wrappers
        ├── HomePage.jsx
        ├── AboutPage.jsx
        ├── FindRoomPage.jsx
        ├── FindRoommatePage.jsx
        ├── HowItWorksPage.jsx
        ├── SafetyPage.jsx
        ├── LocationPage.jsx
        ├── ContactPage.jsx
        ├── LoginPage.jsx
        ├── RegisterPage.jsx
        ├── LegalPage.jsx
        └── AuthPages.css       # Shared styles for Login, Register, and Legal pages
```

---

## Routing & Pages (`src/App.jsx`, `src/pages/`)

`App.jsx` wraps all routes in `<BrowserRouter>` with a `ScrollToTop` helper (scrolls to `(0, 0)` on `pathname` change), persistent `<Navbar />` above `<main>`, and `<Footer />` below.

| Route | Component | Purpose / Sections Rendered |
| :--- | :--- | :--- |
| `/` | `HomePage` | Full landing flow: `Hero`, `AboutSection`, `FindRoomSection`, `FindRoommateSection`, `HowItWorksSection`, `SafetySection` (`showLearnMore={true}`), `LocationSection`, `ContactSection` |
| `/about` | `AboutPage` | Page banner + `AboutSection` + `HowItWorksSection` |
| `/find-room` | `FindRoomPage` | Reads `?location=` query param via `useSearchParams()` and passes `initialLocation` to `FindRoomSection` |
| `/find-roommate` | `FindRoommatePage` | Page banner + `FindRoommateSection` |
| `/how-it-works` | `HowItWorksPage` | Page banner + `HowItWorksSection` |
| `/safety` | `SafetyPage` | Page banner + `SafetySection` (`showLearnMore={false}`) |
| `/location` | `LocationPage` | Page banner + `LocationSection` |
| `/contact` | `ContactPage` | Page banner + `ContactSection` |
| `/login` | `LoginPage` | Email/password login form with password visibility toggle and simulated login confirmation state |
| `/register` | `RegisterPage` | Registration form (Full Name, Email, Age 18–30, Occupation, Password min 6 chars) with simulated success banner |
| `/privacy-policy` | `LegalPage` (`type="privacy"`) | Privacy policy sections |
| `/terms` | `LegalPage` (`type="terms"`) | Terms and conditions sections |

---

## Component Modules (`src/components/`)

### Layout & Navigation
- **`Navbar/Navbar.jsx`**: Sticky/responsive header with custom SVG house logo + `Cozykin Stays` brand text, 8 `NavLink` items (`Home`, `About Us`, `Find Room`, `Find Roommate`, `How It Works`, `Safety & Verification`, `Contact Us`, `Location`), mobile hamburger toggle (`menuOpen` state), and `Login` / `Register` CTA links.
- **`Footer/Footer.jsx`**: 4-column footer with brand summary, social icon links (preventDefault placeholders), Quick Links, Explore, Legal & Support links, and dynamic copyright year.

### Landing & Feature Sections
- **`Hero/Hero.jsx`**: Hero banner targeting ages 18–30 with primary CTAs to `/find-room` and `/find-roommate` and 3 highlight metrics (`18–30`, `6+ Cities`, `Smart Match`).
- **`AboutSection/AboutSection.jsx`**: Platform overview + 4 highlight cards (`Working Professionals`, `College & Grad Students`, `City Relocators (18–30)`, `Transparent Choices`).
- **`FindRoomSection/FindRoomSection.jsx`**:
  - Props: `initialLocation = ''` (synced via `useEffect` when URL query changes).
  - Filter form: Location (matches `location`, `city`, or `nearLandmark`), Min/Max Budget (`₹/mo`), Accommodation Type (`All`, `Single Room`, `Shared Room`, `1BHK`, `2BHK`), Furnishing (`All`, `Furnished`, `Unfurnished`), plus Reset button.
  - Displays filtered `roomsData` cards with verification badge (`Listing Verified` / `Verification Pending`), rent, facilities preview, and a **Room Details Modal** with inquiry state (`inquirySent`).
- **`FindRoommateSection/FindRoommateSection.jsx`**:
  - Live filters (no submit button needed): Preferred Location (`city` or `preferredLocation`), Occupation (`All`, `Working Professional`, `Student`, `Other`), Max Budget (`₹/mo`).
  - Displays `roommatesData` cards with avatar, age, occupation/role, verification pill, lifestyle tags, and a **Roommate Profile Modal** with a simulated connection request button (`connectSent`).
- **`HowItWorksSection/HowItWorksSection.jsx`**: 4-step process grid (`01 Register`, `02 Explore`, `03 Connect`, `04 Settle In`).
- **`SafetySection/SafetySection.jsx`**:
  - Props: `showLearnMore = true` (renders `Learn More` link to `/safety` when true).
  - 6 safety feature cards covering profile verification, listing verification, transparent details, safe communication, report/block options, and meetup tips.
- **`LocationSection/LocationSection.jsx`**: Search form (`cityArea` and `referencePoint`) that navigates to `/find-room?location=...`, plus clickable `popularLocations` cards that also navigate to `/find-room?location=<city>`.
- **`ContactSection/ContactSection.jsx`**: Support contact info card (`support@cozykinstays.example.com`, sample Bengaluru address/phone/hours) + controlled contact form (`name`, `email`, `phone`, `subject`, `message`) with client-side `submitted` confirmation banner.

---

## Data Modules (`src/data/`)

All data is currently static client-side mock data (no backend API connected):

- **`roomsData.js`** (`roomsData`): Array of 6 room/apartment objects with fields:
  `id`, `title`, `location`, `city`, `area`, `nearLandmark`, `rent`, `type`, `apartmentSize`, `furnishing`, `sharingOption`, `facilities[]`, `verifiedStatus`, `availableFrom`, `description`, `image`.
- **`roommatesData.js`** (`roommatesData`): Array of 6 roommate profile objects (ages 21–28) with fields:
  `id`, `name`, `age`, `occupation`, `role`, `preferredLocation`, `city`, `budget`, `lifestyle[]`, `verifiedStatus`, `bio`, `moveIn`, `image`.
- **`locationsData.js`** (`popularLocations`): Array of 6 city summaries (`Bengaluru`, `Pune`, `Mumbai`, `Hyderabad`, `Noida`, `Delhi NCR`) with `id`, `city`, `areas`, `listingsCount`, `avgRent`.

---

## Styling & Design System (`src/index.css`)

- **Palette:** Navy scale (`--navy-900: #0b1f33` to `--navy-600: #1e4b7a`), Teal accents (`--teal-600: #0d9488` to `--teal-50: #f0fdfa`), Slate neutrals, Amber badges.
- **Shared Utility Classes:** `.container` (`max-width: 1220px`), `.section`, `.section-alt`, `.section-header`, `.section-badge`, `.section-title`, `.section-subtitle`, `.btn`, `.btn-primary`, `.btn-navy`, `.btn-outline`, `.btn-outline-white`, `.page-banner`.
- **Component Styles:** Co-located CSS files alongside each component and `src/pages/AuthPages.css` for auth/legal views.
