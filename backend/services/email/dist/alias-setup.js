const path = require("path");
const moduleAlias = require("module-alias");

// Register the alias pointing to the shared dist folder
moduleAlias.addAlias(
  "@shared",
  path.join(__dirname, "..", "..", "..", "shared", "dist"),
);

console.log(
  "Module alias registered: @shared ->",
  path.join(__dirname, "..", "..", "..", "shared", "dist"),
);
