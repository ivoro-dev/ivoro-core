// Lets `node --test` import app code as written: "@/..." and extensionless relative paths.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    let base;
    if (specifier.startsWith("@/")) base = new URL(specifier.slice(2), src);
    else if (specifier.startsWith(".") && context.parentURL?.startsWith(src.href)) base = new URL(specifier, context.parentURL);
    if (base) {
      for (const suffix of [".ts", "/index.ts"]) {
        const candidate = new URL(base.href + suffix);
        if (existsSync(candidate)) return nextResolve(candidate.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
