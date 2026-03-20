/**
 * routes/purchases.js
 *
 * CRUD + detailed endpoints for the PURCHASE table.
 *
 * Base path: /purchases  (mounted in server.js)
 *
 * GET    /           — list all purchases (raw)
 * GET    /detailed   — list with resolved ingredient + supplier names, total cost
 * GET    /:id        — get one purchase (raw)
 * POST   /           — create a purchase and auto-upsert STOCK
 * PUT    /:id        — update a purchase
 * DELETE /:id        — delete a purchase
 *
 * Key design decision — POST auto-updates STOCK:
 *   When a purchase is recorded the stock of that ingredient should increase.
 *   We use INSERT ... ON DUPLICATE KEY UPDATE (IODKU) on STOCK because a
 *   UNIQUE constraint on Ingredient_ID means a row either exists (update qty)
 *   or doesn't (insert with qty). Both ops happen in one atomic transaction
 *   so a crash between the two inserts can never leave stock inconsistent.
 */

"use strict";

const { Router } = require("express");
const {
    asyncHandler,
    HttpError,
    requireBodyFields,
    requireString,
    requireInt,
    requireDecimal,
    requireDate,
    respondIfNotFound
} = require("../lib/helpers");

module.exports = (getPool) => {
    const router = Router();

    // -----------------------------------------------------------------------
    // GET /purchases
    // -----------------------------------------------------------------------
    router.get(
        "/",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(
                "SELECT * FROM PURCHASE ORDER BY Purchase_Date DESC"
            );
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /purchases/detailed
    // Returns purchases enriched with ingredient name, supplier name,
    // and a computed Total_Cost column.
    //
    // Ordering is newest-first which suits the dashboard "recent purchases" view.
    // -----------------------------------------------------------------------
    router.get(
        "/detailed",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(`
                SELECT
                    p.Purchase_ID,
                    p.Purchase_Date,
                    p.Ingredient_ID,
                    i.Ingredient_Name,
                    i.Unit,
                    p.Supplier_ID,
                    s.Supplier_Name,
                    p.Quantity,
                    p.Price_Per_Unit,
                    ROUND(p.Quantity * p.Price_Per_Unit, 2) AS Total_Cost
                FROM PURCHASE   p
                JOIN INGREDIENT i ON p.Ingredient_ID = i.Ingredient_ID
                JOIN SUPPLIER   s ON p.Supplier_ID   = s.Supplier_ID
                ORDER BY p.Purchase_Date DESC, p.Purchase_ID DESC
            `);
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /purchases/:id
    // -----------------------------------------------------------------------
    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Purchase_ID");
            const [rows] = await getPool().query(
                "SELECT * FROM PURCHASE WHERE Purchase_ID = ?",
                [id]
            );
            respondIfNotFound(rows, "Purchase");
            res.json(rows[0]);
        })
    );

    // -----------------------------------------------------------------------
    // POST /purchases
    // Body: { Ingredient_ID, Supplier_ID, Quantity, Price_Per_Unit, Purchase_Date }
    //
    // After inserting the purchase we upsert STOCK:
    //   - If a STOCK row exists for this ingredient → add Quantity to Available_Quantity
    //   - If no STOCK row exists                    → create one with this Quantity
    //
    // Both operations run inside a single transaction.
    // -----------------------------------------------------------------------
    router.post(
        "/",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, [
                "Ingredient_ID",
                "Supplier_ID",
                "Quantity",
                "Purchase_Date"
            ]);
            const ingredientId   = requireInt(req.body.Ingredient_ID, "Ingredient_ID");
            const supplierId     = requireInt(req.body.Supplier_ID, "Supplier_ID");
            const quantity       = requireDecimal(req.body.Quantity, "Quantity");
            const pricePerUnit   = requireDecimal(req.body.Price_Per_Unit ?? 0, "Price_Per_Unit");
            const purchaseDate   = requireDate(req.body.Purchase_Date, "Purchase_Date");

            if (quantity <= 0) {
                throw new HttpError(400, "Quantity must be greater than zero");
            }

            const conn = await getPool().getConnection();
            try {
                await conn.beginTransaction();

                const [purchResult] = await conn.query(
                    `INSERT INTO PURCHASE
                        (Ingredient_ID, Supplier_ID, Quantity, Price_Per_Unit, Purchase_Date)
                     VALUES (?, ?, ?, ?, ?)`,
                    [ingredientId, supplierId, quantity, pricePerUnit, purchaseDate]
                );

                // INSERT ... ON DUPLICATE KEY UPDATE:
                // UNIQUE(Ingredient_ID) triggers the update branch when a STOCK
                // row already exists, otherwise the INSERT branch runs.
                await conn.query(
                    `INSERT INTO STOCK (Ingredient_ID, Available_Quantity)
                     VALUES (?, ?)
                     ON DUPLICATE KEY UPDATE
                         Available_Quantity = Available_Quantity + VALUES(Available_Quantity)`,
                    [ingredientId, quantity]
                );

                await conn.commit();
                res.status(201).json({
                    message: "Purchase recorded and stock updated",
                    id: purchResult.insertId
                });
            } catch (err) {
                await conn.rollback();
                throw err;
            } finally {
                conn.release();
            }
        })
    );

    // -----------------------------------------------------------------------
    // PUT /purchases/:id
    // Body: { Ingredient_ID, Supplier_ID, Quantity, Price_Per_Unit, Purchase_Date }
    //
    // NOTE: Editing a purchase does NOT retroactively adjust stock.
    // Stock adjustments should be made directly on the /stocks endpoint.
    // This keeps auditing clean — purchase history records what was ordered,
    // not what is physically present.
    // -----------------------------------------------------------------------
    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, [
                "Ingredient_ID",
                "Supplier_ID",
                "Quantity",
                "Purchase_Date"
            ]);
            const id           = requireInt(req.params.id, "Purchase_ID");
            const ingredientId = requireInt(req.body.Ingredient_ID, "Ingredient_ID");
            const supplierId   = requireInt(req.body.Supplier_ID, "Supplier_ID");
            const quantity     = requireDecimal(req.body.Quantity, "Quantity");
            const pricePerUnit = requireDecimal(req.body.Price_Per_Unit ?? 0, "Price_Per_Unit");
            const purchaseDate = requireDate(req.body.Purchase_Date, "Purchase_Date");

            const [result] = await getPool().query(
                `UPDATE PURCHASE
                 SET Ingredient_ID  = ?,
                     Supplier_ID    = ?,
                     Quantity       = ?,
                     Price_Per_Unit = ?,
                     Purchase_Date  = ?
                 WHERE Purchase_ID = ?`,
                [ingredientId, supplierId, quantity, pricePerUnit, purchaseDate, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Purchase not found");
            res.json({ message: "Purchase updated" });
        })
    );

    // -----------------------------------------------------------------------
    // DELETE /purchases/:id
    // -----------------------------------------------------------------------
    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Purchase_ID");
            const [result] = await getPool().query(
                "DELETE FROM PURCHASE WHERE Purchase_ID = ?",
                [id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Purchase not found");
            res.json({ message: "Purchase deleted" });
        })
    );

    return router;
};
