// Loaded into the server under test: only this computer can be reached, so a run
// never calls LeetCode, and shows that the site works while LeetCode is down.
import dns from "node:dns";

const { lookup } = dns;
dns.lookup = (host, options, done = options) =>
  host === "localhost" ? lookup(host, options, done) : done(Object.assign(new Error(`${host} is blocked in tests`), { code: "ENOTFOUND" }));
