/**
 * routes/suppliers.js
 *
 * CRUD endpoints for the SUPPLIER table.
 *
 * Base path: /suppliers  (mounted in server.js)
 *
 * GET    /           — list all suppliers
 * GET    /:id        — get one supplier
 * POST   /           — create a supplier
 * PUT    /:id        — update a supplier
 * DELETE /:id        — delete (blocked if purchases reference this supplier)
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
    // GET /suppliers
    // -----------------------------------------------------------------------
    router.get(
        "/",
        asyncHandler(async (req, res) => {
            const [rows] = await getPool().query(
                "SELECT * FROM SUPPLIER ORDER BY Supplier_Name"
            );
            res.json(rows);
        })
    );

    // -----------------------------------------------------------------------
    // GET /suppliers/:id
    // -----------------------------------------------------------------------
    router.get(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Supplier_ID");
            const [rows] = await getPool().query(
                "SELECT * FROM SUPPLIER WHERE Supplier_ID = ?",
                [id]
            );
            respondIfNotFound(rows, "Supplier");
            res.json(rows[0]);
        })
    );

    // -----------------------------------------------------------------------
    // POST /suppliers
    // Body: { Supplier_Name, Contact }
    // -----------------------------------------------------------------------
    router.post(
        "/",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Supplier_Name", "Contact"]);
            const name    = requireString(req.body.Supplier_Name, "Supplier_Name");
            const contact = requireString(req.body.Contact, "Contact");

            const [result] = await getPool().query(
                "INSERT INTO SUPPLIER (Supplier_Name, Contact) VALUES (?, ?)",
                [name, contact]
            );

            res.status(201).json({ message: "Supplier created", id: result.insertId });
        })
    );

    // -----------------------------------------------------------------------
    // PUT /suppliers/:id
    // Body: { Supplier_Name, Contact }
    // -----------------------------------------------------------------------
    router.put(
        "/:id",
        asyncHandler(async (req, res) => {
            requireBodyFields(req.body, ["Supplier_Name", "Contact"]);
            const id      = requireInt(req.params.id, "Supplier_ID");
            const name    = requireString(req.body.Supplier_Name, "Supplier_Name");
            const contact = requireString(req.body.Contact, "Contact");

            const [result] = await getPool().query(
                "UPDATE SUPPLIER SET Supplier_Name = ?, Contact = ? WHERE Supplier_ID = ?",
                [name, contact, id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Supplier not found");
            res.json({ message: "Supplier updated" });
        })
    );

    // -----------------------------------------------------------------------
    // DELETE /suppliers/:id
    // -----------------------------------------------------------------------
    router.delete(
        "/:id",
        asyncHandler(async (req, res) => {
            const id = requireInt(req.params.id, "Supplier_ID");
            const [result] = await getPool().query(
                "DELETE FROM SUPPLIER WHERE Supplier_ID = ?",
                [id]
            );

            if (result.affectedRows === 0) throw new HttpError(404, "Supplier not found");
            res.json({ message: "Supplier deleted" });
        })
    );

    return router;
};
