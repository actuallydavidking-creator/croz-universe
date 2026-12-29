# CroZ Universe

Your personal creative workspace. React, TypeScript and Vite; the only runtime libraries are React and Lucide icons.

    npm install
    npm run dev      # develop
    npm run build    # type-check, then write one self-contained dist/index.html

- `src/config.ts` holds the product name and theme name.
- `src/types.ts` holds every record type and its defaults, which double as the import schema.
- `src/store/` holds storage (hosted database or IndexedDB), saving, links between records, backup and sample data.
- `src/ui/` holds shared components, forms, charts and the Inkwild companions, which are original artwork.
- `src/views/` holds one file per screen. All colours and type are tokens at the top of `src/styles.css`.
- `src/assets/` holds the logo (four shades, one per theme plus one for reports) and the mascot.

Run locally, your work is saved in the browser's IndexedDB. Export a backup from Settings now and then.

## Google Drive

Current work stays in the app. Settings can save full backups to Google Drive, and a project's menu can store that project there and remove it from the app. This only works on the claude.ai page, through the owner's own Google Drive connector; `src/config.ts` names the connector and folder. No key or token is in this code.

## Website

Every push to `main` builds the app onto the `gh-pages` branch, which GitHub Pages serves. Visitors get their own empty workspace, saved in their browser.
