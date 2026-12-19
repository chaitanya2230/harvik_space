# harvik_space – Frontend Documentation

This document covers the React frontend implementation for harvik_space Phase 2.

## Technology Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| React | ^18.3.0 | UI component library |
| TypeScript | ^5.5.0 | Type-safe JavaScript |
| Vite | ^5.2.11 | Build tool and dev server |
| Tailwind CSS | ^3.4.0 | Utility-first styling |
| Axios | ^1.7.2 | HTTP client for API calls |
| React Router DOM | ^6.25.0 | Client-side routing |
| Redux Toolkit | (imported, not in package.json) | State management |

## Frontend Architecture

```mermaid
graph TD
    subgraph Frontend [Frontend Application]
        App[App.tsx<br/>Main Component]
        Router[React Router DOM<br/>Routing]
        Redux[Redux Toolkit<br/>Auth State]
        Axios[Axios<br/>HTTP Client]
        
        Pages[Pages]
        LoginPage[LoginPage]
        DashboardPage[DashboardPage]
        ProfilePage[ProfilePage]
        UserMgmtPage[UserManagementPage]
        SettingsPage[SettingsPage]
        
        UI[UI Components<br/>Sidebar, Header, etc.<br/>MISSING - not implemented]
    end

    App --> Router
    App --> Redux
    App --> Pages
    Pages --> Axios
    Axios -->|HTTP + Bearer Token| Backend[FastAPI Backend<br/>http://localhost:8000]
```

## Implemented Pages

### 1. LoginPage

**File**: `frontend/src/LoginPage.tsx`

**Route**: `/login`

**Purpose**: User authentication via email and password

**Features**:
- Email input field with validation (required, email type)
- Password input field with validation (required, password type)
- Loading state during authentication
- Error display for invalid credentials
- Navigation to dashboard on successful login
- "Create an account" link (points to `/register`, not implemented)

**Authentication Flow**:
1. User submits form
2. `axios.post("/api/token", { username: email, password })` sends credentials
3. Backend returns JWT access token
4. Token stored in `localStorage` under key `"access_token"`
5. User navigates to `/dashboard`

**Issues**:
- Imports from non-existent `components/ui` (Alert, Button, Input, Form, Label)
- Posts to `/api/token` but backend route is `/token` (mismatch)
- Token stored in localStorage (XSS vulnerability)

### 2. DashboardPage

**File**: `frontend/src/DashboardPage.tsx`

**Route**: `/dashboard`

**Purpose**: Main dashboard with placeholder sections

**Features**:
- Welcome message (success alert)
- Profile summary (info alert)
- Upcoming meetings (placeholder - no actual meetings)
- Recent conversations (placeholder - no actual chat)
- Quick actions grid (Schedule Meeting, Start Chat, File Share, Settings - all placeholders)

**Issues**:
- Imports `react-bootstrap` (Container, Row, Col, Alert, Spinner, Button) but not in package.json
- `<Button>` used but not imported
- All content is placeholder (no real data from backend)

### 3. ProfilePage

**File**: `frontend/src/ProfilePage.tsx`

**Route**: `/profile`

**Purpose**: View and update own profile information

**Features**:
- Loads user profile from `GET /api/user/profile`
- Displays full name, email, role
- Email and role fields are disabled (read-only)
- Full name can be updated via `PUT /api/user/profile`
- Loading and error states

**Issues**:
- Imports from non-existent `components/ui` (Alert, Button, Form, Input, Label)
- `<Spinner>` used but not imported
- Token retrieved from `localStorage` directly (not from Redux state)
- No validation on full name length

### 4. UserManagementPage

**File**: `frontend/src/UserManagementPage.tsx`

**Route**: `/user-management`

**Purpose**: Admin user management

**Features**:
- Lists all users from `GET /api/users`
- Displays user table (name, email, role, status, actions)
- Add new user form (full name, email, role)
- Edit user (sets editingUser state - not fully implemented)
- Delete user via `DELETE /api/users/${userId}` (backend route NOT implemented)
- Change user role via `PUT /api/users/${userId}/role`

**Issues**:
- Imports `react-bootstrap` but not in package.json
- Imports `react-icons/fi` but not in package.json
- `Icon` imported from react-bootstrap but not used
- `useParams` imported but not used
- Delete route not implemented in backend
- Add user form has no submit handler
- Editing state not fully implemented

### 5. SettingsPage

**File**: `frontend/src/SettingsPage.tsx`

**Route**: `/settings`

**Purpose**: User settings and password change

**Features**:
- Loads user profile from `GET /api/user/profile`
- Update full name via `PUT /api/user/profile`
- Email field disabled (read-only)
- Change password via `PUT /api/user/change-password`
- Password validation (minimum 6 characters)
- Loading and error states

