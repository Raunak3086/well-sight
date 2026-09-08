# NWIS Frontend Architecture & Technical Documentation

The `frontend/` directory houses the user-facing web application for the **Nearby Wells Intelligence System (NWIS / WellSight)**. It is a production-grade, enterprise web platform engineered for drilling engineers, geologists, and operations managers to perform pre-drill risk assessments, geospatial offset well discovery, real-time drilling telemetry monitoring, RAG-powered knowledge base exploration, formation correlations, and automated engineering report generation.

---

## 1. Overview

The NWIS frontend is built on **Next.js 15 App Router** and **React 19**, written in strict **TypeScript**, and styled using **Tailwind CSS v3** with a tailored industrial design system.

### Key Capabilities

- **Pre-Drill Location Risk Assessment:** Interactive spatial radius querying against offset well databases with risk probability calculations and non-productive time (NPT) estimations.
- **Geospatial Map Exploration:** Interactive maps with Leaflet and OpenStreetMap rendering well coordinates, risk clusters, radius boundaries, and detailed popup summaries.
- **Formation & Well Correlation:** Visual stratigraphic column rendering, lithology tracking across offset wells, casing intervals, and historical downhole incident markers.
- **Real-Time Telemetry & Drilling Simulator:** Real-time sensor monitoring (ROP, WOB, RPM, Standpipe Pressure, Torque, Mud Weight, Gas Units) with automated threshold alerting and live charting.
- **RAG-Powered Domain Chat:** Natural language query interface connected to the NWIS vector intelligence engine with source citation tracking and geo-scoped querying.
- **Document Ingestion & Pipeline Monitoring:** Multi-format engineering report upload and asynchronous document parsing pipeline tracking.
- **PDF Report Generation:** One-click pre-drill technical report generation and automated download.

---

## 2. Directory Structure

