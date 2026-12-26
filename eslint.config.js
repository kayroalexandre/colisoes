import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'docs', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // O núcleo de física não pode depender de tela, som ou interface.
    files: ['src/physics/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'navigator'],
      'no-restricted-imports': ['error', { patterns: ['../*'] }],
    },
  },
  { files: ['scripts/**'], languageOptions: { globals: { URL: 'readonly' } } },
  prettier,
);
