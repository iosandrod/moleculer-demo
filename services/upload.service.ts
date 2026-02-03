import fs from "fs";
import path from "path";
import type { Context, Service, ServiceSchema } from "moleculer";
import { v4 as uuid } from "uuid";

interface UploadPayload {
	file?: any;
	filename?: string;
	userId?: string;
	type?: string;
}

const UploadService: ServiceSchema = {
	name: "upload",

	settings: {
		uploadDir: path.join(process.cwd(), "uploads"),
		publicPath: "/uploads",
		maxSize: 10 * 1024 * 1024, // 10MB
	},

	created() {
		if (!fs.existsSync(this.settings.uploadDir)) {
			fs.mkdirSync(this.settings.uploadDir, { recursive: true });
		}
	},

	actions: {
		/**
		 * 文件上传
		 * 需要 moleculer-web multipart 支持
		 */
		upload: {
			rest: {
				//@ts-ignore
				type: "multipart",
				path: "/",
			},
			params: {
				file: "any",
				userId: { type: "string", optional: true },
				type: { type: "string", optional: true },
			},
			async handler(ctx: Context<UploadPayload>) {
				const file = ctx.params.file;

				if (!file) {
					throw new Error("File is required");
				}

				if (file.size > this.settings.maxSize) {
					throw new Error("File size exceeds limit");
				}

				const ext = path.extname(file.filename || "");
				const filename = `${uuid()}${ext}`;
				const savePath = path.join(this.settings.uploadDir, filename);

				// 写入文件
				await new Promise<void>((resolve, reject) => {
					const stream = fs.createWriteStream(savePath);
					file.stream.pipe(stream);
					stream.on("finish", resolve);
					stream.on("error", reject);
				});

				const result = {
					id: filename,
					originalName: file.filename,
					size: file.size,
					type: ctx.params.type || "default",
					userId: ctx.params.userId,
					url: `${this.settings.publicPath}/${filename}`,
				};

				this.logger.info("📤 File uploaded", result);

				// 可选：写入数据库
				// await ctx.call("db.insert", {
				//   collection: "files",
				//   data: result,
				// });

				return result;
			},
		},

		/**
		 * 删除文件
		 */
		remove: {
			rest: "DELETE /:id",
			params: {
				id: "string",
			},
			async handler(ctx: Context<{ id: string }>) {
				const filePath = path.join(this.settings.uploadDir, ctx.params.id);

				if (fs.existsSync(filePath)) {
					fs.unlinkSync(filePath);
				}

				this.logger.info("🗑 File removed", ctx.params.id);

				return { status: "success" };
			},
		},

		/**
		 * 文件信息查询（模拟）
		 */
		getInfo: {
			rest: "GET /:id",
			params: {
				id: "string",
			},
			async handler(ctx: Context<{ id: string }>) {
				return {
					id: ctx.params.id,
					url: `${this.settings.publicPath}/${ctx.params.id}`,
				};
			},
		},
	},
};

export default UploadService;
