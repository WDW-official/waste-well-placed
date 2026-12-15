import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { createSession } from "@/lib/auth";
import { CustomerCode } from "@/lib/customer-code";
import { connectDB } from "@/lib/db";
import { ensureSameOrigin, errorResponse, fail, ok } from "@/lib/http";
import { requireLoginConfiguration } from "@/lib/login-configuration";
import { User } from "@/lib/models";
import { sendEmail } from "@/lib/notifications";
import { deliverNotifications, notify } from "@/lib/operations/events";
import { rateLimit } from "@/lib/operations/rate-limit";
import {
  hashToken,
  newToken,
  requireCondition,
} from "@/lib/operations/security";

const email = z.string().trim().email().max(254).toLowerCase();
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), email }),
  z.object({
    action: z.literal("verify"),
    email,
    challenge: z.string().regex(/^[a-f0-9]{64}$/),
    code: z.string().regex(/^\d{6}$/, "Enter all six digits."),
    name: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(30).optional(),
    remember: z.boolean().default(false),
    register: z.boolean().default(false),
  }),
]);
const invalid =
  "This code is incorrect, expired or already used. Try again or request a new code.";
function digest(challenge: string, code: string) {
  return createHmac("sha256", process.env.SESSION_SECRET!)
    .update(`customer-code:${challenge}:${code}`)
    .digest("hex");
}

export async function POST(req: Request) {
  if (!ensureSameOrigin(req)) return fail("Invalid origin", 403);
  try {
    const data = input.parse(await req.json());
    requireLoginConfiguration();
    const db = await connectDB();
    const { email } = data;
    if (data.action === "send") {
      await rateLimit(req, "customer-code-send", 20, 900);
      await rateLimit(
        req,
        `customer-code:${hashToken(email)}`,
        5,
        900,
        "global",
      );
      const account = await User.findOne({ email })
        .select("sessionVersion")
        .lean();
      const challenge = newToken();
      const code = randomInt(1000000).toString().padStart(6, "0");
      const entry = await CustomerCode.create({
        challengeHash: hashToken(challenge),
        email,
        codeHash: digest(challenge, code),
        accountId: account?._id,
        sessionVersion: account?.sessionVersion ?? 0,
        expiresAt: new Date(Date.now() + 600000),
      });
      const sent = await sendEmail(
        email,
        "Your Waste Well Placed sign-in code",
        `<h2 style="color:#005044">Waste Well Placed</h2><p>Enter this code in the window where you requested it.</p><p style="font-size:28px;letter-spacing:4px"><strong>${code}</strong></p><p>It expires in 10 minutes and works once. Never share this code. If you didn’t request it, ignore this email.</p>`,
      ).catch(() => false);
      if (!sent) {
        await CustomerCode.deleteOne({ _id: entry._id });
        return fail(
          "We couldn’t send a code. Try again later or sign in with your password.",
          503,
        );
      }
      return ok({ challenge });
    }

    await rateLimit(req, "customer-code-verify", 40, 900);
    // Count every guess atomically, including simultaneous requests and failed attempts.
    const entry = await CustomerCode.findOneAndUpdate(
      {
        challengeHash: hashToken(data.challenge),
        email,
        expiresAt: { $gt: new Date() },
        attemptsLeft: { $gt: 0 },
      },
      { $inc: { attemptsLeft: -1 } },
    ).lean();
    if (
      !entry ||
      !timingSafeEqual(
        Buffer.from(entry.codeHash),
        Buffer.from(digest(data.challenge, data.code)),
      )
    )
      return fail(invalid, 422);

    const setup = newToken();
    const result = await db.connection.transaction(async (session) => {
      const consumed = await CustomerCode.deleteOne(
        { _id: entry._id, expiresAt: { $gt: new Date() } },
        { session },
      );
      requireCondition(consumed.deletedCount === 1, invalid);
      const account = await User.findOne({ email }).session(session);
      requireCondition(
        String(account?._id) === String(entry.accountId) &&
          (account?.sessionVersion ?? 0) === entry.sessionVersion,
        "The account has changed. Request a new code.",
        409,
      );
      if (account) {
        requireCondition(
          account.role === "customer",
          "Use your account password or the sign-in page for your role.",
          403,
        );
        return { user: account };
      }
      requireCondition(
        data.register,
        "No customer account is linked to this address. Create an account to continue.",
        409,
      );
      requireCondition(
        data.name &&
          data.name.length >= 2 &&
          data.phone &&
          data.phone.replace(/\D/g, "").length >= 8,
        "Enter your full name and phone number to create your account.",
      );
      const [user] = await User.create(
        [
          {
            email,
            name: data.name,
            phone: data.phone,
            role: "customer",
            passwordHash: await bcrypt.hash(newToken(), 12),
            resetTokenHash: hashToken(setup),
            resetTokenExpiresAt: new Date(Date.now() + 3600000),
          },
        ],
        { session },
      );
      const key = `customer:${user.id}:welcome`;
      // Email only. Never expose the password setup link in account notifications.
      await notify(
        {
          key,
          event: "customer_welcome",
          email,
          reference: String(user.id),
          subject: "Welcome to Waste Well Placed",
          message: `Your customer account is ready. Your sign-in email is ${email}. You can use an email code or choose a password with this single-use link within one hour.`,
          href: `/reset-password?token=${setup}`,
        },
        session,
      );
      return { user, key };
    });
    const { user } = result;
    await createSession({
      id: String(user._id),
      role: user.role,
      remember: data.remember,
      sessionVersion: user.sessionVersion ?? 0,
    });
    if (result.key) await deliverNotifications(1, result.key).catch(() => 0);
    return ok({
      user: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000)
      return fail("The account has changed. Request a new code.", 409);
    return errorResponse(error);
  }
}
