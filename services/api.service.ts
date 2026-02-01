import type { Context, ServiceSchema } from "moleculer";
import type { Server as HttpServer } from "http";
import ApiGateway from "moleculer-web";
import type {
	ApiSettingsSchema,
	Route,
	IncomingRequest,
	GatewayResponse,
} from "moleculer-web";
import SocketIOService from "moleculer-io";
import type { IOServiceSchema } from "moleculer-io";
import { ApolloService } from "moleculer-apollo-server";
import type {
	ApolloServiceMethods,
	ApolloServiceLocalVars,
	ApolloServiceSettings,
} from "moleculer-apollo-server";
import { GraphQLJSONObject } from "graphql-type-json";

interface MetaUser {
	id: number;
	name: string;
}

interface Meta {
	userAgent?: string | null | undefined;
	user?: MetaUser | null | undefined;
}

interface LocalVars {
	server: HttpServer;
	io: any;
}

if (process.env.TEST === "true") {
	process.env.PORT = "0"; // Use random ports during tests
}
//@ts-ignore
const ApiService: IOServiceSchema<
	ApiSettingsSchema & ApolloServiceSettings,
	ApolloServiceMethods,
	LocalVars & ApolloServiceLocalVars
> = {
	name: "api",

	/**
	 * Mixins. More info: https://moleculer.services/docs/0.15/services.html#Mixins
	 */

	mixins: [ApiGateway, SocketIOService as ServiceSchema], //

	settings: {
		//
		// Exposed port
		port: 3000,
		use: [],
		routes: [
			{
				path: "/api",

				// whitelist: ["**"],

				// Route-level Express middlewares. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Middlewares
				use: [],

				// Enable/disable parameter merging method. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Disable-merging
				mergeParams: true,

				// Enable authentication. Implement the logic into `authenticate` method. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Authentication
				authentication: false,

				// Enable authorization. Implement the logic into `authorize` method. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Authorization
				authorization: false,

				// The auto-alias feature allows you to declare your route alias directly in your services.
				// The gateway will dynamically build the full routes from service schema.
				autoAliases: true,
				aliases: {},
				onBeforeCall(
					ctx: Context<unknown, Meta>,
					route: Route,
					req: IncomingRequest,
					res: GatewayResponse
				): void {
					// Set request headers to context meta
					ctx.meta.userAgent = req.headers["user-agent"];
				},//
				onAfterCall(
					ctx: Context,
					route: Route,
					req: IncomingRequest,
					res: GatewayResponse,
					data: unknown
				): unknown {
					return { status: 200, data: data }; //
				},
				// Calling options. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Calling-options
				callOptions: {},
				onafterprint: (
					ctx: Context,
					route: Route,
					req: IncomingRequest,
					res: GatewayResponse,
					data: unknown
				) => {
					console.log(data, "test_data"); //
					return data;
				},
				bodyParsers: {
					json: {
						strict: false,
						limit: "10mb", //
					},
					urlencoded: {
						extended: true,
						limit: "1MB",
					},
				},
				// Mapping policy setting. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Mapping-policy
				// mappingPolicy: "all", // Available values: "all", "restrict"
				// Enable/disable logging
				logging: true,//
			},
		],
		io: {
			options: {}, //socket.io options
			namespaces: {
				'/': {
					authorization: false,
					middlewares: [],
					packetMiddlewares: [],
					events: {
						call: {
							mappingPolicy: 'all',
							callOptions: {},
							onBeforeCall: async function (ctx: { meta: { socketid: any; }; }, socket: { id: any; }, action: any, params: any, callOptions: any) {
								ctx.meta.socketid = socket.id
							},
							onAfterCall: async function (ctx: any, socket: { emit: (arg0: string, arg1: any) => void; }, res: any) {
								// socket.emit('afterCall', res)
								console.log(ctx,'test_ctx')//
								return {
									status: 200,
									data: res//
								}
							}
						}
					}
				}
			}
		},
		log4XXResponses: false,
		logRequestParams: null,
		logResponseData: null,
		// Serve assets from "public" folder. More info: https://moleculer.services/docs/0.15/moleculer-web.html#Serve-static-files
		assets: {
			folder: "public",
			// Options to `server-static` module
			options: {},
		},
	}, //
	/**
	 * Methods. More info: https://moleculer.services/docs/0.15/services.html#Methods
	 */
	methods: {

		authenticate(
			ctx: Context,
			route: Route,
			req: IncomingRequest
		): MetaUser | null {
			// Read the token from header
			const auth = req.headers["authorization"];

			if (auth && auth.startsWith("Bearer")) {
				const token = auth.slice(7);
				// Check the token. Tip: call a service which verify the token. E.g. `accounts.resolveToken`
				if (token == "123456") {
					// Returns the resolved user. It will be set to the `ctx.meta.user`
					return { id: 1, name: "John Doe" };
				} else {
					throw new ApiGateway.Errors.UnAuthorizedError(
						ApiGateway.Errors.ERR_INVALID_TOKEN
					);
				}
			} else {
				// No token. Throw an error or do nothing if anonymous access is allowed.
				// throw new E.UnAuthorizedError(E.ERR_NO_TOKEN);
				return null;
			}
		},
		
		authorize(ctx: Context<null, Meta>, route: Route, req: IncomingRequest) {
			const user = ctx.meta.user;
			if (req.$action.auth == "required" && !user) {
				throw new ApiGateway.Errors.UnAuthorizedError("NO_RIGHTS");
			}
		},
	},
};

export default ApiService;
