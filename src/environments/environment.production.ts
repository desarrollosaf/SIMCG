export const environment = {
  production: true,
  // Relativa al <base href> del build: con BASE_HREF=/MCG/ queda "/MCG/api"; con "/", "/api".
  apiUrl: new URL('api', document.baseURI).pathname,
};
