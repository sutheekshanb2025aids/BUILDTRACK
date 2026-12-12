import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export async function startReplicaSetDatabase() {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  const installedBinary = process.env.MONGODB_TEST_BINARY
    || path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'MongoDB',
      'Server',
      '9.0',
      'bin',
      'mongod.exe',
    );
  const binary = existsSync(installedBinary)
    ? {
      systemBinary: installedBinary,
      version: /db version v([\d.]+)/.exec(
        execFileSync(installedBinary, ['--version'], { encoding: 'utf8' }),
      )?.[1],
    }
    : undefined;
  const replicaSet = await MongoMemoryReplSet.create({
    binary,
    replSet: { count: 1 },
  });
  const databaseName = `buildtrack_phase3_test_${process.pid}_${Date.now()}`;
  const databaseUri = new URL(replicaSet.getUri());
  databaseUri.pathname = `/${databaseName}`;

  const { connectDatabase, disconnectDatabase, mongoose } = await import('../config/database.js');
  const {
    models,
    RefreshSession,
    PasswordResetToken,
    AuditLog,
  } = await import('../models/index.js');
  const allModels = [
    ...Object.values(models),
    RefreshSession,
    PasswordResetToken,
    AuditLog,
  ];
  await connectDatabase(databaseUri.toString(), { serverSelectionTimeoutMS: 5000 });
  await Promise.all(allModels.map((model) => model.init()));

  return {
    databaseName,
    uri: databaseUri.toString(),
    models,
    allModels,
    mongoose,
    connectDatabase,
    disconnectDatabase,
    async close() {
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.db.dropDatabase();
      }
      await disconnectDatabase();
      await replicaSet.stop();
    },
  };
}
