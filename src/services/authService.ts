import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { UserRole } from "@prisma/client";
import { prisma } from "../prisma/client";
import { AppError } from "../utils/errors";
import { signToken } from "../utils/jwt";
import { sanitizeUser } from "../utils/sanitize";

const adminAvatarPresets = new Set([
  "admin-guardian",
  "admin-orbit",
  "admin-captain",
  "admin-crystal",
]);

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new AppError(401, "Invalid credentials");
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);

  if (!passwordMatches) {
    throw new AppError(401, "Invalid credentials");
  }

  const token = signToken({
    sub: user.id,
    role: user.role,
    email: user.email,
  });

  return {
    token,
    user: sanitizeUser(user),
  };
}

/**
 * Accounts that were never authorized (RESTRICTED) may have been created by
 * someone else using this e-mail. Before the HUB grants access to one, every
 * credential the creator could know is replaced and their sessions are ended.
 */
async function untrustedAccountReset() {
  return {
    passwordHash: await bcrypt.hash(randomBytes(32).toString("base64url"), 12),
    mustChangePassword: false,
    mfaSecret: null,
    mfaEnabled: false,
    avatarUrl: null,
    avatarPreset: null,
    sessionsValidAfter: new Date(),
  };
}

export async function hubProvision(name: string, email: string, requestedRole: "ADMIN" | "USER") {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  const role =
    requestedRole === "ADMIN" || existingUser?.role === UserRole.ADMIN
      ? UserRole.ADMIN
      : UserRole.USER;
  const untrusted = existingUser?.role === UserRole.RESTRICTED;
  const resetData = untrusted ? await untrustedAccountReset() : {};

  const user = existingUser
    ? await prisma.$transaction(async (tx) => {
        if (untrusted) {
          await tx.passwordResetToken.deleteMany({ where: { userId: existingUser.id } });
          await tx.profilePhoto.deleteMany({ where: { userId: existingUser.id } });
        }
        return tx.user.update({
          where: { id: existingUser.id },
          data: {
            name: name.trim(),
            role,
            ...resetData,
            ...(role === UserRole.ADMIN ? { totalAccess: true, canManagePermissions: true } : {}),
          },
        });
      })
    : await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          passwordHash: await bcrypt.hash(randomBytes(32).toString("base64url"), 12),
          role,
          allowedDepartments: [],
          totalAccess: role === UserRole.ADMIN,
          canManagePermissions: role === UserRole.ADMIN,
        },
      });

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  return { token, user: sanitizeUser(user) };
}

export async function hubExistingAccount(email: string) {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });
  // A RESTRICTED account was never authorized: it must go through approval
  // (hubProvision), never be linked straight to a HUB user by e-mail.
  if (!user || user.role === UserRole.RESTRICTED) {
    throw new AppError(404, "Maker Wallet account not found");
  }

  const token = signToken({ sub: user.id, role: user.role, email: user.email });
  return { token, user: sanitizeUser(user) };
}

export async function changePassword(userId: string, password: string) {
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: false,
    },
  });

  await prisma.passwordResetToken.deleteMany({
    where: {
      userId,
      usedAt: null,
    },
  });

  return sanitizeUser(user);
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  return sanitizeUser(user);
}

export async function updateProfile(
  userId: string,
  data: { name?: string; avatarPreset?: string | null },
) {
  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  if (!currentUser) {
    throw new AppError(404, "User not found");
  }

  if (
    data.avatarPreset &&
    adminAvatarPresets.has(data.avatarPreset) &&
    currentUser.role !== UserRole.ADMIN
  ) {
    throw new AppError(403, "Este avatar é exclusivo para administradores");
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      name: data.name,
      avatarPreset: data.avatarPreset,
      ...(data.avatarPreset ? { avatarUrl: null } : {}),
    },
  });

  return sanitizeUser(user);
}

export async function updateProfilePhoto(userId: string, avatarUrl: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl, avatarPreset: null },
  });

  return sanitizeUser(user);
}

export async function removeProfilePhoto(userId: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: null },
  });

  return sanitizeUser(user);
}
