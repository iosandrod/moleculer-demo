import type { Context, ServiceSchema } from "moleculer";

interface ItemMetaField {
	name: string;
	type: "string" | "number" | "boolean" | "date" | "object";
	required?: boolean;
	default?: any;
}

interface ItemMeta {
	name: string;            // 表名
	title?: string;          // 显示名
	fields: ItemMetaField[];
}

interface ItemPayload {
	table: string;
	data?: Record<string, any>;
	query?: Record<string, any>;
	id?: string;
}

const ItemService: ServiceSchema = {
	name: "item",

	actions: {
		/* ---------------- 表元数据 ---------------- */

		/**
		 * 创建 / 更新表结构
		 */
		saveMeta: {
			rest: "POST /meta",
			params: {
				name: "string",
				title: { type: "string", optional: true },
				fields: "array",
			},
			async handler(ctx: Context<ItemMeta>) {
				await ctx.call("db.update", {
					collection: "item_meta",
					query: { name: ctx.params.name },
					data: ctx.params,
				});

				// 如果不存在则插入
				await ctx.call("db.insert", {
					collection: "item_meta",
					data: ctx.params,
				});

				return { status: "success" };
			},
		},

		/**
		 * 获取表结构
		 */
		getMeta: {
			rest: "GET /meta/:name",
			params: {
				name: "string",
			},
			async handler(ctx: Context<{ name: string }>) {
				return ctx.call("db.findOne", {
					collection: "item_meta",
					query: { name: ctx.params.name },
				});
			},
		},

		/**
		 * 所有表结构
		 */
		listMeta: {
			rest: "GET /meta",
			async handler() {
				return this.broker.call("db.find", {
					collection: "item_meta",
				});
			},
		},

		/* ---------------- 数据 CRUD ---------------- */

		create: {
			rest: "POST /:table",
			params: {
				table: "string",
				data: "object",
			},
			async handler(ctx: Context<ItemPayload>) {
				//@ts-ignore
				const meta = await ctx.call<ItemMeta>("item.getMeta", {
					name: ctx.params.table,
				});

				if (!meta) {
					throw new Error(`Table ${ctx.params.table} not found`);
				}

				const record = this.applyDefaults(meta, ctx.params.data!);

				return ctx.call("db.insert", {
					collection: ctx.params.table,
					data: record,
				});
			},
		},

		list: {
			rest: "GET /:table",
			params: {
				table: "string",
			},
			async handler(ctx: Context<ItemPayload>) {
				return ctx.call("db.find", {
					collection: ctx.params.table,
				});
			},
		},

		update: {
			rest: "PUT /:table/:id",
			params: {
				table: "string",
				id: "string",
				data: "object",
			},
			async handler(ctx: Context<ItemPayload>) {
				return ctx.call("db.update", {
					collection: ctx.params.table,
					query: { id: ctx.params.id },
					data: ctx.params.data,
				});
			},
		},

		remove: {
			rest: "DELETE /:table/:id",
			params: {
				table: "string",
				id: "string",
			},
			async handler(ctx: Context<ItemPayload>) {
				return ctx.call("db.remove", {
					collection: ctx.params.table,
					query: { id: ctx.params.id },
				});
			},
		},
	},

	methods: {
		/**
		 * 应用字段默认值 & 校验必填
		 */
		applyDefaults(meta: ItemMeta, data: Record<string, any>) {
			const result: Record<string, any> = {};

			for (const field of meta.fields) {
				const value = data[field.name];

				if (value === undefined) {
					if (field.required && field.default === undefined) {
						throw new Error(`Field ${field.name} is required`);
					}
					result[field.name] = field.default ?? null;
				} else {
					result[field.name] = value;
				}
			}

			return result;
		},
	},
};

export default ItemService;
