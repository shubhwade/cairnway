const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/", "app/public/vendor/", "app/uploads/"] },
  js.configs.recommended,
  { files: ["**/*.js"], languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: globals.node } },
  { files: ["app/public/js/**/*.js"], languageOptions: { sourceType: "script", globals: globals.browser } },
];
