import globals from 'globals';

export default [
  {
    files: ['app.js', 'pdf-reader.js', 'pdf-reader-core.js', 'sw.js', 'tests/**/*.test.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.serviceworker,
        self: 'readonly',
        SpeechRecognition: 'readonly',
        webkitSpeechRecognition: 'readonly'
      }
    },
    rules: {
      'no-undef': 'error'
    }
  }
];
