// Refuses to commit or push private files. This repository is public, and git
// keeps every old version, so a file deleted later can still be read.
//
//   node scripts/private-files.mjs --install         switch it on (npm install does this)
//   node scripts/private-files.mjs --staged          what the next commit would add
//   node scripts/private-files.mjs --push [remote]   what a push would send (refs on stdin)
//   node scripts/private-files.mjs --range A..B      every commit in a range
//   node scripts/private-files.mjs --all             every tracked file
//
// It uses only Node, so it works before `npm install`. Messages name the file,
// the line and the reason but never the private text: CI logs are public too.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Files that look private but belong here. Their contents are still checked.
const ALLOWED = [
  /^server\/\.env\.example$/,
  /^server\/src\/seeders\/data\/company-sheets\/\w+_Thirty_Days\.csv$/,
];
const MEDIA_FOLDERS = /^client\/(public|src\/assets|Assets)\//;

const NAMES = [
  [/(^|\/)(\.env(\..*)?|[^/]*\.env|env(\.txt)?)$/i, "an environment file, which holds passwords and keys"],
  [/(^|\/)(client_secret|service[-_ ]?account|credentials?|secrets?)[^/]*\.(json|ya?ml|txt)$/i, "a credentials file"],
  [/\.(pem|key|p12|pfx|jks|keystore|ppk)$|(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/i, "a private key"],
  [/\.(xls[xmb]?|xlt[xm]?|csv|tsv|ods|numbers|gsheet)$/i, "a spreadsheet, the format of marks, student lists and the Excel report"],
  [/(^|\/)(\.demo-db|dumps?|backups?|mongodump)\//i, "part of a database or a backup"],
  [/\.(bak|backup|dump|bson|archive|sql|sqlite3?|db|rdb|wt)(\.\w+)?$/i, "a backup or a database file"],
  [/\.(zip|gz|tgz|bz2|xz|7z|rar|tar|zst)$/i, "an archive, which can hide private files"],
  [/(^|\/)[^/]*(backup|mongodump|mongoexport)[^/]*\.(json|txt|js|ndjson|jsonl|md)$/i, "a backup"],
  [/(^|\/)lcc-dsa-(report|progress)[^/]*$/i, "a file downloaded from the admin pages"],
  [/(^|\/)[^/]*(marks|scores|results|attendance|roster|enrol|student[-_ ]?list)[^/]*\.(json|txt|html?|xml|ndjson|jsonl|log)$/i, "a file of student data, by its name"],
  [/\.(pdf|docx?|pptx?|rtf|odt|pages|eml|mbox|har)$/i, "a document, which can hold student data the check can't read"],
  [/(^|\/)(screen ?shot|screen recording|img_\d|whatsapp)[^/]*$/i, "a screenshot or a photo, which can show student data"],
];

const starts = (...bytes) => (buffer) => buffer.subarray(0, bytes.length).equals(Buffer.from(bytes));
const at = (offset, text) => (buffer) => buffer.toString("latin1", offset, offset + text.length) === text;
const PRIVATE_BINARY = [
  [at(0, "PK\x03\x04"), "an Excel, Word or zip file under another name"],
  [starts(0xd0, 0xcf, 0x11, 0xe0), "an old Excel or Word file under another name"],
  [at(0, "%PDF"), "a PDF under another name"],
  [at(0, "SQLite format 3"), "a database file"],
  [starts(0x6d, 0xe2, 0x99, 0x81), "a MongoDB backup"],
  [starts(0x1f, 0x8b), "a compressed file, which can hide private files"],
];
const MEDIA = [
  starts(0x89, 0x50, 0x4e, 0x47), starts(0xff, 0xd8, 0xff), at(0, "GIF8"), at(8, "WEBP"),
  at(4, "ftyp"), starts(0x1a, 0x45, 0xdf, 0xa3), starts(0, 0, 1, 0),
];
const FONT = [at(0, "wOFF"), at(0, "wOF2"), at(0, "OTTO"), starts(0, 1, 0, 0)];

const PLACEHOLDER = /replace|your|example|change|placeholder|dummy|sample|fake|test|demo|local|xxx|\.\.\.|[<>{}$*]/i;

// Each pattern is tried on every line. Repeats are bounded where they can be, so
// long lines (SVG paths, bundled code) stay quick. `unless` clears a match that is made up.
const LINES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY/, "a private key"],
  [/mongodb(?:\+srv)?:\/\/[^\s:/@"'`]+:([^\s@"'`]+)@/i, "a database address with its password", (m) => /^(<.*>|\$\{.*\}|pass(word)?|x+|\*+)$/i.test(m[1])],
  [/GOCSPX-[\w-]{10,}/, "a Google client secret"],
  [/\bAIza[\w-]{30,}/, "a Google API key"],
  [/\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{10,}/, "a Resend key"],
  [/\brnd_[A-Za-z0-9]{16,}|api\.render\.com\/deploy\/srv-[\w-]+\?key=/, "a Render key or deploy address"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}/, "a GitHub token"],
  [/\bsk-[\w-]{24,}/, "an API key"],
  [/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/, "a sign-in token"],
  [/\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/, "a password hash from the database"],
  [
    /(?:secret|api_?key|password|passwd|(?:access|refresh|auth)_?token)\w*["']?\s*[:=]\s*["'`]?([A-Za-z0-9+/_.=-]{16,})/i,
    "a secret written into the file",
    (m) => PLACEHOLDER.test(m[1]) || !/\d/.test(m[1]) || !/[A-Za-z]/.test(m[1]),
  ],
  [/docs\.google\.com\/(?:spreadsheets|document|forms)\/(?:u\/\d+\/)?d\/(?:e\/)?[\w-]{25,}/, "a link to a Google sheet, doc or form"],
  // Real college addresses carry a year or roll number; made-up ones here don't.
  [/\d[a-z_.%+-]{0,40}@(?:\w{1,20}\.)?rishihood\.edu\.in/i, "a student's college email"],
  // Made-up enrollment numbers in tests start with 9999.
  [/(?<![\w.])2[2-9]\d{8}(?:\.0)?(?![\w-])/, "an enrollment number"],
  [/[\w%+-]@(?:gmail|googlemail|outlook|hotmail|yahoo|icloud|proton(?:mail)?)\.\w+["']?\s*[,;\t|]\s*(?:[^,;\t|]*[,;\t|]\s*){0,6}["']?\d+(?:\.\d+)?\s*%?["']?\s*(?:[,;\t|]|$)/i, "a person's email next to a number, like a row of marks"],
];

const PERSONAL_EMAIL = /[\w.%+-]{1,64}@(?:gmail|googlemail|outlook|hotmail|yahoo|icloud|proton(?:mail)?)\.\w+/gi;
const PERSON = /^["'\s]*(full ?name|name|student( name)?|e-?mail( address)?|enrol\w*( (no|number|id))?\.?|roll( no| number)?\.?|username)["'\s]*$/i;
const MARK = /\b(marks?|scores?|attendance|percent(age)?|total|m[1-5]|oa ?\d?)\b/i;
const MARKED_PERSON = /\{[^{}]*?["']?(?:full_?name|name|student|email|enrol\w*|username)["']?\s*:\s*["'][^"'{}]+["'][^{}]*?["']?(?:marks?|scores?|attendance)["']?\s*:\s*["']?[\d.]+|\{[^{}]*?["']?(?:marks?|scores?)["']?\s*:\s*["']?[\d.]+[^{}]*?["']?(?:full_?name|name|student|email|enrol\w*|username)["']?\s*:\s*["'][^"'{}]+["']/gi;

// A pasted table: a heading with a person and a mark, then rows of numbers.
const tableLine = (lines) => {
  for (const separator of [",", "\t", "|", ";"]) {
    for (let i = 0; i < lines.length - 3; i++) {
      if (!lines[i].includes(separator)) continue;
      const cells = lines[i].split(separator);
      if (!cells.some((cell) => PERSON.test(cell)) || !cells.some((cell) => cell.length < 40 && MARK.test(cell))) continue;
      const rows = lines.slice(i + 1, i + 6).filter((line) => {
        const values = line.split(separator);
        return values.length === cells.length && values.some((value) => /^["'\s]*\d+(\.\d+)?\s*%?["'\s]*$/.test(value));
      });
      if (rows.length >= 3) return i + 1;
    }
  }
  return 0;
};

const decode = (buffer) => {
  if (starts(0xff, 0xfe)(buffer)) return buffer.toString("utf16le");
  if (starts(0xfe, 0xff)(buffer)) return Buffer.from(buffer.subarray(0, buffer.length & ~1)).swap16().toString("utf16le");
  return buffer.includes(0) ? null : buffer.toString("utf8");
};

/** Why this file is private: [{ line?, reason }], empty when it isn't. */
export function inspect(path, buffer) {
  const problems = [];
  const allowed = ALLOWED.some((pattern) => pattern.test(path));
  const named = !allowed && NAMES.find(([pattern]) => pattern.test(path));
  if (named) return [{ reason: named[1] }];

  const binary = PRIVATE_BINARY.find(([matches]) => matches(buffer));
  if (binary) return [{ reason: binary[1] }];
  if (MEDIA.some((matches) => matches(buffer))) {
    if (!MEDIA_FOLDERS.test(path)) return [{ reason: "an image or video outside the site's picture folders, so it may be a screenshot" }];
    // macOS writes this word into the screenshots it takes.
    if (buffer.toString("latin1", 0, 65536).includes("Screenshot")) return [{ reason: "a screenshot, which can show student data" }];
    return [];
  }
  if (FONT.some((matches) => matches(buffer))) return [];
  const text = decode(buffer);
  if (text === null) return [{ reason: "a kind of file the check can't look inside" }];

  const lines = text.split(/\r\n|\n|\r/);
  for (const [pattern, reason, unless] of LINES) {
    const every = new RegExp(pattern.source, `${pattern.flags}g`);
    const line = lines.findIndex((value) => [...value.matchAll(every)].some((match) => !unless?.(match))) + 1;
    if (line) problems.push({ line, reason });
  }
  const table = tableLine(lines);
  if (table) problems.push({ line: table, reason: "a table of people and marks" });
  // Tests make up a few students, so they get more room; real emails and
  // enrollment numbers are still caught there one by one.
  if ((text.match(MARKED_PERSON) ?? []).length >= (/(^|\/)tests?\//.test(path) ? 25 : 5)) problems.push({ reason: "a list of people and marks" });
  if (new Set(text.toLowerCase().match(PERSONAL_EMAIL)).size >= 5) problems.push({ reason: "a list of people's emails" });
  if ((text.match(/"\$oid"/g) ?? []).length >= 3) problems.push({ reason: "records exported from the database" });
  return problems;
}

// Reads many files in one git process: starting one for each is slow.
const readBlobs = (shas) => {
  const blobs = new Map();
  if (!shas.length) return blobs;
  const output = git(["cat-file", "--batch"], { input: `${shas.join("\n")}\n` });
  let offset = 0;
  for (const sha of shas) {
    const end = output.indexOf(10, offset);
    const [, type, size] = output.toString("utf8", offset, end).split(" ");
    if (type !== "blob") throw new Error(`git couldn't read ${sha}`);
    blobs.set(sha, output.subarray(end + 1, end + 1 + Number(size)));
    offset = end + 1 + Number(size) + 1;
  }
  return blobs;
};

const git = (args, options) => execFileSync("git", args, { maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"], ...options });
const words = (buffer) => buffer.toString().split(/\s+/).filter(Boolean);

// ":oldmode newmode oldsha newsha status" and the path, each ended by a NUL.
const parseRaw = (buffer, commit) => {
  const parts = buffer.toString().split("\0");
  const files = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [, mode, , sha] = parts[i].split(" ");
    if (mode !== "160000") files.push({ path: parts[i + 1], sha, commit });
  }
  return files;
};
const RAW = ["--raw", "-z", "--no-abbrev", "--no-renames", "--diff-filter=ACMRT"];

const stagedFiles = () => parseRaw(git(["diff", "--cached", ...RAW]));
const trackedFiles = () => git(["ls-files", "-s", "-z"]).toString().split("\0").filter(Boolean).map((entry) => {
  const [meta, path] = [entry.slice(0, entry.indexOf("\t")), entry.slice(entry.indexOf("\t") + 1)];
  const [mode, sha] = meta.split(" ");
  return { mode, sha, path };
}).filter(({ mode }) => mode !== "160000");
const committedFiles = (revisions) => {
  const seen = new Map();
  for (const commit of words(git(["rev-list", ...revisions]))) {
    for (const file of parseRaw(git(["diff-tree", "-r", "-m", "--root", "--no-commit-id", ...RAW, commit]), commit)) {
      seen.set(`${file.sha} ${file.path}`, file);
    }
  }
  return [...seen.values()];
};
const pushedFiles = (remote) => {
  const known = remote && words(git(["for-each-ref", `refs/remotes/${remote}/`])).length ? `--remotes=${remote}` : "--remotes";
  return readFileSync(0, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    const sha = line.split(" ")[1];
    return /^0+$/.test(sha) ? [] : committedFiles([sha, "--not", known]);
  });
};

function check(files, action) {
  const blobs = readBlobs([...new Set(files.map(({ sha }) => sha))]);
  const blocked = files
    .map((file) => ({ ...file, problems: inspect(file.path, blobs.get(file.sha)) }))
    .filter(({ problems }) => problems.length);
  if (!blocked.length) {
    const media = action === "Commit" ? files.filter(({ path }) => MEDIA_FOLDERS.test(path) && /\.(png|jpe?g|webp|gif|avif|mp4|webm|mov)$/i.test(path)) : [];
    if (media.length) console.error(`Please look at these yourself, the check can't read pictures. No real student may appear in them:\n${media.map(({ path }) => `  ${JSON.stringify(path)}`).join("\n")}`);
    return 0;
  }

  console.error(`\n${action} stopped: private files found. This repository is public.\n`);
  for (const { path, commit, problems } of blocked) {
    for (const { line, reason } of problems) {
      console.error(`  ${JSON.stringify(path)}${line ? ` line ${line}` : ""}${commit ? ` (commit ${commit.slice(0, 7)})` : ""}\n    ${reason}`);
    }
  }
  if (action === "Commit") {
    console.error("\nNothing was committed. Take a file out of the commit (it stays on your computer) with:\n  git restore --staged \"<file>\"");
    console.error("Or remove the private lines, then git add the file again.");
  } else if (action === "Push") {
    console.error("\nNothing was sent to GitHub. Deleting the file in a new commit is not enough, because the old commit would still be sent.");
    console.error("Undo the commits that contain it (your files stay as they are), then commit again without it:\n  git reset --soft \"<the commit before it>\"");
  } else {
    console.error("\nIf this is already on GitHub, treat it as seen: change any password or key in it, and remove it from the history.");
  }
  console.error("If a file is safe and belongs here, add it to ALLOWED in scripts/private-files.mjs.\n");
  return 1;
}

// The hook runs the branch's own copy of this file, or the copy saved beside
// the hook on branches that are older than the check.
const MARKER = "# LCC DSA private files check";
const hook = (name, args) => `#!/bin/sh
${MARKER}. Installed by scripts/private-files.mjs.
here=$(dirname "$0")
input=""
${name === "pre-push" ? 'input=$(cat)\n' : ""}if [ -x "$here/${name}.before-lcc" ]; then
  printf '%s\\n' "$input" | "$here/${name}.before-lcc" "$@" || exit 1
fi
# Editors started from the Dock may not know where Node is.
if ! command -v node >/dev/null 2>&1; then
  for dir in /opt/homebrew/bin /usr/local/bin "$HOME/.volta/bin" "$HOME"/.nvm/versions/node/*/bin; do
    [ -x "$dir/node" ] && PATH="$dir:$PATH"
  done
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Stopped: the private files check needs Node, and Node wasn't found. Commit from the terminal instead." >&2
  exit 1
fi
script=scripts/private-files.mjs
[ -f "$script" ] || script="$here/private-files.mjs"
printf '%s\\n' "$input" | node "$script" ${args}
`;

function install() {
  if (process.env.CI || process.env.RENDER) return;
  const source = fileURLToPath(import.meta.url);
  const cwd = resolve(source, "../..");
  try {
    // Skips a copy without git, and one sitting inside some other repository.
    if (!existsSync(join(cwd, ".git"))) return;
    const folder = resolve(cwd, git(["rev-parse", "--git-path", "hooks"], { cwd }).toString().trim());
    const common = resolve(cwd, git(["rev-parse", "--git-common-dir"], { cwd }).toString().trim());
    const inside = relative(common, folder);
    if (inside.startsWith("..") || isAbsolute(inside)) throw new Error(`this computer keeps its git hooks in ${folder}, shared with other projects`);
    git(["init", "-q"], { cwd }); // makes the hooks folder if it is missing
    if (!existsSync(folder)) throw new Error("there is no hooks folder");
    copyFileSync(source, join(folder, "private-files.mjs"));
    for (const [name, args] of [["pre-commit", "--staged"], ["pre-push", '--push "$1"']]) {
      const file = join(folder, name);
      if (existsSync(file) && !readFileSync(file, "utf8").includes(MARKER)) renameSync(file, `${file}.before-lcc`);
      writeFileSync(file, hook(name, args));
      chmodSync(file, 0o755);
    }
    console.log("Private files check is on for this copy of the repository.");
  } catch (error) {
    console.warn(`WARNING: the private files check is NOT on: ${error.message}`);
  }
}

if (process.argv[1] && basename(process.argv[1]) === "private-files.mjs") {
  const [mode, value] = process.argv.slice(2);
  if (mode === "--install") install();
  else if (mode === "--staged") process.exitCode = check(stagedFiles(), "Commit");
  else if (mode === "--push") process.exitCode = check(pushedFiles(value), "Push");
  else if (mode === "--range" && value) process.exitCode = check(committedFiles([value]), "Check");
  else if (mode === "--all") process.exitCode = check(trackedFiles(), "Check");
  else {
    console.error("Use --install, --staged, --push, --range A..B or --all.");
    process.exitCode = 2;
  }
}
