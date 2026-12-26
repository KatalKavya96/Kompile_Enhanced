// Looks at the packages a change adds or updates. Two things use it:
//
//   node scripts/package-changes.mjs --base <commit>   the "packages" check in CI
//   scripts/auto-merge.mjs                             which updates may merge by themselves
//
// It refuses a version published less than 3 days ago, because a hijacked
// package is often caught and removed within days, and a lockfile that doesn't
// match npm's registry. Uses only Node, and never installs or runs a package.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MIN_AGE_DAYS = 3;
export const FOLDERS = ["client", "server"];
const DAY = 24 * 60 * 60 * 1000;
const REGISTRY = "https://registry.npmjs.org/";

// Listed as development tools, but they write the code that students' browsers
// run: Render builds the site with them. So they count as the live site.
const BUILD_TOOLS = ["vite", "@vitejs/plugin-react"];

const nameAt = (path, entry) => entry.name ?? path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
const packagesIn = (lock) => Object.entries(lock?.packages ?? {}).filter(([path, entry]) => path && !entry.link);

// Every package in `after` that `before` doesn't hold at the same place with the
// same content. `old` is what was there, if anything.
export function changedPackages(before, after) {
  const past = new Map(packagesIn(before));
  return packagesIn(after)
    .map(([path, entry]) => ({ path, name: nameAt(path, entry), version: entry.version, entry, old: past.get(path) }))
    .filter(({ entry, old }) => JSON.stringify(entry) !== JSON.stringify(old));
}

// Where Node would find `name` when the package at `from` asks for it.
function find(packages, from, name) {
  for (let dir = from; ; dir = dir.slice(0, Math.max(0, dir.lastIndexOf("/node_modules/")))) {
    const path = `${dir ? `${dir}/` : ""}node_modules/${name}`;
    if (packages[path]) return path;
    if (!dir) return null;
  }
}

export function buildToolPaths(lock) {
  const packages = lock?.packages ?? {};
  const seen = new Set();
  const queue = BUILD_TOOLS.map((name) => find(packages, "", name));
  while (queue.length) {
    const path = queue.pop();
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const { dependencies, optionalDependencies, peerDependencies } = packages[path];
    for (const name of Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies })) {
      queue.push(find(packages, path, name));
    }
  }
  return seen;
}

// "1.4.2" and "1.9.0" promise to work alike; "1" and "2" don't, nor do "0.4" and "0.5".
const promise = (version) => {
  const [major, minor, patch] = version.split(/[-+]/)[0].split(".");
  if (major !== "0") return major;
  return minor !== "0" ? `0.${minor}` : `0.0.${patch}`;
};

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Why a person has to decide on this update. Empty means it only touches tools
// that never run on the live site or while it is built.
export function reasonsToAsk(folder, before, after) {
  const reasons = [];
  // Everything in package.json except the list of development tools.
  const rest = ({ devDependencies: _, ...others }) => others;
  if (!same(rest(before.manifest), rest(after.manifest))) reasons.push(`${folder}/package.json changes more than development tools`);
  for (const [name, range] of Object.entries(after.manifest.devDependencies ?? {})) {
    if (!before.manifest.devDependencies?.[name]) reasons.push(`${name} is a new package (${range})`);
  }
  const building = folder === "client" ? new Set([...buildToolPaths(before.lock), ...buildToolPaths(after.lock)]) : new Set();
  const changes = changedPackages(before.lock, after.lock);
  const paths = new Set(packagesIn(after.lock).map(([path]) => path));
  const removed = packagesIn(before.lock).filter(([path]) => !paths.has(path));
  for (const [path, entry] of removed) {
    if (!entry.dev || building.has(path)) reasons.push(`${nameAt(path, entry)} is removed, and the live site uses it`);
  }
  for (const { path, name, version, entry, old } of changes) {
    if (!entry.dev || (old && !old.dev)) reasons.push(`${name} runs on the live site`);
    else if (building.has(path)) reasons.push(`${name} builds the live site`);
    // Render installs the client's development tools too, next to the site's
    // passwords, so a package that runs code when installed isn't harmless.
    else if (entry.hasInstallScript) reasons.push(`${name} runs code when it is installed`);
    // A command under a new name could take the place of one the build runs.
    else if (!same(entry.bin, old?.bin)) reasons.push(`${name} changes the commands it installs`);
    else if (old && old.version && promise(old.version) !== promise(version)) reasons.push(`${name} ${old.version} to ${version} can break things`);
  }
  return [...new Set(reasons)];
}

