import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let memoryServer = null;

function normalizeMongoUri(raw = '') {
  let uri = String(raw || '').trim();
  if (uri.startsWith('MONGO_URI=')) {
    uri = uri.slice('MONGO_URI='.length).trim();
  }
  if (
    (uri.startsWith('"') && uri.endsWith('"')) ||
    (uri.startsWith("'") && uri.endsWith("'"))
  ) {
    uri = uri.slice(1, -1).trim();
  }
  return uri;
}

function hasValidMongoScheme(uri) {
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return { isMemory: Boolean(memoryServer), uri: mongoose.connection.host };
  }

  const nodeEnv = process.env.NODE_ENV || 'development';
  const envUri = normalizeMongoUri(process.env.MONGO_URI);

  const isLocalDevOrTest = nodeEnv === 'development' || nodeEnv === 'test';

  if (envUri && hasValidMongoScheme(envUri)) {
    try {
      await mongoose.connect(envUri);
      console.log(`MongoDB connected: ${mongoose.connection.host}`);
      return { isMemory: false, uri: envUri };
    } catch (err) {
      if (!isLocalDevOrTest) {
        throw err;
      }
      console.warn(
        `⚠️  WARNING: Failed to connect to MONGO_URI in ${nodeEnv} mode (${err.message}). Falling back to ephemeral MongoMemoryServer.`
      );
    }
  } else if (envUri) {
    const schemeMsg =
      'Invalid MONGO_URI scheme: expected connection string to start with "mongodb://" or "mongodb+srv://".';
    if (!isLocalDevOrTest) {
      throw new Error(`FATAL: ${schemeMsg}`);
    }
    console.warn(
      `⚠️  WARNING: ${schemeMsg} Ignoring invalid value in ${nodeEnv} mode and starting ephemeral MongoMemoryServer.`
    );
  }

  if (nodeEnv === 'production') {
    throw new Error(
      'FATAL: MONGO_URI is required when NODE_ENV=production. Refusing to start without a persistent database.'
    );
  }

  if (!isLocalDevOrTest) {
    throw new Error(
      `FATAL: MONGO_URI is required when NODE_ENV=${nodeEnv}. In-memory MongoMemoryServer is strictly restricted to NODE_ENV=development or test.`
    );
  }

  console.warn(
    '⚠️  WARNING: MONGO_URI is empty in development mode. Starting ephemeral MongoMemoryServer — data will not persist across restarts!'
  );
  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log(`MongoDB Memory Server connected: ${memUri}`);
  return { isMemory: true, uri: memUri };
}

export async function isReplicaSet() {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return false;
    }
    const info = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(info?.setName);
  } catch {
    return false;
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
