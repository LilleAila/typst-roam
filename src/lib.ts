export type RouteHandler = (
  req: Request,
  server: unknown,
  params: Record<string, string>,
) => Response | Promise<Response>;

export const formatError = (err: unknown): string => {
  if (err instanceof Error) {
    return `${err.message}${err.stack ? `\n${err.stack}` : ""}`;
  }
  try {
    return JSON.stringify(err, null, 2);
  } catch {
    return String(err);
  }
};
