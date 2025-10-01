import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createProxyMiddleware } from "http-proxy-middleware";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(express.static(path.join(__dirname, "dist")));

app.use(
  "/api",
  createProxyMiddleware({
    target: "http://114.70.193.161:8000",
    changeOrigin: true,
    xfwd: false
    
  })
);

app.get("/*", (req, res) => {
  res.sendFile(path.join(__dirname, "dist", "index.html"));
});

const PORT = 5000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Proxy + Frontend running on http://0.0.0.0:${PORT}`);
});
