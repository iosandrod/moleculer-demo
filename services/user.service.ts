import type { Context, Service, ServiceSchema } from "moleculer";

interface UserPayload {
  username?: string;
  email?: string;
  password?: string;
  points?: number;
}

interface RegistrationResult {
  status: "wait" | "success" | "failed";
  userId: string;
}

interface LoginResult {
  status: "success" | "failed";
  token?: string;
  message?: string;
}

const UsersService: ServiceSchema = {
  name: "users",
  settings: {
    userField: "id",
  },

  workflows: {
    onboard: {
      async handler(this: Service, ctx: Context<UserPayload>) {
        this.logger.info("Start onboarding user. Job ID:", ctx.wf.jobId, ctx.params);

        const registrationResult = await ctx.call<RegistrationResult, Partial<UserPayload>>(
          "users.register",
          {
            username: ctx.params.username,
            email: ctx.params.email,
            password: ctx.params.password,
          }
        );

        if (registrationResult.status !== "wait") {
          this.logger.error("Registration failed", registrationResult);
          throw new Error("User registration failed");
        }

        await ctx.wf.waitForSignal("registrationFinished", registrationResult.userId, {
          timeout: "5m",
        });

        const pointsResult = await ctx.call("users.addPoints", {
          userId: registrationResult.userId,
          points: ctx.params.points || 100,
        });

        const emailResult = await ctx.call("users.sendWelcomeEmail", {
          userId: registrationResult.userId,
          email: ctx.params.email,
        });

        this.logger.info("User onboarded successfully", {
          registration: registrationResult,
          points: pointsResult,
          email: emailResult,
        });
      },
    },
  },

  actions: {
    getData: {
      rest: "GET /data",
      async handler(ctx) {
        return [
          { id: 1, username: "john_doe", email: "john@example.com" },
        ];
      },
    },

    create: {
      rest: "POST /create",
      params: {
        username: { type: "string", default: "john_doe" },
        email: { type: "string", default: "john@example.com" },
        password: { type: "string", default: "123456" },
        points: { type: "number", default: 100 },
      },
      async handler(ctx: Context<UserPayload>) {
        const job = await this.broker.wf.run("users.onboard", ctx.params);
        this.logger.info("User onboarding started. Job ID:", job.id);
        return job.id;
      },
    },

    login: {
      rest: "POST /login",
      params: {
        username: "string",
        password: "string",
      },
      async handler(ctx: Context<{ username: string; password: string }>): Promise<LoginResult> {
        const { username, password } = ctx.params;
        this.logger.info("User login attempt:", username);

        // 模拟用户验证
        if (username === "john_doe" && password === "123456") {
          // 模拟生成 token
          const token = "token_" + Math.random().toString(36).substr(2, 10);
          return { status: "success", token };
        } else {
          return { status: "failed", message: "Invalid username or password" };
        }
      },
    },

    register: {
      params: {
        username: "string",
        email: "string",
        password: "string",
      },
      async handler(ctx: Context<{ username: string; email: string; password: string }>) {
        this.logger.info("Processing registration...", ctx.params);
        return { status: "wait", userId: "u12345" };
      },
    },

    registrationFinished: {
      rest: "POST /registration/finished",
      params: {
        userId: { type: "string", default: "u12345" },
      },
      async handler(ctx: Context<{ userId: string }>) {
        this.logger.info("Registration finished for user", ctx.params.userId);
        await this.broker.wf.triggerSignal("registrationFinished", ctx.params.userId);
        return "OK";
      },
    },

    addPoints: {
      params: {
        userId: "string",
        points: "number",
      },
      async handler(ctx: Context<{ userId: string; points: number }>) {
        this.logger.info(`Adding ${ctx.params.points} points to user`, ctx.params.userId);
        return { status: "success", userId: ctx.params.userId, points: ctx.params.points };
      },
    },

    sendWelcomeEmail: {
      params: {
        userId: "string",
        email: "string",
      },
      async handler(ctx: Context<{ userId: string; email: string }>) {
        this.logger.info("Sending welcome email to", ctx.params.email);
        return { status: "success", userId: ctx.params.userId, email: ctx.params.email };
      },
    },
  },
};

export default UsersService;
