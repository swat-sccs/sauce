import argon2 from 'argon2';
import { nanoid } from 'nanoid';

import { PasswordResetRequestModel } from '../integration/models';
import { logger } from './logging';

/**
 * Argon2 parameters for all hashes SAUCE creates. These match the defaults of the argon2 0.28.x
 * package SAUCE used previously; newer versions default to 64 MiB / 4 lanes. Pinning them keeps
 * the cost of LDAP binds (which verify `userPassword` hashes) unchanged across the upgrade.
 */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 4096,
  timeCost: 3,
  parallelism: 1,
  raw: false,
} as const;

const USERNAME_REGEX = /^[a-z][-a-z0-9]*$/;

export const createPasswordResetRequest = async (
  uid: string,
  expireHours = 1,
  suppressEmail = false,
): Promise<[string, string]> => {
  logger.debug(`Creating password reset ID/key pair for ${uid}`);
  const resetId = nanoid();
  const resetKey = nanoid();

  const expireDate = new Date();
  expireDate.setHours(expireDate.getHours() + expireHours);

  // only the most recent link for an account is valid
  await PasswordResetRequestModel.deleteMany({ user: uid });

  await new PasswordResetRequestModel({
    _id: resetId,
    key: await argon2.hash(resetKey, ARGON2_OPTIONS),
    user: uid,
    timestamp: expireDate,
    suppressEmail: suppressEmail,
  }).save();

  return [resetId, resetKey];
};
