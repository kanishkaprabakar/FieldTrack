const mongoose = require("mongoose");

async function verifyDatabase() {
    try {
        await mongoose.connect("mongodb://127.0.0.1:27017/fieldtrack");

        const collections = ["bdms", "outlets", "billing", "visits"];

        console.log("\nFIELDTRACK DATABASE VERIFICATION\n");

        for (const name of collections) {
            const collection = mongoose.connection.collection(name);
            const count = await collection.countDocuments();

            console.log(`${name}: ${count} records`);
        }

        const sampleOutlet = await mongoose.connection
            .collection("outlets")
            .findOne();

        console.log("\nSample Outlet:");
        console.log(sampleOutlet);

    } catch (error) {
        console.error(error);
    } finally {
        await mongoose.disconnect();
    }
}

verifyDatabase();
