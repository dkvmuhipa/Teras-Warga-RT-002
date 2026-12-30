import express from "express";
import cors from "cors";
import { createServer } from "http";
import { createServer as createViteServer } from "vite";
import path from "path";
import "dotenv/config";

import createOrUpdateAccountHandler from "./api/admin/create-or-update-account";
import deleteAccountHandler from "./api/admin/delete-account";
import pushSendHandler from "./api/push/send";
import pushBroadcastHandler from "./api/push/broadcast";
import weatherHandler from "./api/weather";
import aqiHandler from "./api/aqi";
import earthquakesHandler from "./api/earthquakes";
import uploadHandler from "./api/upload";
import signUploadHandler from "./api/sign-upload";
import whatsappSendHandler from "./api/whatsapp/send";
import whatsappGroupsHandler from "./api/whatsapp/groups";
import askRitHandler from "./api/gemini/ask-rit";
import disasterAdvisoryHandler from "./api/gemini/disaster-advisory";
import generateBroadcastHandler from "./api/gemini/generate-broadcast";
import fleetSummaryHandler from "./api/gemini/fleet-summary";
import residentLoginHandler from "./api/resident/login";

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

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Vercel serverless handlers directly so dev and production share one source of truth
  app.all("/api/admin/create-or-update-account", toExpress(createOrUpdateAccountHandler));
  app.all("/api/admin/delete-account", toExpress(deleteAccountHandler));
  app.all("/api/push/send", toExpress(pushSendHandler));
  app.all("/api/push/broadcast", toExpress(pushBroadcastHandler));
  app.all("/api/weather", toExpress(weatherHandler));
  app.all("/api/aqi", toExpress(aqiHandler));
  app.all("/api/earthquakes", toExpress(earthquakesHandler));
  app.all("/api/upload", toExpress(uploadHandler));
  app.all("/api/sign-upload", toExpress(signUploadHandler));
  app.all("/api/whatsapp/send", toExpress(whatsappSendHandler));
  app.all("/api/whatsapp/groups", toExpress(whatsappGroupsHandler));
  app.all("/api/gemini/ask-rit", toExpress(askRitHandler));
  app.all("/api/gemini/disaster-advisory", toExpress(disasterAdvisoryHandler));
  app.all("/api/gemini/generate-broadcast", toExpress(generateBroadcastHandler));
  app.all("/api/gemini/fleet-summary", toExpress(fleetSummaryHandler));
  app.all("/api/resident/login", toExpress(residentLoginHandler));

  app.all("/api/*all", (req, res) => {
    console.warn(`API route not found: ${req.method} ${req.url}`);
    res.status(404).json({ error: `API route not found: ${req.method} ${req.url}` });
  });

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
