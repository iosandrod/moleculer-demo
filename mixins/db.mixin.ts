import type { ServiceSettingSchema, ServiceSchema } from "moleculer";
import { Service as DbService } from "@moleculer/database";
import type { DatabaseMethods, DatabaseMixinOptions } from "@moleculer/database";
import _ from "lodash";
import process from "node:process";

export type DbServiceMethods = DatabaseMethods & {
	seedDB?(): Promise<void>;
};

export interface DbMixinOpts extends DatabaseMixinOptions {
	collection: string;
}

type DbServiceSchema = Partial<ServiceSchema<ServiceSettingSchema, DbServiceMethods>>;

export default function (opts: DbMixinOpts): DbServiceSchema {
	const collection = opts?.collection;

	opts = _.defaultsDeep(opts, {
		adapter:
			// In production use MongoDB
			process.env.DB_URI?.startsWith("mongodb://")
				? {
					type: "MongoDB",
					options: {
						uri: process.env.DB_URI
					}
				}
				: {
					type: "NeDB",
					options:
						// In unit/integration tests use in-memory DB. Jest sets the NODE_ENV automatically
						// During dev use file storage
						process.env.NODE_ENV === "test"
							? {
								neDB: {
									inMemoryOnly: true
								}
							}
							: `./data/${collection}.db`
				},
		strict: false
	});

	const cacheCleanEventName = `cache.clean.${collection}`;

	const schema: DbServiceSchema = {
		/**
		 * Mixins. More info: https://moleculer.services/docs/0.15/services.html#Mixins
		 */
		mixins: [
			DbService(opts)
		],
		/**
		 * Events. More info: https://moleculer.services/docs/0.15/events.html
		 */
		events: {
			async [cacheCleanEventName]() {
				await this.broker.cacher?.clean(`${this.fullName}.*`);
			}
		},
		async started() {
			if (this.seedDB) {
				const adapter = await this.getAdapter();
				const count = await adapter.count();
				if (count == 0) {
					this.logger.info(
						`The '${collection}' collection is empty. Seeding the collection...`
					);
					await this.seedDB();
					this.logger.info("Seeding is done. Number of records:", await adapter.count());
				}
			}
		}
	};

	return schema;
}
