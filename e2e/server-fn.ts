import type { Page } from "@playwright/test";

export interface Outcome {
  readonly notFound: boolean;
  readonly detail: string;
}

/**
 * Calls one of the app's server functions from inside the signed-in page, as the app itself does:
 * the dev server hands out the same client module the pages use.
 */
export function callServerFn(
  page: Page,
  file: string,
  fn: string,
  data: unknown,
): Promise<Outcome> {
  return page.evaluate(
    async ({ file, fn, data }) => {
      const module = (await import(/* @vite-ignore */ file)) as Record<
        string,
        (input: { data: unknown }) => Promise<unknown>
      >;
      const serverFn = module[fn];
      if (!serverFn) return { notFound: false, detail: `no server function ${fn} in ${file}` };
      try {
        return { notFound: false, detail: JSON.stringify(await serverFn({ data })) };
      } catch (error) {
        const notFound =
          typeof error === "object" &&
          error !== null &&
          "isNotFound" in error &&
          error.isNotFound === true;
        const described =
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : (JSON.stringify(error) ?? String(error));
        return { notFound, detail: `threw ${described}` };
      }
    },
    { file, fn, data },
  );
}
