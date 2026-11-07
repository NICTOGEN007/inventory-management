import {
  SessionModel,
  UserModel,
  env,
  hashPassword,
  logger,
  verifyPassword
} from "./chunk-ZBLRYGIF.js";

// src/modules/users/service.ts
import { isValidObjectId as isValidObjectId2 } from "mongoose";

// src/utils/app-error.ts
var AppError = class _AppError extends Error {
  constructor(statusCode, message, code = "ERROR", details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.name = "AppError";
  }
  statusCode;
  code;
  details;
  static badRequest(message, details) {
    return new _AppError(400, message, "BAD_REQUEST", details);
  }
  static unauthorized(message = "Authentication required") {
    return new _AppError(401, message, "UNAUTHORIZED");
  }
  static forbidden(message = "You do not have permission to do this") {
    return new _AppError(403, message, "FORBIDDEN");
  }
  static notFound(message = "Resource not found") {
    return new _AppError(404, message, "NOT_FOUND");
  }
  static conflict(message) {
    return new _AppError(409, message, "CONFLICT");
  }
};

// src/utils/query.ts
import { isValidObjectId, Types } from "mongoose";
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function containsPattern(value) {
  return new RegExp(escapeRegex(value.trim()), "i");
}
function toObjectId(id, notFoundMessage = "Not found") {
  if (!isValidObjectId(id) || !/^[a-f0-9]{24}$/i.test(id)) throw AppError.notFound(notFoundMessage);
  return new Types.ObjectId(id);
}
var iso = (date) => date.toISOString();
function idParam(req) {
  return String(req.params.id);
}

// src/modules/auth/service.ts
import { randomUUID } from "crypto";

// src/modules/users/dto.ts
function toUserDto(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive ?? true,
    ...user.lastLoginAt && { lastLoginAt: user.lastLoginAt.toISOString() },
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString()
  };
}

// src/modules/auth/tokens.ts
import { createHash, randomBytes } from "crypto";
import { errors as joseErrors, jwtVerify, SignJWT } from "jose";
var ISSUER = "stocksmart-api";
var AUDIENCE = "stocksmart-web";
var secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
async function signAccessToken({ userId, role }, ttlSeconds = env.ACCESS_TOKEN_TTL_SECONDS) {
  return new SignJWT({ role }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setSubject(userId).setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1e3) + ttlSeconds).sign(secret);
}
async function verifyAccessToken(token) {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"]
    });
    if (typeof payload.sub !== "string") throw new Error("Missing subject");
    return { userId: payload.sub, role: payload.role };
  } catch (err) {
    if (err instanceof joseErrors.JWTExpired) {
      throw new AppError(401, "Your session has expired", "TOKEN_EXPIRED");
    }
    throw new AppError(401, "Invalid access token", "TOKEN_INVALID");
  }
}
function generateRefreshToken() {
  return randomBytes(32).toString("base64url");
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

// src/modules/auth/service.ts
var ROTATION_GRACE_MS = 1e4;
var dummyHash;
var getDummyHash = () => dummyHash ??= hashPassword(randomUUID());
async function issueTokens(user, family, client) {
  const refreshToken = generateRefreshToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 864e5);
  await SessionModel.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: refreshExpiresAt,
    ip: client.ip,
    userAgent: client.userAgent?.slice(0, 300)
  });
  return {
    accessToken: await signAccessToken({ userId: String(user._id), role: user.role }),
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    user: toUserDto(user),
    refreshToken,
    refreshExpiresAt,
    family
  };
}
async function login(input, client) {
  const user = await UserModel.findOne({ email: input.email }).select("+passwordHash");
  const valid = await verifyPassword(input.password, user?.passwordHash ?? await getDummyHash());
  if (!user || !valid) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (!user.isActive) {
    throw new AppError(
      403,
      "Your account has been deactivated. Contact an administrator.",
      "ACCOUNT_INACTIVE"
    );
  }
  user.lastLoginAt = /* @__PURE__ */ new Date();
  await user.save();
  return issueTokens(user, randomUUID(), client);
}
async function refresh(refreshToken, client) {
  if (!refreshToken) throw new AppError(401, "Not signed in", "REFRESH_MISSING");
  const tokenHash = hashToken(refreshToken);
  const now = /* @__PURE__ */ new Date();
  const session = await SessionModel.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now, revokedReason: "rotated" } }
  );
  if (!session) {
    const existing = await SessionModel.findOne({ tokenHash }).lean();
    if (!existing || existing.expiresAt <= now) {
      throw new AppError(401, "Your session has expired. Please sign in again.", "REFRESH_INVALID");
    }
    if (existing.revokedReason === "rotated") {
      if (now.getTime() - existing.revokedAt.getTime() < ROTATION_GRACE_MS) {
        throw new AppError(401, "Session was just refreshed elsewhere; retry", "REFRESH_RACE");
      }
      await revokeFamily(existing.family, "reuse");
      logger.warn(
        { userId: String(existing.user), family: existing.family },
        "Refresh token reuse detected"
      );
      throw new AppError(
        401,
        "Your session was ended for security reasons. Please sign in again.",
        "REFRESH_REUSED"
      );
    }
    throw new AppError(401, "Your session has ended. Please sign in again.", "REFRESH_INVALID");
  }
  const user = await UserModel.findById(session.user).lean();
  if (!user || !user.isActive) {
    await revokeFamily(session.family, "admin");
    throw new AppError(401, "Your account is no longer active", "ACCOUNT_INACTIVE");
  }
  return issueTokens(user, session.family, client);
}
async function logout(refreshToken) {
  if (!refreshToken) return;
  await SessionModel.updateOne(
    { tokenHash: hashToken(refreshToken), revokedAt: null },
    { $set: { revokedAt: /* @__PURE__ */ new Date(), revokedReason: "logout" } }
  );
}
async function revokeFamily(family, reason) {
  await SessionModel.updateMany(
    { family, revokedAt: null },
    { $set: { revokedAt: /* @__PURE__ */ new Date(), revokedReason: reason } }
  );
}
async function revokeUserSessions(userId, reason, keepFamily) {
  const result = await SessionModel.updateMany(
    { user: userId, revokedAt: null, ...keepFamily && { family: { $ne: keepFamily } } },
    { $set: { revokedAt: /* @__PURE__ */ new Date(), revokedReason: reason } }
  );
  return result.modifiedCount;
}
async function findSessionFamily(refreshToken) {
  if (!refreshToken) return void 0;
  const session = await SessionModel.findOne({
    tokenHash: hashToken(refreshToken),
    revokedAt: null
  }).lean();
  return session?.family;
}
async function changePassword(userId, input, currentFamily) {
  const user = await UserModel.findById(userId).select("+passwordHash");
  if (!user) throw AppError.unauthorized();
  if (!await verifyPassword(input.currentPassword, user.passwordHash)) {
    throw new AppError(400, "Your current password is incorrect", "INVALID_PASSWORD", [
      { path: ["currentPassword"], message: "Your current password is incorrect" }
    ]);
  }
  user.passwordHash = await hashPassword(input.newPassword);
  await user.save();
  await revokeUserSessions(user._id, "password_change", currentFamily);
}

