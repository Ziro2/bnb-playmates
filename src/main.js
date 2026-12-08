// Entry point for the build (esbuild bundles this into one userscript). Every part is a real ES module with its own
// imports; they're listed here in number order, and 99-start.js is the one that actually starts the script.
import "./parts/00-core.js";
import "./parts/01-settings.js";
import "./parts/02-game-helpers.js";
import "./parts/03-talking.js";
import "./parts/04-lines.js";
import "./parts/05-body.js";
import "./parts/06-toys.js";
import "./parts/07-receiving.js";
import "./parts/08-stretch-and-clock.js";
import "./parts/09-room.js";
import "./parts/10-washing.js";
import "./parts/11-bridge.js";
import "./parts/12-hooks.js";
import "./parts/13-commands.js";
import "./parts/14-page.js";
import "./parts/15-stats-page.js";
import "./parts/16-moods-actions.js";
import "./parts/17-sore-balls-finish.js";
import "./parts/18-scene-achievements.js";
import "./parts/19-partners-page.js";
import "./parts/22-remote.js";
import "./parts/25-pet.js";
import "./parts/26-tetris.js";
import "./parts/27-update.js";
import "./parts/99-start.js";