```
frontend/
├── package.json                   # Project metadata, scripts, and dependencies
├── next.config.mjs                # Next.js config with API proxy rewrites & standalone mode
├── tailwind.config.js             # Custom enterprise design system (tokens, colors, typography)
├── tsconfig.json                  # TypeScript compiler configuration & path aliases (@/*)
├── postcss.config.js              # PostCSS plugins (Tailwind CSS, Autoprefixer)
└── src/
    ├── app/
    │   ├── globals.css            # Tailwind directives, component layer classes, Leaflet overrides
    │   ├── layout.tsx             # Root layout with font imports and HTML/body shells
    │   ├── login/
    │   │   └── page.tsx           # Authentication view with demo credential autofill
    │   └── (app)/                 # Authenticated application route group
    │       ├── layout.tsx         # Main app shell wrapper (Sidebar + Topbar + Content container)
    │       ├── page.tsx           # Index redirector (redirects / to /dashboard)
    │       ├── dashboard/
    │       │   └── page.tsx       # Executive overview (KPI cards, risk charts, recent alerts)
    │       ├── nearby-wells/
    │       │   ├── page.tsx       # Offset well spatial search, interactive map & filterable list
    │       │   └── [wellId]/
    │       │       └── page.tsx   # Granular well dossier (stratigraphy, event history, NPT stats)
    │       ├── correlation/
    │       │   └── page.tsx       # Cross-well stratigraphic correlation and event comparison
    │       ├── realtime/
    │       │   └── page.tsx       # Real-time drilling simulator control, telemetry gauges & alerts
    │       ├── chat/
    │       │   └── page.tsx       # RAG-powered technical assistant with geographic bounding
    │       ├── ingest/
    │       │   └── page.tsx       # Engineering report upload and extraction pipeline status tracker
    │       └── reports/
    │           └── page.tsx       # Pre-drill PDF risk assessment report generator
    ├── components/
    │   ├── charts/
    │   │   ├── ChartContainer.tsx # Reusable card wrapper for responsive chart rendering
    │   │   ├── OffsetBarChart.tsx # Offset well event frequency and NPT breakdown bar chart
    │   │   └── RiskDonutChart.tsx # Risk probability distribution donut chart
    │   ├── domain/
    │   │   ├── AIInsightCard.tsx  # Heuristic and ML risk explanation card
    │   │   ├── AlertCard.tsx      # Operational severity badge and alert notification card
    │   │   ├── EventTimeline.tsx  # Chronological downhole drilling incident timeline
    │   │   ├── FilterBar.tsx      # Quick-filter pill selector for event classification
    │   │   ├── FormationColumn.tsx# Depth-proportional lithology stratigraphic visualization
    │   │   ├── GaugeCard.tsx      # Real-time drilling telemetry metric gauge card
    │   │   ├── MetricCard.tsx     # High-level numeric KPI card with trend indicators
    │   │   └── WellCard.tsx       # Offset well summary card for list views
    │   ├── layout/
    │   │   ├── ContentLayout.tsx  # Standardized responsive container wrapper with padding
    │   │   ├── PageHeader.tsx     # Standardized page title, description, and action bar
    │   │   ├── Sidebar.tsx        # Collapsible primary navigation sidebar with route indicators
    │   │   ├── Topbar.tsx         # Global topbar with status indicators, search, and user profile
    │   │   └── index.ts           # Barrel export for layout components
    │   ├── map/
    │   │   ├── MapLegend.tsx      # Spatial map risk color and marker symbol legend
    │   │   └── MapView.tsx        # Leaflet map container with circle markers, radius, and popups
    │   └── ui/
    │       ├── Badge.tsx          # Status, risk, and severity indicator badges
    │       ├── Button.tsx         # Primary, secondary, danger, ghost, and icon button variants
    │       ├── Card.tsx           # Base Card, CardHeader, CardBody, and CardFooter containers
    │       ├── DataTable.tsx      # Sortable, styled tabular data display
    │       ├── EmptyState.tsx     # Placeholder card for empty query or data states
    │       ├── ErrorState.tsx     # Resilient error display with retry callbacks
    │       ├── Input.tsx          # Form inputs, text areas, and select dropdowns
    │       ├── Modal.tsx          # Accessible modal dialog overlay
    │       ├── SearchInput.tsx    # Search box input with built-in clear and icon indicators
    │       ├── Skeleton.tsx       # Content loading placeholder skeletons
    │       └── Tabs.tsx           # Tabbed navigation containers (TabsList, Trigger, Content)
    └── lib/
        ├── api.ts                 # Centralized typed HTTP and WebSocket client for backend endpoints
        ├── types.ts               # Full TypeScript interface definitions matching backend schemas
        └── utils.ts               # Formatting helpers (cn, depth, lithology colors, timestamps)
```

---

## 3. Application Routes & Pages Reference

The application uses Next.js 15 App Router with route grouping. The `(app)` folder acts as an authenticated route group sharing a cohesive layout shell (`Sidebar` + `Topbar`).

