require("module-alias/register");
const path = require("path");

console.log("Current directory:", __dirname);
console.log("Trying to resolve @shared/logger/logger");

try {
  const logger = require("@shared/logger/logger");
  console.log("SUCCESS! Found logger:", logger);
} catch (err) {
  console.error("FAILED:", err.message);
  console.log("\nLet's check if the path exists:");
  console.log(
    "Looking for:",
    path.resolve(__dirname, "../../shared/dist/logger/logger.js")
  );
  const fs = require("fs");
  console.log(
    "File exists?",
    fs.existsSync(path.resolve(__dirname, "../../shared/dist/logger/logger.js"))
  );
}
