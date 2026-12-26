// Enable Next.js async context before loading modules in the feed tests.
import { AsyncLocalStorage } from "node:async_hooks";

const g = globalThis as typeof globalThis & {
  AsyncLocalStorage?: typeof AsyncLocalStorage;
};
g.AsyncLocalStorage ??= AsyncLocalStorage;