| Route Path | Page Purpose | Key Features & Backend Integrations |
| :--- | :--- | :--- |
| `/login` | Platform Authentication | Standalone login view with demo account selectors (`admin`, `engineer`), JWT bearer token handling, and redirection. |
| `/` | Root Redirect | Seamless client-side redirect directly to `/dashboard`. |
| `/dashboard` | Operations Dashboard | High-level operations overview: active drilling alert feed, risk distribution charts, key operational metrics (offset wells queried, NPT total, active anomalies). Calls `assessLocation()`, `getActiveAlerts()`, and `getAlertHistory()`. |
| `/nearby-wells` | Spatial Offset Discovery | Geospatial query builder (Lat, Lon, Radius, Depth, Target Formation). Displays interactive OpenStreetMap via Leaflet alongside a filterable, searchable list of offset wells. |
| `/nearby-wells/[wellId]` | Granular Well Dossier | Detailed breakdown of a single offset well: stratigraphic column visualizer (`FormationColumn`), casing program table, downhole event timeline (`EventTimeline`), and historical incident mitigations. Calls `getWellCorrelation()` and `browseKnowledge()`. |
| `/correlation` | Well Stratigraphy Correlation | Cross-well stratigraphic correlation visualizer comparing formations, depth intervals, lithologies, casing points, and drilling hazards across offset wells in the target sector. Calls `getWellCorrelation()`. |
| `/realtime` | Live Telemetry & Simulation | Control panel to start/stop the real-time drilling simulator (`WL-442`). Telemetry dashboard monitoring ROP, WOB, RPM, Standpipe Pressure, Torque, Mud In/Out, and Gas Units with live Recharts time-series and threshold alerts. |
| `/chat` | Domain RAG Intelligence | Conversational AI interface for querying drilling documents, post-well reports, and incident databases. Supports optional geospatial radius bounding and returns verbatim citation sources. Calls `chatQuery()`. |
| `/ingest` | Document Ingestion Pipeline | Multi-file upload interface (PDF, DOCX, LAS, TXT, CSV) supporting drag-and-drop. Includes a real-time polling progress tracker for parsing, chunking, and vector indexing stages. Calls `ingestDocument()` and `getPipelineStatus()`. |
| `/reports` | Technical Report Generation | Automated pre-drill hazard assessment report generator. Gathers spatial offset statistics and downhole risks into a downloadable PDF document. Calls `generateReport()`. |

---

## 4. Component Library Overview

Components are organized strictly by concern into five distinct directories:

### 4.1 Layout Components (`src/components/layout/`)

- **`Sidebar`**: Collapsible left-hand navigation bar with animated transitions, active route highlighting, and persistent state in `localStorage`. Organized into **Operations** (`Dashboard`, `Nearby Wells`, `Correlation`, `Real-Time`) and **Tools** (`Ask NWIS`, `Reports`, `Ingest Docs`).
- **`Topbar`**: Global application header containing real-time connectivity status indicators, quick-search trigger, user role display, and sign-out controls.
- **`ContentLayout`**: Standard container component providing consistent responsive padding and max-width boundaries across views.
- **`PageHeader`**: Standardized page title header supporting badges, subtitles, and right-aligned action buttons.

### 4.2 Domain-Specific Components (`src/components/domain/`)

- **`FormationColumn`**: Interactive visual representation of stratigraphic layers scaled proportionally to depth, colored according to lithology (sandstone, shale, limestone, dolomite).
- **`EventTimeline`**: Vertical chronological incident log detailing kicks, stuck pipe, circulation loss, and mechanical issues with depth markers and NPT impact.
- **`MetricCard`**: Summary card for critical KPIs featuring label, value, trend indicator, and optional icon badge.
- **`AlertCard`**: Structured operational alert display with severity color-coding (Critical, High, Medium, Low), recommended remedial actions, and dismiss triggers.
- **`GaugeCard`**: Circular/linear gauge indicator for real-time drilling telemetry values with safety thresholds.
- **`WellCard`**: Summary card for offset wells in list views with badge highlights for historical incidents.
- **`AIInsightCard`**: Explanatory card displaying machine learning risk predictions and heuristic risk factors with confidence scores.
- **`FilterBar`**: Horizontal button group allowing quick filtering of wells and events by incident category.

### 4.3 Charting Components (`src/components/charts/`)

- **`ChartContainer`**: High-level card wrapper handling title, subtitle, loading states, and responsive dimensions for Recharts components.
- **`RiskDonutChart`**: Donut chart rendering risk probability proportions across severity categories using custom color scales.
- **`OffsetBarChart`**: Grouped and stacked bar charts for incident frequency and NPT duration comparisons across formations.

### 4.4 Geospatial Mapping (`src/components/map/`)

- **`MapView`**: Client-only React-Leaflet component with custom OpenStreetMap raster tiles, dynamic bounding box recalculation (`RecenterMap`), analysis radius overlays, and interactive well markers with contextual popups.
- **`MapLegend`**: Floating map overlay defining marker symbols, radius rings, and risk severity color codes.

