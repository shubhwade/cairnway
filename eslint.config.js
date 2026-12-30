const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/", "app/public/vendor/", "app/uploads/"] },
  js.configs.recommended,
  { files: ["**/*.js"], languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: globals.node } },
  // Functions passed to the browser use its globals.
  { files: ["e2e/**/*.js"], languageOptions: { globals: { ...globals.node, document: "readonly", scrollTo: "readonly" } } },
  { files: ["app/public/js/**/*.js"], languageOptions: { sourceType: "module", globals: globals.browser } },
];
