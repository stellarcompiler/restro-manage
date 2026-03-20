/**
 * routes/categories.js
 *
 * CRUD endpoints for the CATEGORY table.
 *
 * Base path: /categories  (mounted in server.js)
 *
 * GET    /           — list all categories
 * GET    /:id        — get one category by PK
 * POST   /           — create a new category
 * PUT    /:id        — replace a category's name
 * DELETE /:id        — delete a category (fails if ingredients exist under it)
 */

"use strict";

const { Router } = require("express");
const {
    asyncHandler,
    HttpError,
    requireBodyFields,
    requireString,
    requireInt,
    respondIfNotFound
} = require("../lib/helpers");

// getPool is injected by server.js after the DB is ready.
// Using a factory function avoids a circular-import problem and
// ensures the pool reference is always the live instance.
module.exports = (getPool) => {
    const router = Router();

    // -----------------------------------------------------------------------
    // GET /categories
    // -----------------------------------------------------------------------
    router.get(
        "/",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query("SELECT * FROM CATEGORY ORDER BY Category_Name");
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /categories/:id
    // -----------------------------------------------------------------------
    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Category_ID");
            const [rows] = await getPool().query(
                "SELECT * FROM CATEGORY WHERE Category_ID = ?",
                [id]
            );
            respondIfNotFound(rows, "Category");
            res.json(rows[0]);
        })
    );

    // -----------------------------------------------------------------------
    // POST /categories
    // Body: { Category_Name }
    // Note: Category_ID is now AUTO_INCREMENT — clients do NOT supply it.
    // -----------------------------------------------------------------------
    router.post(
        "/",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Category_Name"]);
            const name = requireString(req.body.Category_Name, "Category_Name");

            const [result] = await getPool().query(
                "INSERT INTO CATEGORY (Category_Name) VALUES (?)",
                [name]
            );

            res.status(201).json({ message: "Category created", id: result.insertId });
        })
    );

    // -----------------------------------------------------------------------
    // PUT /categories/:id
    // Body: { Category_Name }
    // -----------------------------------------------------------------------
    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Category_Name"]);
            const id   = requireInt(req.params.id, "Category_ID");
            const name = requireString(req.body.Category_Name, "Category_Name");

            const [result] = await getPool().query(
                "UPDATE CATEGORY SET Category_Name = ? WHERE Category_ID = ?",
                [name, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Category not found");
            res.json({ message: "Category updated" });
        })
    );

    // -----------------------------------------------------------------------
    // DELETE /categories/:id
    // MySQL will raise ER_ROW_IS_REFERENCED_2 if ingredients exist.
    // The global error handler converts that to a user-friendly 409.
    // -----------------------------------------------------------------------
    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Category_ID");
            const [result] = await getPool().query(
                "DELETE FROM CATEGORY WHERE Category_ID = ?",
                [id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Category not found");
            res.json({ message: "Category deleted" });
        })
    );

    return router;
};
