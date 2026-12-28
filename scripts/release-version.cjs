// Keep both installers and the Git tag on the same numeric version across retries.
const { version } = require("../src-tauri/tauri.conf.json");
const [major, minor, patch] = version.split(".").map(Number);
const build = patch + Number(process.env.GITHUB_RUN_NUMBER);
if (!Number.isInteger(build) || build < 1 || build > 65535) {
  throw new Error("Invalid release patch number for Windows");
}
console.log([major, minor, build].join("."));
