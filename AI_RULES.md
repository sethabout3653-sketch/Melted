# Project Guidelines

## Tech stack
- React 19 with TypeScript, bundled and served by Vite 8; use `tsx` for the Node server entry point.
- Tailwind CSS 4 is the primary styling system, integrated through the Vite Tailwind plugin.
- The application is a client-rendered React app; keep the main application entry and route/view composition in `src/App.tsx`.
- Node.js server functionality is provided by Express in `server.ts`; keep server-only code out of browser modules.
- Firebase is used for authentication and cloud services; its client setup lives in `src/services/firebase.ts`.
- Socket.IO and WebSocket libraries support realtime communication and transport features.
- Motion (`motion/react`) provides animations; Lucide React provides interface icons.
- Vite PWA tooling provides installable/offline app capabilities.
- Project data, hooks, services, components, types, and utilities are organized under `src/`.

## Library and implementation rules
- **UI and state:** Build interface features as React function components in TypeScript. Use React state and hooks for local UI state; put reusable UI in `src/components/` and reusable stateful logic in `src/hooks/`.
- **Routing and views:** Keep route or top-level view composition in `src/App.tsx`. Do not introduce another router unless the project already adopts one.
- **Styling:** Use Tailwind utility classes for layout, spacing, responsive behavior, colors, and states. Use `src/index.css` only for global styles, Tailwind setup, and styles that cannot reasonably be expressed with utilities.
- **Icons:** Use `lucide-react` for interface icons rather than emoji or a second icon library.
- **Animation:** Use `motion/react` for transitions and purposeful motion. Prefer CSS/Tailwind transitions for simple hover, focus, or color effects.
- **Authentication and cloud data:** Use the existing Firebase integration through `src/services/firebase.ts`; keep Firebase calls and data-access logic in `src/services/`, not inside presentational components.
- **Realtime features:** Use the existing Socket.IO/WebSocket services for realtime communication. Keep protocol and connection logic in services or server modules, and consume it from components through hooks/services.
- **Server code and secrets:** Use `server.ts`/server-side modules for Express endpoints and privileged operations. Never expose secrets or server-only packages to browser code; client modules may call server endpoints through HTTP.
- **Data and types:** Put shared domain types in `src/types/`, static catalogs in `src/data/`, and focused transformations in `src/utils/`. Prefer explicit TypeScript types at module boundaries.
- **Media and specialized packages:** Use existing packages such as HLS, YouTube, Markdown/math, and proxy transports only for their corresponding media or transport features. Reuse the project’s existing service wrappers rather than adding competing libraries.
- **Dependencies:** Prefer the libraries already installed. Add a dependency only when the current stack cannot reasonably satisfy the feature, and keep its use scoped to the relevant module.