**Issues**:
- Imports from non-existent `components/ui` (Alert, Button, Form, Input, Label)
- `<Spinner>` used but not imported
- Token retrieved from `localStorage` directly
- Form has no `onSubmit` handler (Update Profile button doesn't trigger handleUpdateProfile)

---

## Components

### Sidebar

**File**: Not implemented (imported in `App.tsx` line 11)

**Status**: MISSING – component file does not exist

### Header

**File**: Not implemented (imported in `App.tsx` line 12)

**Status**: MISSING – component file does not exist

### UI Components (Alert, Button, Input, Form, Label)

**File**: Not implemented (imported as `from "components/ui"`)

**Status**: MISSING – `components/ui` directory does not exist

---

## Routing

**File**: `frontend/src/App.tsx`

**Current Implementation**:

The routing implementation is incomplete and contains several issues:

```typescript
// Issues:
// 1. Alert is not a react-router-dom export
// 2. No <Routes> or <Route> components
// 3. ProtectedRoute defined but unused
// 4. Both auth states render <Outlet /> (no actual route protection)
// 5. PublicRoute defined but unused
// 6. navigate variable unused in PublicRoute
```

**Expected Behavior** (not implemented):
- `/login` – LoginPage (public route)
- `/dashboard` – DashboardPage (protected route)
- `/profile` – ProfilePage (protected route)
- `/user-management` – UserManagementPage (protected, admin only)
- `/settings` – SettingsPage (protected route)

**Current Behavior**: All routes render `<Outlet />` without actual route definitions, so no pages will render correctly.

---

## Redux State Management

### Auth Slice

**File**: `frontend/src/redux/authSlice.ts`

**State Shape**:
```typescript
interface AuthState {
  isAuthenticated: boolean
  token: string | null
  user: {
    id: number
    fullName: string
    email: string
    role: string
  } | null
}
```

**Actions**:
- `login` – Sets `isAuthenticated = true`, stores token and user info
- `logout` – Sets `isAuthenticated = false`, clears token and user

**Reducer**: `authReducer` (default export)

### Store Configuration

**File**: `frontend/src/redux/store.ts`

**Configuration**:
```typescript
export const store = configureStore({
  reducer: {
    auth: authReducer,
  }
})
```

**Types**:
- `RootState` – Return type of `store.getState`
- `AppDispatch` – Type of `store.dispatch`

**Issues**:
- Fixed syntax error (extra `)`)
- `@reduxjs/toolkit` not in `package.json` dependencies
- Store not provided to React component tree (no Provider in `main.tsx`)

---

## API Communication

**HTTP Client**: Axios

**Configuration** (`frontend/src/App.tsx`):
```typescript
useEffect(() => {
  if (token) {
    axios.defaults.headers.common["Authorization"] = `Bearer ${token}`
  }
}, [token])
```

**Token Source**: `localStorage.getItem("access_token")` (retrieved directly in each page, not from Redux state)

**Endpoints Called**:
- `POST /api/token` – Login (should be `/token`)
- `GET /api/user/profile` – Get profile
- `PUT /api/user/profile` – Update profile
- `PUT /api/user/change-password` – Change password
- `GET /api/users` – List users
- `PUT /api/users/${userId}/role` – Change role
- `DELETE /api/users/${userId}` – Delete user (backend route not implemented)

---

## Styling

**CSS Framework**: Tailwind CSS

**Configuration** (`frontend/tailwind.config.js`):
```javascript
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        mono: ["SF Mono", "monospace"],
      },
    },
  },
  plugins: [],
}
```

**CSS Entry** (`frontend/src/index.css`):
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

**Issues**:
- No `postcss.config.js` for Tailwind CSS PostCSS processing
- `index.html` not found (Vite entry point)

---

## Build Configuration

**File**: `frontend/package.json`

**Scripts**:
| Script | Command | Status |
|--------|---------|--------|
| `dev` | `vite` | BLOCKED (Node.js unavailable) |
| `build` | `tsc && vite build` | BLOCKED (Node.js unavailable, missing deps) |
| `lint` | `eslint .` | BLOCKED (Node.js unavailable) |
| `preview` | `vite preview` | BLOCKED (Node.js unavailable) |

**Dependencies**:
- Declared: react, react-dom, react-router-dom, axios, tailwindcss, postcss, autoprefixer
- Missing (imported but not declared): `@reduxjs/toolkit`, `react-bootstrap`, `react-icons`, `react-redux`

**TypeScript Configuration** (`frontend/tsconfig.json`):
- `strict: true` – Strict type checking enabled
- `jsx: "react-jsx"` – Automatic JSX runtime
- `moduleResolution: "bundler"` – Vite-compatible resolution
- `paths: { "@/*": ["./src/*"] }` – Path alias for imports
- `useUnknownInCastBox: true` – **Invalid TypeScript option** (will cause build error)

---

## Known Frontend Issues (Build-Blocking)

| Issue | File | Severity |
|-------|------|----------|
| Missing `@reduxjs/toolkit` dependency | `redux/authSlice.ts`, `redux/store.ts` | Critical |
| Missing `react-bootstrap` dependency | `DashboardPage.tsx`, `UserManagementPage.tsx` | Critical |
| Missing `react-icons/fi` dependency | `UserManagementPage.tsx` | Critical |
| Missing `react-redux` dependency | `App.tsx` | Critical |
| Missing `components/ui` module | `LoginPage.tsx`, `ProfilePage.tsx`, `SettingsPage.tsx` | Critical |
| Missing `components/Sidebar`, `components/Header` | `App.tsx` | Critical |
| Missing `index.html` | Project root | Critical |
| Missing `postcss.config.js` | Project root | Critical |
| Invalid `useUnknownInCastBox` TS option | `tsconfig.json` | Major |
| `Alert` not a react-router-dom export | `App.tsx` | Major |
| No `<Routes>`/`<Route>` components | `App.tsx` | Major |
| No Redux Provider in `main.tsx` | `main.tsx` | Critical |
| No BrowserRouter in `main.tsx` | `main.tsx` | Critical |
| `<Spinner>` not imported | `ProfilePage.tsx`, `SettingsPage.tsx` | Major |
| `<Button>` not imported | `DashboardPage.tsx` | Major |
| Form has no submit handler | `SettingsPage.tsx` | Major |
| Add user form has no submit handler | `UserManagementPage.tsx` | Major |
