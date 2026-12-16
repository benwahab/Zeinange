import type { Env as WorkerEnv } from "../src/env";

interface TestMigration {
  name: string;
  queries: string[];
}

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      TEST_MIGRATIONS: TestMigration[];
    }
  }
}

export {};
