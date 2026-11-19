# SailPoint Learning Hub

An **unofficial SailPoint study notebook built with Fumadocs**, Next.js, Tailwind CSS and MDX.

## Quick start

Prerequisites: **Node.js 22 or later** and npm.

```bash
git clone https://github.com/hoimingkenny/sailpoint-learning-hub.git
cd sailpoint-learning-hub
npm install
npm run dev
```

Open **http://localhost:3000**.

> If the terminal says `sh: next: command not found`, run `npm install` first. You must install dependencies after cloning.

## Documentation structure

- **Identity Security Cloud:** 11 training courses.
- **IdentityIQ:** 11 training courses.
- **SailPoint Agentic Fabric:** Reserved for future materials.
- Each course has its own Fumadocs navigation folder and MDX pages.
- **Extend Identity Security Cloud:** Ten lesson pages, with initial Overview notes.

## Fumadocs stack

- `fumadocs-core` — content loader, navigation and page tree
- `fumadocs-mdx` — MDX compilation from `content/docs`
- `fumadocs-ui` — documentation layout, sidebar and components
- `app/docs/[[...slug]]/page.tsx` — renders Fumadocs docs pages
- `components/product-nav.tsx` — product switcher

For installation details see [Fumadocs' manual installation guide](https://www.fumadocs.dev/docs/next/manual-installation).

## Writing notes

Add or update `.mdx` files in `content/docs`. Use the corresponding `meta.json` to order lessons in the sidebar.

## Verify

```bash
npm run build
```

A GitHub Actions workflow also runs a production build on pushes to main.

The notes are independently authored for study purposes, not a copy of SailPoint Identity University. Not affiliated with SailPoint.
