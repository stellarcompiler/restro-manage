/**
 * lib/helpers.js
 *
 * Centralised validation utilities and the asyncHandler wrapper.
 */

"use strict";

// ---------------------------------------------------------------------------
// Async handler
// ---------------------------------------------------------------------------

const asyncHandler = (handler) => (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);

// ---------------------------------------------------------------------------
// Typed HTTP error
// ---------------------------------------------------------------------------

class HttpError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

// ---------------------------------------------------------------------------
// Field-presence guard
// ---------------------------------------------------------------------------

/**
 * Throws a 400 HttpError listing all fields missing from req.body.
 * Also guards against req.body being undefined entirely — which happens in
 * Express 5 when the request is sent WITHOUT a Content-Type: application/json
 * header. Express 5 no longer auto-parses ambiguous bodies.
 */
const requireBodyFields = (body, fields) => {
    // Guard: body is undefined when Content-Type header is missing/wrong
    if (!body || typeof body !== "object") {
        throw new HttpError(
            400,
            "Request body is missing or Content-Type is not application/json"
        );
    }
    const missing = fields.filter((f) => body[f] === undefined);
    if (missing.length > 0) {
        throw new HttpError(400, `Missing fields: ${missing.join(", ")}`);
    }
};

// ---------------------------------------------------------------------------
// Type-coercing validators
// ---------------------------------------------------------------------------

const requireString = (value, field) => {
    if (typeof value !== "string" || value.trim() === "") {
        throw new HttpError(400, `${field} must be a non-empty string`);
    }
    return value.trim();
};

const requireInt = (value, field) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
        throw new HttpError(400, `${field} must be a non-negative integer`);
    }
    return parsed;
};

const requireDecimal = (value, field) => {
    const parsed = Number(value);
    if (isNaN(parsed) || parsed < 0) {
        throw new HttpError(400, `${field} must be a non-negative number`);
    }
    return parsed;
};

const requireDate = (value, field) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new HttpError(400, `${field} must be in YYYY-MM-DD format`);
    }
    return value;
};

// ---------------------------------------------------------------------------
// Response helper
// ---------------------------------------------------------------------------

const respondIfNotFound = (rows, entityName) => {
    if (!rows || rows.length === 0) {
        throw new HttpError(404, `${entityName} not found`);
    }
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
    asyncHandler,
    HttpError,
    requireBodyFields,
    requireString,
    requireInt,
    requireDecimal,
    requireDate,
    respondIfNotFound
};
