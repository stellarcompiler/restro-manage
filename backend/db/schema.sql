-- =============================================================================
-- Restaurant Inventory DBMS — Schema
-- =============================================================================
-- Changes from original:
--
--  1. AUTO_INCREMENT on all PKs
--     IDs are now server-generated. Clients never supply them. Eliminates
--     duplicate-key errors and removes ID management from the frontend.
--
--  2. NOT NULL on every meaningful column
--     Prevents silent insertion of incomplete records. Each column that
--     carries real data is now required at the DB level, not just the app level.
--
--  3. VARCHAR lengths reviewed
--     Category_Name:   50  → stays (short labels)
--     Ingredient_Name: 50  → 100  (some ingredient names are long)
--     Supplier_Name:   50  → 100  (company names can be long)
--     Contact:         15  → 20   (e.g. "+91 98765 43210" is already 15 chars)
--     Unit:            20  → stays (kg, g, litre, piece — all short)
--
--  4. PURCHASE.Quantity changed from INT to DECIMAL(10,2)
--     Fractional quantities (1.5 kg, 0.75 litre) are common in a kitchen.
--     INT silently truncates them.
--
--  5. PURCHASE.Price_Per_Unit added (DECIMAL(10,2) NOT NULL)
--     Without a unit price, the system cannot compute cost of goods or
--     total spend per supplier. Default 0.00 is intentional: it allows
--     purchases to be recorded even when the price is not yet confirmed.
--
--  6. STOCK.Reorder_Level added (DECIMAL(10,2) NOT NULL DEFAULT 0)
--     Enables low-stock alerting. When Available_Quantity falls below
--     this value the dashboard flags the row.
--
--  7. STOCK.Last_Updated added (TIMESTAMP auto-managed by MySQL)
--     Tracks when stock was last touched without any application code.
--     ON UPDATE CURRENT_TIMESTAMP means every UPDATE statement refreshes it.
--
--  8. UNIQUE constraint on STOCK(Ingredient_ID)
--     Enforces the described 1-to-1 relationship at the DB level.
--     Without this, two STOCK rows for the same ingredient are possible.
--
--  9. Explicit INDEX on every foreign key column
--     MySQL InnoDB requires the parent-side PK to be indexed (it is, as PK).
--     But the child-side FK column also benefits from an index for JOIN and
--     DELETE operations. MySQL auto-creates an index when it adds an FK
--     constraint only if none already exists — making them explicit here keeps
--     intent clear and guarantees the index regardless of MySQL version quirks.
-- =============================================================================

CREATE TABLE IF NOT EXISTS CATEGORY (
    Category_ID   INT          NOT NULL AUTO_INCREMENT,
    Category_Name VARCHAR(50)  NOT NULL,
    PRIMARY KEY (Category_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS INGREDIENT (
    Ingredient_ID   INT          NOT NULL AUTO_INCREMENT,
    Ingredient_Name VARCHAR(100) NOT NULL,
    Category_ID     INT          NOT NULL,
    Unit            VARCHAR(20)  NOT NULL,
    PRIMARY KEY (Ingredient_ID),
    INDEX idx_ingredient_category (Category_ID),
    CONSTRAINT fk_ingredient_category
        FOREIGN KEY (Category_ID) REFERENCES CATEGORY(Category_ID)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS SUPPLIER (
    Supplier_ID   INT          NOT NULL AUTO_INCREMENT,
    Supplier_Name VARCHAR(100) NOT NULL,
    Contact       VARCHAR(20)  NOT NULL,
    PRIMARY KEY (Supplier_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS PURCHASE (
    Purchase_ID    INT             NOT NULL AUTO_INCREMENT,
    Ingredient_ID  INT             NOT NULL,
    Supplier_ID    INT             NOT NULL,
    Quantity       DECIMAL(10,2)   NOT NULL,
    Price_Per_Unit DECIMAL(10,2)   NOT NULL DEFAULT 0.00,
    Purchase_Date  DATE            NOT NULL,
    PRIMARY KEY (Purchase_ID),
    INDEX idx_purchase_ingredient (Ingredient_ID),
    INDEX idx_purchase_supplier   (Supplier_ID),
    CONSTRAINT fk_purchase_ingredient
        FOREIGN KEY (Ingredient_ID) REFERENCES INGREDIENT(Ingredient_ID)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_supplier
        FOREIGN KEY (Supplier_ID) REFERENCES SUPPLIER(Supplier_ID)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS STOCK (
    Stock_ID           INT            NOT NULL AUTO_INCREMENT,
    Ingredient_ID      INT            NOT NULL,
    Available_Quantity DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    Reorder_Level      DECIMAL(10,2)  NOT NULL DEFAULT 0.00,
    Last_Updated       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                               ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Stock_ID),
    UNIQUE  INDEX idx_stock_ingredient_unique (Ingredient_ID),
    CONSTRAINT fk_stock_ingredient
        FOREIGN KEY (Ingredient_ID) REFERENCES INGREDIENT(Ingredient_ID)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
