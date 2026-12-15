import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
const COOKIE = "wwp_session";
const day = 60 * 60 * 24;
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32)
    throw new Error("SESSION_SECRET must contain at least 32 characters");
  return new TextEncoder().encode(s);
};
export async function createSession(user: {
  id: string;
  role: string;
  applicationOnly?: boolean;
  remember?: boolean;
  sessionVersion?: number;
}) {
  await connectDB();
  const account = await User.findById(user.id).select("sessionVersion").lean();
  if (
    !account ||
    (user.sessionVersion !== undefined &&
      user.sessionVersion !== (account.sessionVersion ?? 0))
  )
    throw Object.assign(new Error("Sign in again to continue."), {
      status: 401,
    });
  const lifetime =
    user.role === "customer" && user.remember !== undefined
      ? user.remember
        ? 30 * day
        : 12 * 3600
      : 7 * day;
  const jwt = await new SignJWT({
    sessionVersion: account?.sessionVersion ?? 0,
    role: user.role,
    ...(user.applicationOnly ? { applicationOnly: true } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + lifetime)
    .sign(secret());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(user.role === "customer" && user.remember === false
      ? {}
      : { maxAge: lifetime }),
  });
}
export async function getSession() {
  try {
    const jwt = (await cookies()).get(COOKIE)?.value;
    if (!jwt) return null;
    const { payload } = await jwtVerify(jwt, secret());
    if (!payload.sub) return null;
    await connectDB();
    const user = await User.findById(payload.sub)
      .select(
        "_id name email phone role organizationId driverPasswordPending sessionVersion",
      )
      .lean();
    if (!user || (payload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0))
      return null;
    // Approval password setup invalidates every pre-approval application session.
    if (payload.applicationOnly === true && !user.driverPasswordPending)
      return null;
    return {
      id: String(user._id),
      name: user.name as string,
      email: user.email as string,
      phone: user.phone ?? "",
      role: user.role as string,
      driverPasswordPending: user.driverPasswordPending === true,
      organizationId: user.organizationId ? String(user.organizationId) : null,
    };
  } catch {
    return null;
  }
}
export async function logout() {
  (await cookies()).delete(COOKIE);
}
export function isStaff(role: string) {
  return ["admin", "superadmin", "dispatcher"].includes(role);
}