// src/modules/users/service.ts
async function listUsers({ search, role, status }) {
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.isActive = status === "active";
  if (search) {
    const pattern = containsPattern(search);
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const users = await UserModel.find(filter).sort({ isActive: -1, name: 1 }).limit(500).lean();
  return users.map(toUserDto);
}
async function findUserOr404(id) {
  const user = isValidObjectId2(id) ? await UserModel.findById(id) : null;
  if (!user) throw AppError.notFound("User not found");
  return user;
}
async function getUser(id) {
  return toUserDto(await findUserOr404(id));
}
async function createUser(input) {
  if (await UserModel.exists({ email: input.email })) {
    throw AppError.conflict("A user with this email already exists");
  }
  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash: await hashPassword(input.password)
    });
    return toUserDto(user);
  } catch (err) {
    if (err.code === 11e3) {
      throw AppError.conflict("A user with this email already exists");
    }
    throw err;
  }
}
async function updateUser(actorId, id, input) {
  const user = await findUserOr404(id);
  const isSelf = String(user._id) === actorId;
  const losesAdmin = user.role === "admin" && user.isActive && (input.role !== void 0 && input.role !== "admin" || input.isActive === false);
  if (isSelf && (input.isActive === false || input.role !== void 0 && input.role !== user.role)) {
    throw AppError.badRequest("You cannot change your own role or deactivate your own account");
  }
  if (losesAdmin) {
    const otherAdmins = await UserModel.countDocuments({
      role: "admin",
      isActive: true,
      _id: { $ne: user._id }
    });
    if (otherAdmins === 0)
      throw AppError.conflict("There must always be at least one active admin");
  }
  const deactivated = user.isActive && input.isActive === false;
  user.set(input);
  await user.save();
  if (deactivated) await revokeUserSessions(user._id, "admin");
  return toUserDto(user);
}
async function resetPassword(id, password) {
  const user = await findUserOr404(id);
  user.passwordHash = await hashPassword(password);
  await user.save();
  await revokeUserSessions(user._id, "admin");
  return toUserDto(user);
}

export {
  AppError,
  verifyAccessToken,
  containsPattern,
  toObjectId,
  iso,
  idParam,
  toUserDto,
  login,
  refresh,
  logout,
  findSessionFamily,
  changePassword,
  listUsers,
  getUser,
  createUser,
  updateUser,
  resetPassword
};
//# sourceMappingURL=chunk-6W4JNHHZ.js.map