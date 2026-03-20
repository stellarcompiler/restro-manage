/**
 * routes/stats.js
 *
 * Aggregate / summary endpoint for the dashboard.
 *
 * Base path: /stats  (mounted in server.js)
 *
 * GET /   — returns a single JSON object with:
 *
 *   totalCategories    INT    — number of rows in CATEGORY
 *   totalIngredients   INT    — number of rows in INGREDIENT
 *   totalSuppliers     INT    — number of rows in SUPPLIER
 *   totalPurchases     INT    — number of rows in PURCHASE
 *   lowStockCount      INT    — stock rows where qty > 0 AND qty <= reorder level
 *   outOfStockCount    INT    — stock rows where qty = 0
 *   recentPurchases    ARRAY  — last 5 purchases (detailed, same shape as /purchases/detailed)
 *   lowStockItems      ARRAY  — all low/out stock rows (same shape as /stocks/detailed)
 *
 * All counts come from a single multi-statement query batch executed in one
 * round-trip, which is the most efficient approach with mysql2/promise.
 * The pool's multipleStatements option is NOT required because we use
 * individual pool.query() calls in Promise.all — parallel, not sequential.
 */

"use strict";

const { Router } = require("express");
const { asyncHandler } = require("../lib/helpers");

module.exports = (getPool) => {
    const router = Router();

    router.get(
        "/",
        asyncHandler(async (req, res) => {
            // Run all count queries in parallel — no inter-dependency between them.
            const [
                [categoryCounts],
                [ingredientCounts],
                [supplierCounts],
                [purchaseCounts],
                [stockAlerts],
                [recentPurchases],
                [lowStockItems]
            ] = await Promise.all([
                getPool().query("SELECT COUNT(*) AS total FROM CATEGORY"),
                getPool().query("SELECT COUNT(*) AS total FROM INGREDIENT"),
                getPool().query("SELECT COUNT(*) AS total FROM SUPPLIER"),
                getPool().query("SELECT COUNT(*) AS total FROM PURCHASE"),

                // One query returns both low and out-of-stock counts
                getPool().query(`
                    SELECT
                        SUM(CASE WHEN Available_Quantity  = 0                    THEN 1 ELSE 0 END) AS outOfStock,
                        SUM(CASE WHEN Available_Quantity  > 0
                                  AND Available_Quantity <= Reorder_Level        THEN 1 ELSE 0 END) AS lowStock
                    FROM STOCK
                `),

                // Last 5 purchases with resolved names and cost
                getPool().query(`
                    SELECT
                        p.Purchase_ID,
                        p.Purchase_Date,
                        i.Ingredient_Name,
                        i.Unit,
                        s.Supplier_Name,
                        p.Quantity,
                        p.Price_Per_Unit,
                        ROUND(p.Quantity * p.Price_Per_Unit, 2) AS Total_Cost
                    FROM PURCHASE   p
                    JOIN INGREDIENT i ON p.Ingredient_ID = i.Ingredient_ID
                    JOIN SUPPLIER   s ON p.Supplier_ID   = s.Supplier_ID
                    ORDER BY p.Purchase_Date DESC, p.Purchase_ID DESC
                    LIMIT 5
                `),

                // All stock rows that need attention (Out or Low), critical first
                getPool().query(`
                    SELECT
                        s.Stock_ID,
                        i.Ingredient_Name,
                        i.Unit,
                        c.Category_Name,
                        s.Available_Quantity,
                        s.Reorder_Level,
                        CASE
                            WHEN s.Available_Quantity = 0                    THEN 'Out'
                            WHEN s.Available_Quantity <= s.Reorder_Level     THEN 'Low'
                        END AS Status
                    FROM STOCK      s
                    JOIN INGREDIENT i ON s.Ingredient_ID  = i.Ingredient_ID
                    LEFT JOIN CATEGORY c ON i.Category_ID = c.Category_ID
                    WHERE s.Available_Quantity <= s.Reorder_Level
                    ORDER BY s.Available_Quantity ASC, i.Ingredient_Name ASC
                `)
            ]);

            res.json({
                totalCategories:  categoryCounts[0].total,
                totalIngredients: ingredientCounts[0].total,
                totalSuppliers:   supplierCounts[0].total,
                totalPurchases:   purchaseCounts[0].total,
                outOfStockCount:  stockAlerts[0].outOfStock  ?? 0,
                lowStockCount:    stockAlerts[0].lowStock     ?? 0,
                recentPurchases,
                lowStockItems
            });
        })
    );

    return router;
};
