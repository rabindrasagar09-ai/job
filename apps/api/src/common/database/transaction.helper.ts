import { ClientSession, Connection, QueryFilter, Types } from 'mongoose';

/**
 * Executes a callback inside a MongoDB multi-document transaction.
 * Requires a MongoDB replica set or sharded cluster.
 */
export async function runInTransaction<T>(
  connection: Connection,
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await connection.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/**
 * Centralized tenant-scoped filter builder (Module 20).
 * Ensures every tenant list/detail query includes companyId and never relies on unscoped findById.
 */
export function tenantFilter<T extends { companyId?: Types.ObjectId }>(
  companyId: Types.ObjectId | string,
  extra: QueryFilter<T> = {},
): QueryFilter<T> {
  const cid =
    typeof companyId === 'string' ? new Types.ObjectId(companyId) : companyId;
  return {
    ...extra,
    companyId: cid,
  } as QueryFilter<T>;
}

export function toObjectId(id: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ObjectId: ${id}`);
  }
  return new Types.ObjectId(id);
}
