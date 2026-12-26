import { EventScore, HeldScore, MilestoneEvent } from "../models/milestone.models.js";
import { recordAudit } from "../utils/audit.js";

export const scorePercent = (score, maxScore) => Math.round((score / maxScore) * 10000) / 100;

// Gives a student the scores uploaded before they had an account. Call it only
// for someone who is signed in, because that proves the email is theirs. A
// score already on the account is newer than the held one, so it stays.
export async function applyHeldScores(user) {
  const held = await HeldScore.find({ email: user.email }).lean();
  if (!held.length) return;
  const events = await MilestoneEvent.find({ _id: { $in: held.map((h) => h.eventId) } }).lean();
  const eventOf = new Map(events.map((e) => [String(e._id), e]));

  for (const { _id, eventId, score, attendance = "present", enteredBy } of held) {
    const event = eventOf.get(String(eventId));
    if (!event) continue;
    const percent = scorePercent(score, event.maxScore);
    const { upsertedCount } = await EventScore.updateOne(
      { eventId, userId: user._id },
      { $setOnInsert: { score, percent, attendance, level: event.level, kind: event.kind, enteredBy } },
      { upsert: true },
    ).catch((err) => {
      if (err?.code === 11000) return { upsertedCount: 0 }; // another tab got there first
      throw err;
    });
    if (upsertedCount) {
      await recordAudit({
        actorType: "system",
        action: "milestone.score.apply",
        targetType: "user",
        targetId: user._id,
        after: { eventId, score, percent, attendance },
      });
    }
    await HeldScore.deleteOne({ _id });
  }
}
