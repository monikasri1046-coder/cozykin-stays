
import {
    testConnection,
    query,
    closePool
} from './config/database.js';

async function testDatabase() {
    try {
        console.log("Testing Oracle connection...");

        const connected = await testConnection();

        if (connected) {
            console.log("Oracle connection successful!");

            const users = await query(
                'SELECT COUNT(*) AS TOTAL FROM USERS'
            );

            const rooms = await query(
                'SELECT COUNT(*) AS TOTAL FROM ROOMS'
            );

            console.log("Total Users:", users[0].total);
            console.log("Total Rooms:", rooms[0].total);
        }

    } catch (error) {
        console.error("Database Error:", error.message);

    } finally {
        await closePool();
    }
}

testDatabase();
