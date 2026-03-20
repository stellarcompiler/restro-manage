const mysql = require("mysql2/promise");
const { loadSchemaStatements } = require("./schema");

async function initDatabase({ baseConfig, databaseName }) {
    const adminPool = mysql.createPool(baseConfig);

    try {
        await adminPool.query(`CREATE DATABASE IF NOT EXISTS \`${databaseName}\``);
    } catch (error) {
        error.message = `Failed to create database: ${error.message}`;
        throw error;
    } finally {
        await adminPool.end();
    }

    const pool = mysql.createPool({ ...baseConfig, database: databaseName });
    const statements = await loadSchemaStatements();

    for (const statement of statements) {
        try {
            await pool.query(statement);
        } catch (error) {
            error.message = `Failed to apply schema: ${error.message}`;
            throw error;
        }
    }

    return pool;
}

module.exports = {
    initDatabase
};
