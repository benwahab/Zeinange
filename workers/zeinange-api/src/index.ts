export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return Response.json({
        service: "ZEINANGE API",
        status: "ok",
        endpoint: url.pathname,
      });
    }

    return Response.json(
      {
        error: "Not Found",
        message: "Cette route n'existe pas.",
      },
      { status: 404 },
    );
  },
} satisfies ExportedHandler;
