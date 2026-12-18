const mongoose = require("mongoose");
const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");

const dataFolder = path.join(__dirname, "..", "data");

const files = [
    { file: "bdms.csv", collection: "bdms" },
    { file: "outlets.csv", collection: "outlets" },
    { file: "billing-monthly.csv", collection: "billing" },
    { file: "visit-log.csv", collection: "visits" }
];

function readCSV(filePath) {
    return new Promise((resolve, reject) => {
        const rows = [];

        fs.createReadStream(filePath)
            .pipe(csv())
            .on("data", row => rows.push(row))
            .on("end", () => resolve(rows))
            .on("error", reject);
    });
}

async function importData() {
    try {
        await mongoose.connect("mongodb://127.0.0.1:27017/fieldtrack");

        console.log("Connected to MongoDB!");

        // Read all CSV files before changing database contents.
        const datasets = [];

        for (const item of files) {
            const filePath = path.join(dataFolder, item.file);

            if (!fs.existsSync(filePath)) {
                throw new Error(`File not found: ${filePath}`);
            }

            const rows = await readCSV(filePath);
            datasets.push({ ...item, rows });

            console.log(`${item.file}: ${rows.length} rows read`);
        }

        // Replace the existing contents of each target collection.
        for (const dataset of datasets) {
            const collection = mongoose.connection.collection(
                dataset.collection
            );

            await collection.deleteMany({});

            if (dataset.rows.length > 0) {
                await collection.insertMany(dataset.rows);
            }

            console.log(
                `${dataset.collection}: ${dataset.rows.length} records imported`
            );
        }

        console.log("\nAll CSV files imported successfully!");

    } catch (error) {
        console.error("Import failed:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

importData();
