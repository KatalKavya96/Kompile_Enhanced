// Grant or remove the admin role. Roles can't be set through the API.
//   node src/scripts/set-role.js someone@nst.rishihood.edu.in admin
//   node src/scripts/set-role.js someone@nst.rishihood.edu.in student
import "dotenv/config";
import mongoose from "mongoose";
import { User } from "../models/user.models.js";
import { recordAudit } from "../utils/audit.js";

const [email, role] = process.argv.slice(2);
if (!email || !["admin", "student"].includes(role)) {
  console.error("Usage: node src/scripts/set-role.js <email> <admin|student>");
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URL);
const user = await User.findOne({ email: email.toLowerCase() });
if (!user) {
  console.log(`No user with email ${email}`);
} else if (user.role === role) {
  console.log(`${email} is already ${role}`);
} else {
  const before = user.role;
  await User.updateOne({ _id: user._id }, { $set: { role } });
  await recordAudit({
    actorType: "script",
    action: "role.change",
    targetType: "user",
    targetId: user._id,
    before: { role: before },
    after: { role },
  });
  console.log(`Set ${email} to ${role}`);
}
await mongoose.disconnect();
