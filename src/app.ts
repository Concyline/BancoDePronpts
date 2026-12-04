import { join, resolve, sep } from "node:path";

export interface AppOptions {
  staticDir: string;
  development?: boolean;
  transpileClient?: (source: string) => string;
  bundleClient?: (name: string) => Promise<string>;
  apiHandler?: (request: Request) => Promise<Response>;
}

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
};

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

function response(body: BodyInit | null, status: number, headers: HeadersInit = {}): Response {
  const responseHeaders = new Headers(securityHeaders);
  new Headers(headers).forEach((value, key) => {
    responseHeaders.set(key, value);
  });

  return new Response(body, {
    status,
    headers: responseHeaders,
  });
}

export function createHandler(options: AppOptions): (request: Request) => Promise<Response> {
  const staticDirectory = resolve(options.staticDir);
  const cacheControl = options.development ? "no-store" : "no-cache";

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/") && options.apiHandler) {
      return options.apiHandler(request);
    }

    const method = request.method.toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      return response("Método não permitido.", 405, { Allow: "GET, HEAD" });
    }

    if (url.pathname === "/api/health") {
      const payload = JSON.stringify({
        status: "ok",
        environment: options.development ? "development" : "production",
        timestamp: new Date().toISOString(),
      });

      return response(method === "HEAD" ? null : payload, 200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return response("URL inválida.", 400);
    }

    if (pathname === "/") {
      pathname = "/index.html";
    } else if (pathname === "/admin") {
      pathname = "/admin.html";
    }

    const isClientEntry =
      options.development &&
      (pathname === "/main.js" || pathname === "/admin.js") &&
      Boolean(options.bundleClient || options.transpileClient);

    if (isClientEntry && options.bundleClient) {
      const name = pathname === "/admin.js" ? "admin" : "main";
      const javascript = await options.bundleClient(name);
      return response(method === "HEAD" ? null : javascript, 200, {
        "Cache-Control": cacheControl,
        "Content-Type": "text/javascript; charset=utf-8",
      });
    }

    let filePath: string;
    if (isClientEntry) {
      const name = pathname === "/admin.js" ? "admin" : "main";
      filePath = join(import.meta.dir, "client", `${name}.tsx`);
    } else {
      filePath = resolve(staticDirectory, `.${pathname}`);
      const isInsideStaticDirectory =
        filePath === staticDirectory || filePath.startsWith(`${staticDirectory}${sep}`);
      if (!isInsideStaticDirectory) {
        return response("Não encontrado.", 404, { "Cache-Control": cacheControl });
      }
    }

    let file = Bun.file(filePath);
    if (!(await file.exists())) {
      return response("Não encontrado.", 404, { "Cache-Control": cacheControl });
    }

    const headers = new Headers({
      "Cache-Control": cacheControl,
      "Content-Type": isClientEntry
        ? "text/javascript; charset=utf-8"
        : (contentTypes[filePath.slice(filePath.lastIndexOf("."))] ?? "application/octet-stream"),
    });

    if (isClientEntry && options.transpileClient) {
      const source = await file.text();
      return response(method === "HEAD" ? null : options.transpileClient(source), 200, headers);
    }

    if (method === "HEAD") {
      headers.set("Content-Length", String(file.size));
      return response(null, 200, headers);
    }

    return response(file, 200, headers);
  };
}