> [!NOTE]
> `MapView` must be dynamically imported with SSR disabled (`next/dynamic` with `{ ssr: false }`) to avoid DOM mismatch and `window is not defined` errors during server rendering.

### 4.5 Atomic UI Components (`src/components/ui/`)

- **`Badge`**: Semantic badges supporting variants: `critical`, `high`, `medium`, `low`, `info`, `default`, `outline`.
- **`Button`**: Accessible button supporting `primary`, `secondary`, `danger`, `ghost`, and `outline` variants with built-in loading spinner states.
- **`Card`**, **`CardHeader`**, **`CardBody`**, **`CardFooter`**: Composable surface containers with subtle borders and shadows.
- **`DataTable`**: Reusable generic table component with column configuration, row click handlers, and empty/loading states.
- **`EmptyState`**: Empty search result or blank state placeholder with icon, message, and action button.
- **`ErrorState`**: Standard error display with message and retry action.
- **`Input`**, **`Select`**: Form controls with focus rings, error states, and label wrappers.
- **`Modal`**: Accessible dialog window with backdrop blur, keyboard dismissal (Escape), and portal rendering.
- **`SearchInput`**: Text input with built-in search icon and instant clear button.
- **`Skeleton`**, **`SkeletonCard`**, **`SkeletonTable`**: Shimmer loading skeletons matching UI layout geometry.
- **`Tabs`**, **`TabsList`**, **`TabsTrigger`**, **`TabsContent`**: Compound tab system for multi-panel views.

---

## 5. Design System & Styling Architecture

The styling system is built on **Tailwind CSS v3** with an enterprise light palette optimized for data-dense engineering displays.

### 5.1 Color Palette (`tailwind.config.js`)

| Category | Token | Hex Code | Purpose / Usage |
| :--- | :--- | :--- | :--- |
| **Primary (Brand)** | `primary.DEFAULT` | `#2563EB` | Active buttons, links, primary highlights |
| | `primary.hover` | `#1D4ED8` | Hover state for primary actions |
| | `primary.light` | `#DBEAFE` | Subtle blue backgrounds, active nav pill |
| | `primary.50` - `900` | `#EFF6FF` - `#1E3A8A` | Complete brand gradient scale |
| **Accent** | `accent.DEFAULT` | `#0EA5E9` | Secondary visual accents, cyan telemetry highlights |
| **Surfaces** | `surface` | `#F8FAFC` | Global page background |
| | `section` | `#EFF6FF` | Grouped section and preview backgrounds |
| **Typography** | `heading` | `#0F172A` | Primary text, headings, strong data values |
| | `muted` | `#64748B` | Secondary labels, descriptions, table headers |
| **Borders** | `default-border` | `#E2E8F0` | Default card borders, dividers, table borders |
| **Success** | `success.DEFAULT` | `#22C55E` | Low risk, operational, normal parameters |
| **Warning** | `warning.DEFAULT` | `#F59E0B` | Medium risk, caution alerts, moderate NPT |
| **Danger** | `danger.DEFAULT` | `#EF4444` | High / Critical risk, kicks, blowouts, pipe stuck |
| **Drilling Domain** | `drill.green` | `#22C55E` | Normal drilling condition |
| | `drill.yellow` | `#EAB308` | Drilling advisory / warning |
| | `drill.orange` | `#F97316` | High risk formation / tripping caution |
| | `drill.red` | `#EF4444` | Critical drilling emergency / severe loss |
| | `drill.cyan` | `#0EA5E9` | Flow / pressure telemetry |

### 5.2 Typography & Sizing

The system utilizes **Inter** for UI typography and **JetBrains Mono** for depth markers, coordinates, and telemetry readings.

