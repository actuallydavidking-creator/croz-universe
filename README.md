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

Current work stays in the app. Settings can save full backups to Google Drive, and a project's menu can store that project there and remove it from the app.

- On claude.ai it uses the owner's own Google Drive connector, named in `src/config.ts`.
- On the website it uses Google sign-in with the `drive.file` scope, which only reaches files this app created. The client ID in `src/config.ts` is public by design. Add every address the site uses, such as a custom domain, to its authorized JavaScript origins in Google Cloud. The account and its access token, which lasts about an hour, are kept in that browser until the person chooses Disconnect.

## Website

Every push to `main` builds the app onto the `gh-pages` branch, which GitHub Pages serves. Visitors get their own empty workspace, saved in their browser.

## Sync

On the website, connecting Google Drive also turns on sync (`src/store/sync.ts`). Each browser writes one `Sync <id>.json` file and reads the others, so devices never overwrite each other's file. Records are merged one by one: the newest edit wins, and a deletion only beats versions that existed when it was made. Running timers stay on their own device.

Sync files, backups and shared image copies live in `CroZ Universe / _Data aplikasi (jangan dihapus)`. Next to it, `src/store/mirror.ts` keeps a readable folder per project (`Assets`, `Hasil Design`, and `Revisi` or `Brief` when needed). It works one way, from the app to Drive. Deleting something in the app moves its copy to Drive's trash. A project saved to Drive and then removed from the app keeps its folder.

## Mascot

`src/ui/moods.ts` picks the mascot's expression from the day's tasks, projects and meetings.

## Type

The interface asks for Spotify Mix, which belongs to Spotify and is not included here. It appears only on devices where it is installed. Everyone else sees Albert Sans, which is free to use.

## Chat

`src/ui/assist.ts` answers questions in Indonesian or English using rules over the saved records. That part does not call an AI service, and nothing is sent anywhere. On the website, a person can add their own Gemini API key in Settings (`src/store/gemini.ts`, `src/ui/brain.ts`). The key is kept in that browser only and must never be committed here. `src/ui/Camel.tsx` draws the mascot in layers so her eyes can move and blink.
