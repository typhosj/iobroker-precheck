import config from '@iobroker/eslint-config';

export default [
    ...config,
    {
        languageOptions: {
            parserOptions: {
                allowDefaultProject: { allow: ['*.js', '*.mjs'] },
                tsconfigRootDir: import.meta.dirname,
                project: './tsconfig.json',
            },
        },
    },
    {
        rules: {
            'jsdoc/require-jsdoc': 'off',
            'jsdoc/require-param': 'off',
            'jsdoc/require-param-description': 'off',
            'jsdoc/require-returns-description': 'off',
            // the shared config treats JSDoc type tags as redundant and --fix deletes them, but in
            // plain JavaScript they are the types
            'jsdoc/check-tag-names': 'off',
        },
    },
    {
        ignores: ['eslint.config.mjs', 'prettier.config.mjs'],
    },
];
