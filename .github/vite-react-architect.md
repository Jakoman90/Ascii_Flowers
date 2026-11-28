---
name: "vite-react-architect"
description: "Scaffolds and structures features, components, hooks, and API layers following a feature-sliced Vite + React + TypeScript architecture."
---

# Vite + React Architecture Skill

Follow this architecture whenever creating a new feature, refactoring directories, or wiring data flow.

## 1. Directory Structure (Feature-Based)

Organize `src/` by domain feature rather than technical file type. Shared primitives stay in `shared/` or `components/ui/`.

```text
src/
├── app/                  # App entry, providers (QueryClient, Router, Theme), global layouts
├── assets/               # Static images, fonts, global styles
├── features/             # Self-contained business domains
│   └── <feature-name>/
│       ├── api/          # Fetchers, DTO mappers, TanStack Query hooks
│       ├── components/   # Feature-specific UI components
│       ├── hooks/        # Feature-specific custom hooks
│       ├── stores/       # Local client state (Zustand / Context) if needed
│       ├── types/        # Feature TypeScript interfaces & Zod schemas
│       └── index.ts      # Public barrel export (ONLY import from here externally)
├── shared/               # Cross-feature reusable code
│   ├── components/       # Generic UI primitives (Button, Modal, Input)
│   ├── hooks/            # Generic hooks (useDebounce, useMediaQuery)
│   ├── lib/              # Configured singletons (axios/fetch client, utils)
│   └── types/            # Shared domain types
└── main.tsx              # Vite mount point