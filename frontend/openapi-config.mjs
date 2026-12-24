/** @type {import('@rtk-query/codegen-openapi').ConfigFile} */
const config = {
  schemaFile: process.env.OPENAPI_SPEC_FILE ?? './openapi.json',
  apiFile: './src/api/emptyApi.ts',
  apiImport: 'emptyApi',
  outputFile: './src/api/generated/api.ts',
  exportName: 'taskBoardApi',
  hooks: { queries: true, mutations: true, lazyQueries: false },
  tag: true,
  useEnumType: false,
};

export default config;