async function published(name, fetch) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(REGISTRY + encodeURIComponent(name), { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      throw new Error(`npm's registry answered ${res.status} for ${name}`);
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
    }
  }
}

// Compares each changed package with npm's own record of it. `wrong` is a
// lockfile that can't be trusted; `young` is a version that is too new so far.
export async function checkRegistry(changes, { fetch = globalThis.fetch, now = Date.now() } = {}) {
  const wrong = [];
  const young = [];
  const byName = Map.groupBy(changes, (change) => change.name);
  const names = [...byName.keys()];
  const work = async () => {
    for (let name = names.pop(); name; name = names.pop()) {
      const record = await published(name, fetch);
      for (const { version, entry } of new Map(byName.get(name).map((c) => [JSON.stringify([c.version, c.entry.resolved, c.entry.integrity]), c])).values()) {
        const label = `${name} ${version}`;
        // Bundled inside another package, which is checked itself.
        if (entry.inBundle && !entry.resolved) continue;
        const release = record?.versions?.[version];
        if (!release) wrong.push(`${label} isn't on npm`);
        else if (entry.resolved !== release.dist.tarball) wrong.push(`${label} is downloaded from another place than npm's: ${entry.resolved}`);
        else if (!entry.integrity || entry.integrity !== release.dist.integrity) wrong.push(`${label} has another fingerprint than npm's`);
        else if (Boolean(release.hasInstallScript) && !entry.hasInstallScript) wrong.push(`${label} runs code when it is installed, and the lockfile hides that`);
        else {
          const old = Date.parse(record.time?.[version]) + MIN_AGE_DAYS * DAY;
          if (!(old <= now)) young.push({ label, okFrom: Number.isNaN(old) ? null : new Date(old) });
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return { wrong: wrong.sort(), young: young.sort((a, b) => a.label.localeCompare(b.label)) };
}

export const youngText = ({ label, okFrom }) =>
  `${label} is less than ${MIN_AGE_DAYS} days old${okFrom ? `. It passes from ${okFrom.toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}`;

async function main() {
  const base = process.argv[process.argv.indexOf("--base") + 1];
  if (!/^[0-9a-f]{40}$/.test(base ?? "")) throw new Error("Usage: node scripts/package-changes.mjs --base <full commit id>");
  // The commit this change started from, so that updates merged since then
  // aren't counted as part of it.
  const start = execFileSync("git", ["merge-base", base, "HEAD"], { encoding: "utf8" }).trim();
  const changes = FOLDERS.flatMap((folder) => {
    const file = `${folder}/package-lock.json`;
    const before = JSON.parse(execFileSync("git", ["show", `${start}:${file}`], { encoding: "utf8", maxBuffer: 1 << 28 }));
    return changedPackages(before, JSON.parse(readFileSync(file, "utf8")));
  });
  const { wrong, young } = await checkRegistry(changes);
  // Waiting is the wrong choice when the old version has a known hole. Those
  // fixes come from Dependabot, and auto-merge.mjs still makes them wait unless
  // a person merges them.
  const fix = process.env.PR_AUTHOR === "dependabot[bot]";
  for (const text of wrong) console.log(`::error::${text}`);
  for (const item of young) console.log(`::${fix ? "warning" : "error"}::${youngText(item)}`);
  console.log(`${changes.length} changed packages: ${wrong.length} wrong, ${young.length} too new.`);
  if (young.length && !fix) {
    console.log("Choose an older version, or wait and run this check again. A hijacked package is often caught in its first days.");
  }
  if (wrong.length || (young.length && !fix)) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