```javascript
fontFamily: {
  sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
  mono: ['JetBrains Mono', 'monospace'],
},
fontSize: {
  'page-title':    ['30px', { lineHeight: '36px', fontWeight: '700' }],
  'section-title': ['20px', { lineHeight: '28px', fontWeight: '600' }],
  'card-title':    ['16px', { lineHeight: '24px', fontWeight: '600' }],
  'kpi-value':      ['28px', { lineHeight: '34px', fontWeight: '700' }],
  'kpi-label':      ['12px', { lineHeight: '16px', fontWeight: '500' }],
  'caption':        ['12px', { lineHeight: '16px', fontWeight: '500' }],
}
```

### 5.3 Custom Box Shadows & Radii

```javascript
boxShadow: {
  'xs':    '0 1px 2px rgba(0, 0, 0, 0.05)',
  'card':  '0 1px 3px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04)',
  'hover': '0 4px 6px -1px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.05)',
  'modal': '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
},
borderRadius: {
  'card': '12px',
}
```

---

## 6. API Client & Networking Layer

The API client module (`src/lib/api.ts`) encapsulates all HTTP REST and WebSocket communications with the backend.

### 6.1 Authentication & Configuration

- **Base URL:** Derived from `process.env.NEXT_PUBLIC_API_URL` with a fallback to `http://localhost:8000`.
- **JWT Authorization:** Automatically attaches `Authorization: Bearer <token>` from `localStorage` (`nwis_token`) if present in browser context.
- **Error Handling:** Centralized `ApiError` class parses server error responses and standardizes exception throwing.

### 6.2 Core API Client Functions

```typescript
// Location Assessment & Risk Calculation
assessLocation(params: {
  lat: number; lon: number; radius_km: number; total_depth: number;
  target_formation?: string; planned_mud_weight_ppg?: number;
  well_trajectory?: string; num_casing_strings?: number;
}): Promise<LocationAssessment>

// RAG Vector Chat
chatQuery(params: {
  query: string; lat?: number; lon?: number; radius_km?: number;
}): Promise<ChatResponse>

// Document Ingestion & Pipeline Tracking
ingestDocument(file: File): Promise<{ message: string; doc_id: string }>
getPipelineStatus(docId: string): Promise<PipelineStatus>

// Stratigraphy & Well Correlation
getWellCorrelation(lat: number, lon: number, radius_km: number): Promise<CorrelationResponse>

// Knowledge Repository Browsing
browseKnowledge(params?: {
  event_type?: string; formation?: string; well_id?: string; limit?: number;
}): Promise<{ records: KnowledgeRecord[]; total: number }>
getEventTypes(): Promise<EventTypeCount[]>
getFormations(): Promise<{ name: string; lithology: string; occurrences: number }[]>

// Real-Time Simulator & Telemetry
startSimulator(config: {
  well_id?: string; start_depth?: number; target_depth?: number;
  base_rop?: number; interval_sec?: number;
  lat?: number; lon?: number; radius_km?: number;
}): Promise<{ status: string; well_id: string; target_depth: number }>
stopSimulator(): Promise<{ status: string }>
getRealtimeSnapshot(): Promise<{ data: DrillingDataPoint; alerts: Alert[] }>
getActiveAlerts(): Promise<Alert[]>
getAlertHistory(limit?: number): Promise<Alert[]>
dismissAlert(alertId: string): Promise<{ status: string }>
createRealtimeWebSocket(
  onMessage: (msg: { data: DrillingDataPoint; alerts: Alert[]; active_alert_count: number }) => void,
  onError?: (err: Event) => void,
  onClose?: () => void,
): WebSocket

// PDF Technical Report Generation & Download
generateReport(params: {
  lat: number; lon: number; radius_km: number; total_depth: number;
}): Promise<void>
```

### 6.3 Utility Helpers (`src/lib/utils.ts`)

