import express from "express";
import cors from "cors";
import { createServer } from "http";
import { createServer as createViteServer } from "vite";
import path from "path";
import "dotenv/config";

import apiRouter from "./api/index";

process.on("uncaughtException", (err: any) => {
  if (err?.code === "EADDRINUSE") {
    console.error("🚨 [Server] Port is already in use:", err.message);
    process.exit(1);
  }
  console.error("🚨 [Server] Uncaught Exception:", err?.message || err);
});

process.on("unhandledRejection", (reason: any) => {
  console.warn("⚠️ [Server] Unhandled Rejection:", reason?.message || reason);
});

const toExpress =
  (handler: (req: any, res: any) => any): express.RequestHandler =>
  (req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      console.error(`❌ [API ${req.method} ${req.url}]`, err?.message || err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      }
    });
  };

async function startServer() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "15mb" }));

  // Mount consolidated API router (same single entrypoint used on Vercel Hobby)
  app.all("/api/*all", toExpress(apiRouter));

  const httpServer = createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
