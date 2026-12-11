import { describe, expect, it } from 'vitest';
import { sanitizeDbError } from './dbError.js';

describe('sanitizeDbError', () => {
  it('drops connection strings and password parameters', () => {
    const error = Object.assign(
      new Error('failed postgres://son_yorum:secret@localhost:5432/app'),
      {
        code: 'ECONNRESET',
      },
    );
    const line = sanitizeDbError(error);
    expect(line).toContain('ECONNRESET');
    expect(line).toContain('[redacted]');
    expect(line).not.toContain('secret');
    expect(line).not.toContain('postgres://');
    expect(sanitizeDbError(new Error('password=hunter2 leaked'))).not.toContain('hunter2');
  });
});
