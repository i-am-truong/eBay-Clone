const express = require("express");
const { connect } = require("mongoose");
const router = require("./src/routers/index.js");
const dotenv = require("dotenv");
const cors = require("cors");
const { initScheduler } = require("./src/config/scheduler");
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { initSocketServer } = require("./src/services/socketService");

const app = express();
dotenv.config(); // Move dotenv.config() before using process.env

// Parse CLIENT_URL to support multiple origins (comma-separated)
const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(",").map((url) => url.trim())
  : ["http://localhost:3000"];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

// Add request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);

  // Log request body for POST/PUT requests
  if (req.method === "POST" || req.method === "PUT") {
    console.log("Request body:", JSON.stringify(req.body));
  }

  // Capture the original send
  const originalSend = res.send;

  // Override send to log response
  res.send = function (body) {
    console.log(
      `[${new Date().toISOString()}] Response ${res.statusCode} for ${req.url}`
    );

    // Restore original send and call it
    res.send = originalSend;
    return res.send(body);
  };

  next();
});

const PORT = process.env.PORT;
const MONGO_URI = process.env.MONGO_URI;

// Improve MongoDB connection with error handling
console.log("Connecting to MongoDB...");
connect(MONGO_URI)
  .then(() => console.log("MongoDB connected successfully"))
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });

app.use("/api", router);

// Fallback route for handling payment redirects
app.get("/", (req, res) => {
  const { paymentStatus } = req.query;
  // Use the first URL from CLIENT_URL for redirects
  const frontendUrl = allowedOrigins[0] || "http://localhost:3000";

  if (paymentStatus) {
    // Redirect to frontend with payment status
    return res.redirect(`${frontendUrl}?paymentStatus=${paymentStatus}`);
  }

  // Default redirect to frontend
  res.redirect(frontendUrl);
});

// Create server based on SSL configuration
let server;
const USE_SSL = process.env.USE_SSL === "true";

if (USE_SSL) {
  try {
    // Read SSL certificates
    const sslOptions = {
      key: fs.readFileSync(path.join(__dirname, "src/certs/server.key")),
      cert: fs.readFileSync(path.join(__dirname, "src/certs/server.crt")),
    };

    // Create HTTPS server
    server = https.createServer(sslOptions, app);
    console.log("Server running in HTTPS mode (WSS enabled)");
  } catch (error) {
    console.error("SSL certificate error:", error.message);
    console.log("Falling back to HTTP mode");
    server = http.createServer(app);
  }
} else {
  // Create HTTP server
  server = http.createServer(app);
  console.log("Server running in HTTP mode");
}

// Initialize Socket.IO
const io = initSocketServer(server);

// Store io instance on app for potential use in request handlers
app.set("io", io);

// Listen on server (not app)
server.listen(PORT, async () => {
  console.log(`Server is running at PORT ${PORT}`);
  console.log(`WebSocket server is running`);

  // Initialize schedulers after server starts
  initScheduler();
});
