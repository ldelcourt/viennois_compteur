import * as server from '../entries/pages/_page.server.ts.js';

export const index = 2;
let component_cache;
export const component = async () => component_cache ??= (await import('../entries/pages/_page.svelte.js')).default;
export { server };
export const server_id = "src/routes/+page.server.ts";
export const imports = ["_app/immutable/nodes/2.BXy9qzrB.js","_app/immutable/chunks/DlaOiWU5.js","_app/immutable/chunks/CqE_4d5t.js","_app/immutable/chunks/Ww9-vcje.js","_app/immutable/chunks/JeKTKbu1.js","_app/immutable/chunks/tUJ8Vj3_.js"];
export const stylesheets = [];
export const fonts = [];