- `cn(...inputs)`: Tailwind class concatenation combining `clsx` and `tailwind-merge`.
- `severityColor(severity)`: Returns Tailwind border, background, and text classes based on risk severity.
- `riskColor(category)`: Returns color classes for `'High'`, `'Medium'`, and `'Low'` risk strings.
- `formatDepth(m)`: Formats numeric meter depth into comma-separated localized string (e.g. `3,200 m`).
- `formatTimestamp(ts)`: Formats Unix timestamps into human-readable local time strings.
- `eventIcon(type)`: Returns Unicode domain emojis for incidents (⚡ Kick, 💧 Loss, 🔧 Stuck Pipe, 🔥 Blowout).
- `lithologyColor(lithology)`: Maps rock formations (sandstone, shale, limestone, dolomite) to standard geologic color hexes.

---

## 7. API Proxy Configuration

The frontend Next.js server includes a built-in reverse proxy configuration in `next.config.mjs` to seamlessly route `/api/*` calls to the FastAPI backend running on port `8000`:

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8000/:path*',
      },
    ];
  },
};

export default nextConfig;
```

### Benefits of the Proxy Configuration

1. **Eliminates CORS Friction in Local Development:** Frontend client requests made to `/api/...` share the exact same origin as the frontend application.
2. **Simplified Production Deployments:** When deployed behind an ingress controller or container host, reverse proxying simplifies routing between UI and API microservices.
3. **Standalone Deployment Artifacts:** `output: 'standalone'` leverages Next.js automatic dependency tracing to produce an ultra-compact production server package suitable for minimal Docker containers.

---

## 8. How to Run the Frontend

### Prerequisites

- **Node.js**: `v18.18.0` or `>= v20.0.0`
- **Package Manager**: `npm` (v9+) or `pnpm` / `yarn`
- **Backend Service**: Ensure the NWIS FastAPI server is running on `http://localhost:8000`.

### 1. Install Dependencies

From within the `frontend/` directory, install all packages:

```bash
cd frontend
npm install
```

### 2. Start the Development Server

Run the development server with Next.js Turbopack enabled:

```bash
npm run dev
```

The application will be accessible at **`http://localhost:3000`**.

### 3. Build for Production

To create an optimized production build:

```bash
npm run build
```

To run the production build locally:

```bash
npm run start
```

### 4. Code Quality & Linting

Run ESLint to check for code quality and Next.js best practices:

```bash
npm run lint
```

---

## 9. Key Dependencies Table

| Package | Version | Purpose & Usage in NWIS |
| :--- | :--- | :--- |
| **`next`** | `^15.1.0` | React framework providing App Router, Turbopack, standalone output, and SSR/SSG. |
| **`react`** | `^19.0.0` | Core UI library for component rendering and state management. |
| **`react-dom`** | `^19.0.0` | React DOM bindings for web application rendering. |
| **`leaflet`** | `^1.9.4` | Open-source mobile-friendly interactive map engine. |
| **`react-leaflet`** | `^5.0.0` | React component wrappers for Leaflet maps, markers, popups, and layers. |
| **`recharts`** | `^2.15.0` | Declarative charting library for telemetry time-series and risk distributions. |
| **`lucide-react`** | `^0.468.0` | Comprehensive, consistent icon set for navigation, domain indicators, and actions. |
| **`clsx`** | `^2.1.1` | Utility for conditionally joining CSS class names. |
| **`tailwind-merge`** | `^2.6.0` | Utility for safely overriding and merging Tailwind CSS classes without specificity conflicts. |
| **`tailwindcss`** | `^3.4.0` | Utility-first CSS framework powering the complete NWIS design system. |
| **`postcss`** | `^8.4.0` | CSS transformation engine for processing Tailwind directives. |
| **`autoprefixer`** | `^10.4.0` | PostCSS plugin to parse CSS and add vendor prefixes automatically. |
| **`typescript`** | `^5.7.0` | Static type checker ensuring complete end-to-end type safety. |
| **`eslint`** / **`eslint-config-next`** | `^9.0.0` / `^15.1.0` | Code quality linting and Next.js specific lint rules. |
