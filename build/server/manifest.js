const manifest = (() => {
function __memo(fn) {
	let value;
	return () => value ??= (value = fn());
}

return {
	appDir: "_app",
	appPath: "_app",
	assets: new Set(["favicon.svg"]),
	mimeTypes: {".svg":"image/svg+xml"},
	_: {
		client: {start:"_app/immutable/entry/start.0c9rBV-z.js",app:"_app/immutable/entry/app.DTGZXumK.js",imports:["_app/immutable/entry/start.0c9rBV-z.js","_app/immutable/chunks/DHg6gMYP.js","_app/immutable/chunks/CqE_4d5t.js","_app/immutable/chunks/D2X7nR8H.js","_app/immutable/entry/app.DTGZXumK.js","_app/immutable/chunks/CqE_4d5t.js","_app/immutable/chunks/Ww9-vcje.js","_app/immutable/chunks/DlaOiWU5.js","_app/immutable/chunks/D2X7nR8H.js","_app/immutable/chunks/JeKTKbu1.js","_app/immutable/chunks/tUJ8Vj3_.js"],stylesheets:[],fonts:[],uses_env_dynamic_public:false},
		nodes: [
			__memo(() => import('./chunks/0-yc8gu9XV.js')),
			__memo(() => import('./chunks/1-B4mRSyFc.js')),
			__memo(() => import('./chunks/2-D0UAgueo.js'))
		],
		remotes: {
			
		},
		routes: [
			{
				id: "/",
				pattern: /^\/$/,
				params: [],
				page: { layouts: [0,], errors: [1,], leaf: 2 },
				endpoint: null
			}
		],
		prerendered_routes: new Set([]),
		matchers: async () => {
			
			return {  };
		},
		server_assets: {}
	}
}
})();

const prerendered = new Set([]);

const base = "";

export { base, manifest, prerendered };
//# sourceMappingURL=manifest.js.map
