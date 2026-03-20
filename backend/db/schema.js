const fs = require("fs/promises");
const path = require("path");

const SCHEMA_PATH = path.join(__dirname, "schema.sql");

function stripSqlComments(sql) {
    const withoutBlockComments = sql.replace(/\/\*[\s\S]*?\*\//g, "");
    return withoutBlockComments.replace(/^\s*--.*$/gm, "");
}

function splitStatements(sql) {
    return sql
        .split(";")
        .map((statement) => statement.trim())
        .filter(Boolean);
}

async function loadSchemaStatements() {
    const raw = await fs.readFile(SCHEMA_PATH, "utf8");
    const cleaned = stripSqlComments(raw);
    const statements = splitStatements(cleaned);

    if (statements.length === 0) {
        throw new Error("No SQL statements found in schema.sql");
    }

    return statements;
}

module.exports = {
    loadSchemaStatements,
    SCHEMA_PATH
};
