import { User } from "../../src/models/user.model.js";
import { AuthSession } from "../../src/models/auth.model.js";
import { ROLES, USER_STATUSES } from "../../src/constants/roles.constants.js";
import { hashToken, getRefreshExpiryDate } from "../../src/utils/generateToken.js";

let userSeq = 0;

/**
 * Creates a user in MongoDB with a valid AuthSession and signed auth cookies.
 */
export const createAuthenticatedUser = async ({
  role = ROLES.STUDENT,
  email,
  username,
  fullName,
  password = "Password123!",
  isEmailVerified = true,
  status = USER_STATUSES.ACTIVE,
  extra = {},
} = {}) => {
  userSeq += 1;
  const suffix = `${Date.now()}_${userSeq}`;
  const finalEmail = email || `${role.toLowerCase()}_${suffix}@qurix.test`;
  const finalUsername = username || `${role.toLowerCase()}_${userSeq}`;

  const user = await User.create({
    fullName: fullName || `Test ${role} ${userSeq}`,
    username: finalUsername,
    email: finalEmail,
    passwordHash: password,
    role,
    status,
    isEmailVerified,
    ...extra,
  });

  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  const session = await AuthSession.create({
    userId: user._id,
    refreshTokenHash: hashToken(refreshToken),
    platform: "WEB",
    ipAddress: "127.0.0.1",
    userAgent: "vitest-agent",
    expiresAt: getRefreshExpiryDate(30),
  });

  const cookieHeader = `accessToken=${accessToken}; refreshToken=${refreshToken}`;

  return {
    user,
    session,
    accessToken,
    refreshToken,
    cookieHeader,
    authHeader: `Bearer ${accessToken}`,
  };
};
