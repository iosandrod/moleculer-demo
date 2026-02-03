import type { Context, Service, ServiceSchema } from "moleculer";

interface NotificationPayload {
  userId?: string;
  type?: string;
  title?: string;
  content?: string;
  data?: Record<string, any>;
}
const NotificationService: ServiceSchema = {
  name: "notification",

  settings: {
    defaultType: "system",
  },

  actions: {
    /**
     * 发送通知（统一入口）
     */
    send: {
      rest: "POST /send",
      params: {
        userId: "string",
        title: "string",
        content: "string",
        type: { type: "string", optional: true },
        data: { type: "object", optional: true },
      },
      async handler(ctx: Context<NotificationPayload>) {
        const notification = {
          id: Date.now().toString(),
          userId: ctx.params.userId,
          type: ctx.params.type || this.settings.defaultType,
          title: ctx.params.title,
          content: ctx.params.content,
          data: ctx.params.data || {},
          read: false,
          createdAt: new Date(),
        };

        this.logger.info("🔔 Send notification", notification);

        // 保存站内消息
        await ctx.call("db.insert", {
          collection: "notifications",
          data: notification,
        });

        // 发送事件，其他服务可监听（websocket / email）
        await this.broker.emit("notification.sent", notification);

        return { status: "success", notification };
      },
    },

    /**
     * 获取用户通知列表
     */
    list: {
      rest: "GET /list/:userId",
      params: {
        userId: "string",
      },
      async handler(ctx: Context<{ userId: string }>) {
        return ctx.call("db.find", {
          collection: "notifications",
          query: { userId: ctx.params.userId },
        });
      },
    },

    /**
     * 标记为已读
     */
    markRead: {
      rest: "POST /read",
      params: {
        id: "string",
      },
      async handler(ctx: Context<{ id: string }>) {
        await ctx.call("db.update", {
          collection: "notifications",
          query: { id: ctx.params.id },
          data: { read: true },
        });

        return { status: "success" };
      },
    },
  },

  /**
   * 监听系统事件（事件驱动）
   */
  events: {
    "user.created"(payload: any) {
      this.broker.call("notification.send", {
        userId: payload.userId,
        title: "Welcome 🎉",
        content: "Welcome to our platform!",
        type: "system",
      });
    },

    "permission.changed"(payload: any) {
      this.broker.call("notification.send", {
        userId: payload.userId,
        title: "Permission Updated",
        content: `Your role has been changed to ${payload.role}`,
        type: "security",
      });
    },
  },
};

export default NotificationService;
