import type { Context, Service, ServiceSchema } from "moleculer";

interface WorkflowPayload {
	card?: string;
	amount?: number;
	productId?: string;
	quantity?: number;
	address?: string;
}

interface PaymentResult {
	status: "wait" | "success" | "failed";
	transactionId: string;
}
const GreeterService: ServiceSchema = {
	settings: {
		orderField: "id",
	}, //
	name: "greeter",
	/**
	 * Workflows. More info: https://github.com/moleculerjs/workflows
	 */
	actions: {
		hello: {
			rest: {
				method: "POST", //
				path: "/hello",
			},//
			//   rest: "GET /hello", //
			handler: async function (this: Service, ctx) {//
				let _d = await this.broker.call('orders.getData')
				// return _d;//
				// return Promise.reject('出错了')//
				return "hello"; //
			}, //
		}, //
		welcome: {
			params: {
				name: "string",
			},
			handler: function (ctx: Context<{ name: string }>) {
				return `Welcome, ${ctx.params.name}`;
			}, //
		},
	},
	hooks: {
		before: {
			"*": async function (ctx: Context<any>) {
				console.log("before hook"); //
			},
		},
	},
};

export default GreeterService;
