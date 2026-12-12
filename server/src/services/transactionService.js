import { mongoose } from '../config/database.js';
import { HttpError } from '../utils/httpError.js';

function isReplicaSetRequired(error) {
  return error.code === 20
    || error.codeName === 'IllegalOperation'
    || /transaction numbers are only allowed|does not support retryable writes/i.test(error.message || '');
}

export async function withMongoTransaction(work, connection = mongoose.connection) {
  const session = await connection.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    }, { readPreference: 'primary' });
    return result;
  } catch (error) {
    if (isReplicaSetRequired(error)) {
      throw new HttpError(
        503,
        'This operation requires MongoDB transactions; configure a replica set or mongos deployment',
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
