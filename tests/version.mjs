// The version must agree everywhere BEFORE anything is rebuilt: package.json, the header of the published dist file, the VERSION inside that file and the
// top entry of CHANGELOG.md. A published file whose header says 0.34.15 while its code says 0.34.13 makes the in-game update notice
// ("0.34.15 is out, you have 0.34.13") show forever, however often you reload. Run this first, on the files as committed.
import { readFileSync } from "node:fs";
import { check, failures } from "./harness.mjs";
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const pkg = JSON.parse(rd("package.json")).version, dist = rd("dist/bnb-playmates.user.js");
const head = (dist.match(/^\/\/ @version\s+(\S+)/m) || [])[1], inner = (dist.match(/var VERSION = "([^"]*)"/) || [])[1], log = (rd("CHANGELOG.md").match(/^## (\d+\.\d+\.\d+)/m) || [])[1];
check(head === pkg, "the published file's header version matches package.json", [head, pkg]);
check(inner === pkg, "the version inside the published file's code matches package.json", [inner, pkg]);
check(log === pkg, "the top CHANGELOG entry matches package.json", [log, pkg]);
process.exit(failures() ? 1 : 0);
