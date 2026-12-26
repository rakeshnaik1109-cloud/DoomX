declare module "node:sqlite" {
  export type SQLInputValue = string | number | bigint | Uint8Array | null;
  export type SQLOutputValue = string | number | bigint | Uint8Array | null;

  export interface StatementResult {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }

  export interface StatementSync {
    run(...params: SQLInputValue[]): StatementResult;
    get<T = Record<string, SQLOutputValue>>(...params: SQLInputValue[]): T | undefined;
    all<T = Record<string, SQLOutputValue>>(...params: SQLInputValue[]): T[];
  }

  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean; readOnly?: boolean });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
