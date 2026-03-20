/**
 * server.js  —  entry point
 *
 * Responsibilities of this file (and ONLY this file):
 *   1. Load and validate environment variables
 *   2. Configure Express middleware
 *   3. Initialise the database pool
 *   4. Mount route modules
 *   5. Attach error handling middleware
 *   6. Start the HTTP server
 *   7. Handle graceful shutdown on SIGINT / SIGTERM / uncaught errors
 *
 * Business logic, SQL, and validation have all moved to:
 *   lib/helpers.js        — shared utilities
 *   routes/categories.js  — CATEGORY CRUD
 *   routes/ingredients.js — INGREDIENT CRUD + /detailed
 *   routes/suppliers.js   — SUPPLIER CRUD
 *   routes/purchases.js   — PURCHASE CRUD + /detailed + stock auto-upsert
 *   routes/stocks.js      — STOCK CRUD + /detailed + PATCH /adjust
 *   routes/stats.js       — dashboard aggregate endpoint
 */

"use strict";

const path    = require("path");
const express = require("express");
const cors    = require("cors");

const { initDatabase } = require("./db");
const { HttpError }    = require("./lib/helpers");

// Route factories — each file exports a function that accepts getPool()
// and returns a configured Express Router. The factory pattern avoids
// top-level module-scope references to dbPool before it is ready.
const categoriesRouter  = require("./routes/categories");
const ingredientsRouter = require("./routes/ingredients");
const suppliersRouter   = require("./routes/suppliers");
const purchasesRouter   = require("./routes/purchases");
const stocksRouter      = require("./routes/stocks");
const statsRouter       = require("./routes/stats");

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const {
    DB_HOST     = "localhost",
    DB_USER     = "root",
    DB_PASSWORD = "",
    DB_NAME     = "restaurant_inventory",
    DB_PORT     = "3306",
    PORT        = "5000"
} = process.env;

const isProduction = process.env.NODE_ENV === "production";

// Fail fast: required variables must be present before anything else runs.
const requiredEnv = { DB_HOST, DB_USER, DB_NAME };
const missingEnv  = Object.entries(requiredEnv)
    .filter(([, v]) => !v)
    .map(([k]) => k);

if (missingEnv.length > 0) {
    console.error(`[startup] Missing required env vars: ${missingEnv.join(", ")}`);
    process.exit(1);
}

const dbPort     = Number(DB_PORT);
const serverPort = Number(PORT);

if (!Number.isInteger(dbPort) || dbPort <= 0) {
    console.error("[startup] DB_PORT must be a positive integer");
    process.exit(1);
}
if (!Number.isInteger(serverPort) || serverPort <= 0) {
    console.error("[startup] PORT must be a positive integer");
    process.exit(1);
}

// ---------------------------------------------------------------------------
// Express app
// ---------------------------------------------------------------------------

const app = express();

app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// ---------------------------------------------------------------------------
// Pool accessor
// dbPool is assigned after initDatabase() resolves.
// Every route module calls getPool() at request time, not at import time,
// so there is no risk of accessing an undefined pool during startup.
// ---------------------------------------------------------------------------

let dbPool;
const getPool = () => dbPool;

// ---------------------------------------------------------------------------
// Route mounting
// ---------------------------------------------------------------------------

app.use("/categories",  categoriesRouter(getPool));
app.use("/ingredients", ingredientsRouter(getPool));
app.use("/suppliers",   suppliersRouter(getPool));
app.use("/purchases",   purchasesRouter(getPool));
app.use("/stocks",      stocksRouter(getPool));
app.use("/stats",       statsRouter(getPool));

// ---------------------------------------------------------------------------
// 404 catch-all
// ---------------------------------------------------------------------------

app.use((req, res) => {
    res.status(404).json({ error: "Route not found" });
});

// ---------------------------------------------------------------------------
// Global error handler
//
// Handles three error categories:
//
// 1. HttpError (thrown deliberately by route code)
//    → respond with the stored statusCode and message.
//
// 2. MySQL FK violation (ER_ROW_IS_REFERENCED_2 / ER_NO_REFERENCED_ROW_2)
//    → respond with 409 Conflict and a plain-language message.
//    Without this translation the client would receive a 500 with a raw MySQL
//    error string that leaks internal schema details.
//
// 3. Everything else
//    → 500 Internal Server Error. In development the full stack is logged;
//    in production only the message is logged to avoid leaking internals.
// ---------------------------------------------------------------------------

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    // Deliberate application errors
    if (err instanceof HttpError) {
        return res.status(err.statusCode).json({ error: err.message });
    }

    // MySQL FK constraint violations
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
        return res.status(409).json({
            error: "Cannot delete: other records depend on this entry"
        });
    }
    if (err.code === "ER_NO_REFERENCED_ROW_2") {
        return res.status(409).json({
            error: "Referenced record does not exist"
        });
    }
    // MySQL UNIQUE constraint violation (e.g. duplicate stock for an ingredient)
    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            error: "A record with this value already exists"
        });
    }

    // Unexpected errors
    if (!isProduction) {
        console.error("[error]", err);
    } else {
        console.error("[error]", err.message);
    }

    res.status(500).json({ error: "Internal server error" });
});

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

const basePoolConfig = {
    host:             DB_HOST,
    user:             DB_USER,
    password:         DB_PASSWORD,
    port:             dbPort,
    waitForConnections: true,
    connectionLimit:  10,
    queueLimit:       0
};

let server;

async function startServer() {
    try {
        dbPool = await initDatabase({
            baseConfig:   basePoolConfig,
            databaseName: DB_NAME
        });

        server = app.listen(serverPort, () => {
            console.log(`[server] Running on http://localhost:${serverPort}`);
        });
    } catch (err) {
        console.error("[startup] Failed:", err.message || err);
        process.exit(1);
    }
}

startServer();

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

let shuttingDown = false;

const normaliseError = (e) =>
    e instanceof Error ? e : new Error(typeof e === "string" ? e : JSON.stringify(e));

async function shutdown(signal, error) {
    if (shuttingDown) return;
    shuttingDown = true;

    if (error) {
        console.error(`[shutdown] Triggered by ${signal}:`, normaliseError(error).message);
    } else {
        console.log(`[shutdown] Received ${signal}`);
    }

    try {
        if (server)  await new Promise((resolve) => server.close(resolve));
        if (dbPool)  await dbPool.end();
    } finally {
        process.exit(error ? 1 : 0);
    }
}

process.on("SIGINT",             () => shutdown("SIGINT"));
process.on("SIGTERM",            () => shutdown("SIGTERM"));
process.on("unhandledRejection", (r) => shutdown("unhandledRejection", r));
process.on("uncaughtException",  (e) => shutdown("uncaughtException",  e));
