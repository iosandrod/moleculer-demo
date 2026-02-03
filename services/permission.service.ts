import type { Context, Service, ServiceSchema } from "moleculer";

interface RolePayload {
  userId?: string;
  role?: string;
  permission?: string;
}

interface PermissionResult {
  status: "success" | "failed";
  details?: any;
}

const PermissionService: ServiceSchema = {
  name: "permissions",
  settings: {
    roleField: "role",
  },

  workflows: {
    assignRole: {
      async handler(this: Service, ctx: Context<RolePayload>) {
        this.logger.info("Start assigning role. Job ID:", ctx.wf.jobId, ctx.params);

        // Assign role to user
        const roleResult = await ctx.call("permissions.addRole", {
          userId: ctx.params.userId,
          role: ctx.params.role,
        });

        if (roleResult.status !== "success") {
          throw new Error("Failed to assign role");
        }

        // Assign permission if provided
        let permResult: PermissionResult | null = null;
        if (ctx.params.permission) {
          permResult = await ctx.call("permissions.addPermission", {
            userId: ctx.params.userId,
            permission: ctx.params.permission,
          });
        }

        this.logger.info("Role and permission assigned successfully", {
          role: roleResult,
          permission: permResult,
        });
      },
    },
  },

  actions: {
    getRoles: {
      rest: "GET /roles",
      async handler(ctx) {
        // 模拟返回用户角色
        return [
          { userId: "u123", roles: ["admin", "editor"] },
          { userId: "u456", roles: ["viewer"] },
        ];
      },
    },

    getPermissions: {
      rest: "GET /permissions",
      async handler(ctx) {
        // 模拟返回用户权限
        return [
          { userId: "u123", permissions: ["read", "write", "delete"] },
          { userId: "u456", permissions: ["read"] },
        ];
      },
    },

    addRole: {
      rest: "POST /role/add",
      params: {
        userId: "string",
        role: "string",
      },
      async handler(ctx: Context<RolePayload>) {
        this.logger.info("Adding role", ctx.params.role, "to user", ctx.params.userId);
        // 模拟数据库保存
        return { status: "success", details: ctx.params };
      },
    },

    removeRole: {
      rest: "POST /role/remove",
      params: {
        userId: "string",
        role: "string",
      },
      async handler(ctx: Context<RolePayload>) {
        this.logger.info("Removing role", ctx.params.role, "from user", ctx.params.userId);
        return { status: "success", details: ctx.params };
      },
    },

    addPermission: {
      rest: "POST /permission/add",
      params: {
        userId: "string",
        permission: "string",
      },
      async handler(ctx: Context<RolePayload>) {
        this.logger.info(
          "Adding permission",
          ctx.params.permission,
          "to user",
          ctx.params.userId
        );
        return { status: "success", details: ctx.params };
      },
    },

    removePermission: {
      rest: "POST /permission/remove",
      params: {
        userId: "string",
        permission: "string",
      },
      async handler(ctx: Context<RolePayload>) {
        this.logger.info(
          "Removing permission",
          ctx.params.permission,
          "from user",
          ctx.params.userId
        );
        return { status: "success", details: ctx.params };
      },
    },

    checkPermission: {
      rest: "POST /permission/check",
      params: {
        userId: "string",
        permission: "string",
      },
      async handler(ctx: Context<RolePayload>) {
        this.logger.info(
          "Checking permission",
          ctx.params.permission,
          "for user",
          ctx.params.userId
        );
        // 模拟检查逻辑
        const hasPermission =
          ctx.params.userId === "u123" &&
          ["read", "write", "delete"].includes(ctx.params.permission || "");
        return { status: hasPermission ? "success" : "failed" };
      },
    },
  },
};

export default PermissionService;
