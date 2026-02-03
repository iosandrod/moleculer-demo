import type { Context, Service, ServiceSchema } from "moleculer";

interface SendEmailPayload {
	to: string;
	subject: string;
	template?: string;
	data?: Record<string, any>;
	content?: string;
}

const EmailService: ServiceSchema = {
	name: "email",

	settings: {
		from: "no-reply@example.com",
	},

	actions: {
		/**
		 * 通用发送邮件接口
		 */
		send: {
			rest: "POST /send",
			params: {
				to: "string",
				subject: "string",
				content: { type: "string", optional: true },
				template: { type: "string", optional: true },
				data: { type: "object", optional: true },
			},
			async handler(ctx: Context<SendEmailPayload>) {
				const { to, subject, content, template, data } = ctx.params;

				const finalContent =
					content || this.renderTemplate(template!, data);

				this.logger.info("📧 Sending email", {
					from: this.settings.from,
					to,
					subject,
					content: finalContent,
				});

				// 模拟异步发送
				await new Promise((resolve) => setTimeout(resolve, 300));

				return {
					status: "success",
					to,
					subject,
				};
			},
		},

		/**
		 * 发送欢迎邮件（给 UsersService 用）
		 */
		sendWelcome: {
			rest: "POST /welcome",
			params: {
				to: "string",
				username: "string",
			},
			async handler(ctx: Context<{ to: string; username: string }>) {
				return ctx.call("email.send", {
					to: ctx.params.to,
					subject: "Welcome to our platform 🎉",
					template: "welcome",
					data: {
						username: ctx.params.username,
					},
				});
			},
		},

		/**
		 * 发送权限变更通知（给 PermissionService 用）
		 */
		sendPermissionChanged: {
			params: {
				to: "string",
				role: "string",
			},
			async handler(ctx: Context<{ to: string; role: string }>) {
				return ctx.call("email.send", {
					to: ctx.params.to,
					subject: "Your permissions have changed",
					template: "permissionChanged",
					data: {
						role: ctx.params.role,
					},
				});
			},
		},
	},

	methods: {
		/**
		 * 简单模板渲染（模拟）
		 */
		renderTemplate(template: string, data: Record<string, any> = {}) {
			switch (template) {
				case "welcome":
					return `Hello ${data.username},

Welcome to our platform!
We’re happy to have you here.

— Team`;

				case "permissionChanged":
					return `Hello,

Your role has been updated to: ${data.role}

If you have any questions, please contact support.

— Team`;

				default:
					return "No template found.";
			}
		},
	},
};

export default EmailService;
