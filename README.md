# GridCraft

## AI Studio and GitHub Pages

In AI Studio's GitHub settings, pull remote changes before making or pushing
edits. Resolve conflicts without discarding the Pages workflow, lockfile, or
Pages compatibility changes. Push changes to `main` to trigger the
**Deploy to GitHub Pages** workflow; check the Actions tab for failures.
When changing dependencies, update and commit `package-lock.json` as well.

Pages must be configured with **Settings > Pages > Source > GitHub Actions**.
The workflow builds the static site using the site's Pages base path and sets
`VITE_CLOUD_SHARING_ENABLED=false`. Cloud share links require the Node server
and are unavailable on Pages; portable project file import and export remain
available. AI Studio's normal server environment retains cloud sharing.

Keep sample image URLs base-aware via `src/lib/sampleAssets.ts`. Portable
project files use canonical `/src/assets/images/` paths, which are resolved
against the current base when loaded. Run `npm run test:pages` to check this
behavior and the Pages-only sharing controls.
