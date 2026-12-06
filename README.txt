bnb-playmates 0.10 update  (desire lines, headpats, Toys tab, UI polish)

1. Unzip this into the ROOT of your bnb-playmates repo (the folder with package.json).
   It adds:  src/parts/21-desire.js, apply-update.mjs, patch/
2. In a terminal at the repo root run:   node apply-update.mjs
   It checks every edit first and changes nothing unless all of them match.
3. Then:   npm run build   and   npm test
4. Commit src/ and dist/ (your install link points at dist/).
   You can delete apply-update.mjs and patch/ afterwards.

If step 2 says some edits did not match, nothing was changed. Send me that message.
