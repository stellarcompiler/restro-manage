/**
 * routes/stocks.js
 *
 * CRUD + detailed + adjust endpoints for the STOCK table.
 *
 * Base path: /stocks  (mounted in server.js)
 *
 * GET    /           — list all stock rows (raw)
 * GET    /detailed   — list with resolved ingredient name, category, unit, status
 * GET    /:id        — get one stock row
 * POST   /           — manually create a stock row (unusual; normally auto-created)
 * PUT    /:id        — replace Available_Quantity and Reorder_Level outright
 * PATCH  /:id/adjust — delta-adjust stock (add or subtract a quantity)
 * DELETE /:id        — remove a stock row
 *
 * The /detailed endpoint adds a computed Status column:
 *   "Out"  — Available_Quantity = 0
 *   "Low"  — Available_Quantity > 0 but <= Reorder_Level
 *   "OK"   — Available_Quantity > Reorder_Level
 *
 * This lets the frontend do simple colour-coding without any JS logic.
 *
 * The PATCH /adjust endpoint exists so the UI can express intent
 * ("we used 2 kg of flour") rather than always sending the absolute value.
 * It also prevents a race condition where two concurrent absolute-value writes
 * overwrite each other; MySQL processes each delta atomically in a single query.
 */

"use strict";

const { Router } = require("express");
const {
    asyncHandler,
    HttpError,
    requireBodyFields,
    requireInt,
    requireDecimal,
    respondIfNotFound
} = require("../lib/helpers");

module.exports = (getPool) => {
    const router = Router();

    // -----------------------------------------------------------------------
    // GET /stocks
    // -----------------------------------------------------------------------
    router.get(
        "/",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query("SELECT * FROM STOCK");
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /stocks/detailed
    // Joins INGREDIENT and CATEGORY so the frontend has all the data it needs
    // in a single request. Computes a Status string in SQL.
    // -----------------------------------------------------------------------
    router.get(
        "/detailed",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(`
                SELECT
                    s.Stock_ID,
                    s.Ingredient_ID,
                    i.Ingredient_Name,
                    i.Category_ID,
                    c.Category_Name,
                    i.Unit,
                    s.Available_Quantity,
                    s.Reorder_Level,
                    s.Last_Updated,
                    CASE
                        WHEN s.Available_Quantity = 0                               THEN 'Out'
                        WHEN s.Available_Quantity <= s.Reorder_Level                THEN 'Low'
                        ELSE                                                             'OK'
                    END AS Status
                FROM STOCK      s
                JOIN INGREDIENT i ON s.Ingredient_ID = i.Ingredient_ID
                LEFT JOIN CATEGORY c ON i.Category_ID = c.Category_ID
                ORDER BY
                    FIELD(
                        CASE
                            WHEN s.Available_Quantity = 0           THEN 'Out'
                            WHEN s.Available_Quantity <= s.Reorder_Level THEN 'Low'
                            ELSE 'OK'
                        END,
                        'Out', 'Low', 'OK'
                    ),
                    i.Ingredient_Name
            `);
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /stocks/:id
    // -----------------------------------------------------------------------
    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Stock_ID");
            const [rows] = await getPool().query(
                "SELECT * FROM STOCK WHERE Stock_ID = ?",
                [id]
            );
            respondIfNotFound(rows, "Stock");
            res.json(rows[0]);
        })
    );

    // -----------------------------------------------------------------------
    // POST /stocks
    // Body: { Ingredient_ID, Available_Quantity, Reorder_Level }
    //
    // Normally stock rows are auto-created when an ingredient is added (see
    // routes/ingredients.js). This endpoint allows manual creation in edge cases
    // (e.g. importing legacy data). MySQL will reject a duplicate Ingredient_ID
    // due to the UNIQUE constraint — the global handler returns a 409 for that.
    // -----------------------------------------------------------------------
    router.post(
        "/",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Ingredient_ID", "Available_Quantity"]);
            const ingredientId = requireInt(req.body.Ingredient_ID, "Ingredient_ID");
            const available    = requireDecimal(req.body.Available_Quantity, "Available_Quantity");
            const reorder      = requireDecimal(req.body.Reorder_Level ?? 0, "Reorder_Level");

            const [result] = await getPool().query(
                "INSERT INTO STOCK (Ingredient_ID, Available_Quantity, Reorder_Level) VALUES (?, ?, ?)",
                [ingredientId, available, reorder]
            );

            res.status(201).json({ message: "Stock entry created", id: result.insertId });
        })
    );

    // -----------------------------------------------------------------------
    // PUT /stocks/:id
    // Body: { Ingredient_ID, Available_Quantity, Reorder_Level }
    // Full replacement of all mutable columns.
    // -----------------------------------------------------------------------
    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Ingredient_ID", "Available_Quantity"]);
            const id           = requireInt(req.params.id, "Stock_ID");
            const ingredientId = requireInt(req.body.Ingredient_ID, "Ingredient_ID");
            const available    = requireDecimal(req.body.Available_Quantity, "Available_Quantity");
            const reorder      = requireDecimal(req.body.Reorder_Level ?? 0, "Reorder_Level");

            const [result] = await getPool().query(
                `UPDATE STOCK
                 SET Ingredient_ID      = ?,
                     Available_Quantity = ?,
                     Reorder_Level      = ?
                 WHERE Stock_ID = ?`,
                [ingredientId, available, reorder, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Stock entry not found");
            res.json({ message: "Stock updated" });
        })
    );

    // -----------------------------------------------------------------------
    // PATCH /stocks/:id/adjust
    // Body: { delta }   (positive = adding stock, negative = consuming stock)
    //
    // Uses a single SQL expression (Available_Quantity + delta) so MySQL
    // handles the arithmetic atomically. An additional check prevents the
    // quantity going below zero (you can't physically have negative stock).
    // -----------------------------------------------------------------------
    router.patch(
        "/:id/adjust",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["delta"]);
            const id    = requireInt(req.params.id, "Stock_ID");
            const delta = Number(req.body.delta);

            if (isNaN(delta)) {
                throw new HttpError(400, "delta must be a number");
            }

            // Atomic update with a floor of 0
            const [result] = await getPool().query(
                `UPDATE STOCK
                 SET Available_Quantity = GREATEST(0, Available_Quantity + ?)
                 WHERE Stock_ID = ?`,
                [delta, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Stock entry not found");

            const [updated] = await getPool().query(
                "SELECT Available_Quantity FROM STOCK WHERE Stock_ID = ?",
                [id]
            );

            res.json({
                message: "Stock adjusted",
                Available_Quantity: updated[0].Available_Quantity
            });
        })
    );

    // -----------------------------------------------------------------------
    // DELETE /stocks/:id
    // -----------------------------------------------------------------------
    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Stock_ID");
            const [result] = await getPool().query(
                "DELETE FROM STOCK WHERE Stock_ID = ?",
                [id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Stock entry not found");
            res.json({ message: "Stock entry deleted" });
        })
    );

    return router;
};
