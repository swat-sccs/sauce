import mongoose from 'mongoose';

import { logger } from './logging';

/**
 * Logs a user out everywhere by deleting their stored sessions.
 */
export const endSessions = async (uid: string) => {
  // connect-mongo keeps each session as a JSON string in the `sessions` collection, and passport
  // stores the logged-in user in it as {"passport":{"user":"<uid>"}}
  const loggedInAs = `"passport":${JSON.stringify({ user: uid })}`;
  const pattern = loggedInAs.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const { deletedCount } = await mongoose.connection
    .collection('sessions')
    .deleteMany({ session: { $regex: pattern } });
  logger.info(`Ended ${deletedCount} session(s) of ${uid}`);
};
