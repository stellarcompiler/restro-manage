/**
 * routes/ingredients.js
 *
 * CRUD + detailed endpoints for the INGREDIENT table.
 *
 * Base path: /ingredients  (mounted in server.js)
 *
 * GET    /           — list all ingredients (raw)
 * GET    /detailed   — list with resolved category name and current stock
 * GET    /:id        — get one ingredient (raw)
 * POST   /           — create a new ingredient (auto-creates STOCK row)
 * PUT    /:id        — update an ingredient
 * DELETE /:id        — delete (blocked if purchases or stock exist)
 *
 * The /detailed endpoint performs a LEFT JOIN against CATEGORY and STOCK so
 * the frontend never needs to make three separate API calls to render a row.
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

module.exports = (getPool) => {
    const router = Router();

    // -----------------------------------------------------------------------
    // GET /ingredients
    // -----------------------------------------------------------------------
    router.get(
        "/",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(
                "SELECT * FROM INGREDIENT ORDER BY Ingredient_Name"
            );
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /ingredients/detailed
    // Returns every ingredient enriched with:
    //   category_name    — resolved from CATEGORY
    //   available_qty    — from STOCK (NULL if no stock row exists)
    //   reorder_level    — from STOCK
    //   last_updated     — from STOCK
    //
    // LEFT JOIN means ingredients with no stock row still appear.
    // -----------------------------------------------------------------------
    router.get(
        "/detailed",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(`
                SELECT
                    i.Ingredient_ID,
                    i.Ingredient_Name,
                    i.Category_ID,
                    c.Category_Name,
                    i.Unit,
                    s.Stock_ID,
                    s.Available_Quantity,
                    s.Reorder_Level,
                    s.Last_Updated
                FROM INGREDIENT i
                LEFT JOIN CATEGORY c ON i.Category_ID = c.Category_ID
                LEFT JOIN STOCK    s ON s.Ingredient_ID = i.Ingredient_ID
                ORDER BY i.Ingredient_Name
            `);
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /ingredients/:id
    // -----------------------------------------------------------------------
    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Ingredient_ID");
            const [rows] = await getPool().query(
                "SELECT * FROM INGREDIENT WHERE Ingredient_ID = ?",
                [id]
            );
            respondIfNotFound(rows, "Ingredient");
            res.json(rows[0]);
        })
    );

    // -----------------------------------------------------------------------
    // POST /ingredients
    // Body: { Ingredient_Name, Category_ID, Unit }
    //
    // After inserting the ingredient we also auto-create an empty STOCK row.
    // This guarantees every ingredient always has a corresponding stock entry
    // and removes the need for the UI to make a separate POST /stocks call.
    // Both inserts run inside a transaction so they succeed or fail together.
    // -----------------------------------------------------------------------
    router.post(
        "/",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Ingredient_Name", "Category_ID", "Unit"]);
            const name       = requireString(req.body.Ingredient_Name, "Ingredient_Name");
            const categoryId = requireInt(req.body.Category_ID, "Category_ID");
            const unit       = requireString(req.body.Unit, "Unit");

            const conn = await getPool().getConnection();
            try {
                await conn.beginTransaction();

                const [ingResult] = await conn.query(
                    "INSERT INTO INGREDIENT (Ingredient_Name, Category_ID, Unit) VALUES (?, ?, ?)",
                    [name, categoryId, unit]
                );
                const newId = ingResult.insertId;

                // Auto-initialise stock at 0 so the ingredient immediately appears
                // on the stock page and in low-stock alerts.
                await conn.query(
                    "INSERT INTO STOCK (Ingredient_ID, Available_Quantity, Reorder_Level) VALUES (?, 0, 0)",
                    [newId]
                );

                await conn.commit();
                res.status(201).json({ message: "Ingredient created", id: newId });
            } catch (err) {
                await conn.rollback();
                throw err;
            } finally {
                conn.release();
            }
        })
    );

    // -----------------------------------------------------------------------
    // PUT /ingredients/:id
    // Body: { Ingredient_Name, Category_ID, Unit }
    // -----------------------------------------------------------------------
    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Ingredient_Name", "Category_ID", "Unit"]);
            const id         = requireInt(req.params.id, "Ingredient_ID");
            const name       = requireString(req.body.Ingredient_Name, "Ingredient_Name");
            const categoryId = requireInt(req.body.Category_ID, "Category_ID");
            const unit       = requireString(req.body.Unit, "Unit");

            const [result] = await getPool().query(
                "UPDATE INGREDIENT SET Ingredient_Name = ?, Category_ID = ?, Unit = ? WHERE Ingredient_ID = ?",
                [name, categoryId, unit, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Ingredient not found");
            res.json({ message: "Ingredient updated" });
        })
    );

    // -----------------------------------------------------------------------
    // DELETE /ingredients/:id
    // Blocked by FK on PURCHASE and STOCK — the global handler converts that
    // MySQL error to a 409 Conflict with a human-readable message.
    // -----------------------------------------------------------------------
    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Ingredient_ID");
            const [result] = await getPool().query(
                "DELETE FROM INGREDIENT WHERE Ingredient_ID = ?",
                [id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Ingredient not found");
            res.json({ message: "Ingredient deleted" });
        })
    );

    return router;
};
