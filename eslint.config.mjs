import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";

const sourceFiles = ["**/*.{js,jsx,ts,tsx}"];

export default defineConfig([
  // Ignore generated files and dependencies
  {
    ignores: [
      // "**/" so the patterns also match inside workspaces (apps/*).
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/*.tsbuildinfo",
    ],
  },

  // Standard JavaScript rules
  js.configs.recommended,

  // TypeScript rules: strict and type-aware (ADR-0003).
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // Finds the tsconfig of each file, so type-aware rules know its types.
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // Plain JavaScript files (such as this config) are in no tsconfig, so they
  // cannot be linted with type information.
  {
    files: ["**/*.{js,mjs,cjs}"],
    ...tseslint.configs.disableTypeChecked,
  },

  // Browser globals
  {
    files: sourceFiles,
    languageOptions: {
      globals: globals.browser,
    },
  },

  // React rules
  {
    files: sourceFiles,
    ...react.configs.flat.recommended,
    settings: {
      react: {
        version: "19",
      },
    },
  },

  // Modern React JSX runtime
  {
    files: sourceFiles,
    ...react.configs.flat["jsx-runtime"],
  },

  // React accessibility rules
  {
    files: sourceFiles,
    ...jsxA11y.flatConfigs.recommended,
  },

  // React Hooks rules
  {
    files: sourceFiles,
    ...reactHooks.configs.flat.recommended,
  },

  // TypeScript-specific adjustments
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // TypeScript performs its own undefined-name checking.
      "no-undef": "off",

      // Use the TypeScript-aware version instead.
      "no-unused-vars": "off",
    },
  },

  // Node.js globals for project configuration files
  {
    files: ["**/*.config.{js,mjs,cjs,ts}", "**/scripts/**/*.{js,mjs,cjs,ts}"],
    languageOptions: {
      globals: globals.node,
    },
  },

  // Project-specific rules
  {
    files: sourceFiles,
    rules: {
      "no-debugger": "error",
      "no-console": [
        "warn",
        {
          allow: ["warn", "error"],
        },
      ],
      eqeqeq: ["error", "always"],
      curly: ["error", "all"],

      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],

      "react/prop-types": "off",
    },
  },
]);
