import mongoose, { Schema } from "mongoose";

// A lease so that only one server instance runs a scheduled job at a time.
const jobLockSchema = new Schema({
  _id: { type: String },
  holder: { type: String, required: true },
  lockedUntil: { type: Date, required: true },
});

export const JobLock = mongoose.model("JobLock", jobLockSchema);

// Returns true when this caller now holds the lease for `ttlMs`.
export async function acquireJobLock(name, holder, ttlMs, now = new Date()) {
  try {
    const doc = await JobLock.findOneAndUpdate(
      { _id: name, lockedUntil: { $lte: now } },
      { $set: { holder, lockedUntil: new Date(now.getTime() + ttlMs) } },
      { upsert: true, returnDocument: "after" },
    );
    return doc?.holder === holder;
  } catch (err) {
    // A live lease exists, so the upsert collided with its _id.
    if (err?.code === 11000) return false;
    throw err;
  }
}

// Call it while a long job is still going, so the lease can be short.
export async function extendJobLock(name, holder, ttlMs) {
  await JobLock.updateOne({ _id: name, holder }, { $set: { lockedUntil: new Date(Date.now() + ttlMs) } });
}

export async function releaseJobLock(name, holder) {
  await JobLock.updateOne({ _id: name, holder }, { $set: { lockedUntil: new Date(0) } });
}
