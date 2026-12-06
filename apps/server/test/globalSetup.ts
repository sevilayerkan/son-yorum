import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

const TEST_DATABASE = 'son_yorum_test';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Recreates an empty test database next to the development one. */
export default async function setup(project: TestProject): Promise<void> {
  const envFile = resolve(import.meta.dirname, '../../../.env');
  if (process.env.DATABASE_URL === undefined && existsSync(envFile)) process.loadEnvFile(envFile);
  const adminUrl = process.env.DATABASE_URL;
  if (adminUrl === undefined || adminUrl === '') {
    throw new Error('DATABASE_URL is required for server tests (see README)');
  }
  const testUrl = new URL(adminUrl);
  testUrl.pathname = `/${TEST_DATABASE}`;

  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${TEST_DATABASE}`);
  } finally {
    await admin.end();
  }
  project.provide('databaseUrl', testUrl.toString());
}
