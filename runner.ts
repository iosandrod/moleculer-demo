/* moleculer
 * Copyright (c) 2019 MoleculerJS
 * MIT Licensed
 */

import fs from "fs";
import path from "path";
import os from "os";
import cluster from "cluster";
import kleur from "kleur";
import _ from "lodash";
import Args from "args";
import { inspect } from "util";

import { ServiceBroker } from "moleculer";
import { Utils as utils } from "moleculer";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
import * as globPkg from "glob"; //
const glob = globPkg.sync;

const stopSignals: NodeJS.Signals[] = [
  "SIGHUP",
  "SIGINT",
  "SIGQUIT",
  "SIGILL",
  "SIGTRAP",
  "SIGABRT",
  "SIGBUS",
  "SIGFPE",
  "SIGUSR1",
  "SIGSEGV",
  "SIGUSR2",
  "SIGTERM",
];

/* eslint-disable no-console */

const logger = {
  info(message: string) {
    console.log(kleur.grey("[Runner]"), kleur.green().bold(message));
  },
  error(err: unknown) {
    if (err instanceof Error) {
      console.error(kleur.grey("[Runner]"), kleur.red().bold(err.message), err);
    } else {
      console.error(kleur.grey("[Runner]"), kleur.red().bold(inspect(err)));
    }
  },
};

export default class MoleculerRunner {
  watchFolders: string[] = [];

  flags: any = null;
  config: any = null;
  servicePaths: string[] = [];
  broker: any = null;
  worker: any = null;

  /**
   * Process CLI flags
   */
  processFlags(procArgs: string[]) {
    Args.option("config", "Load the configuration from a file")
      .option("repl", "Start REPL mode", true) //
      .option(["H", "hot"], "Hot reload services if changed", false)
      .option("silent", "Silent mode. No logger", false)
      .option("env", "Load .env file from the current directory")
      .option("envfile", "Load a specified .env file")
      .option("instances", "Launch [number] instances node (load balanced)")
      .option("mask", "Filemask for service loading");

    this.flags = Args.parse(procArgs, {
      mri: {
        alias: {
          c: "config",
          r: "repl",
          H: "hot",
          s: "silent",
          e: "env",
          E: "envfile",
          i: "instances",
          m: "mask",
        },
        boolean: ["repl", "silent", "hot", "env"],
        string: ["config", "envfile", "mask"],
      },
      mainColor: "",
      subColor: "",
    });

    this.servicePaths = Args.sub ?? [];
  }

  /**
   * Load .env
   */
  loadEnvFile() {
    if (this.flags.env || this.flags.envfile) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const dotenv = require("dotenv");
        if (this.flags.envfile) dotenv.config({ path: this.flags.envfile });
        else dotenv.config();
      } catch {
        throw new Error("The 'dotenv' package is missing! Please install it.");
      }
    }
  }

  fixDriveLetterCase(s?: string) {
    if (s && process.platform === "win32" && /^[A-Z]:/.test(s)) {
      return s.charAt(0).toLowerCase() + s.slice(1);
    }
    return s;
  }

  /**
   * Load config file
   */
  async loadConfigFile(): Promise<any> {
    //
    let filePath: string | null = null;
    const configPath = process.env.MOLECULER_CONFIG || this.flags.config;
    if (configPath) {
      if (path.isAbsolute(configPath)) {
        //
        filePath = this.tryConfigPath(configPath);
      } else {
        let _p = path.resolve(process.cwd(), configPath); //
        filePath = this.tryConfigPath(_p);
        if (!filePath) {
          filePath = this.tryConfigPath(configPath, true);
        }
      }
      if (!filePath) {
        throw new Error(`Config file not found: ${configPath}`);
      }
    }

    if (!filePath) {
      filePath = this.tryConfigPath(
        path.resolve(process.cwd(), "moleculer.config.js")
      );
    }
    if (!filePath) {
      filePath = this.tryConfigPath(
        path.resolve(process.cwd(), "moleculer.config.json")
      );
    }

    if (!filePath) return {};

    const ext = path.extname(filePath);

    switch (ext) {
      case ".js":
      case ".json":
      case ".ts": {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const content = require(filePath);
        const mod =
          content?.__esModule && content.default ? content.default : content;
        return utils.isFunction(mod) ? mod.call(this) : mod;
      }
      default:
        throw new Error(`Not supported file extension: ${ext}`);
    }
  }

  tryConfigPath(configPath: string, startFromCwd = false): string | null {
    try {
      return require.resolve(
        configPath,
        startFromCwd ? { paths: [process.cwd()] } : undefined
      );
    } catch (er) {
      let _e: any = er; //
      console.log(_e?.message); //
      return null;
    }
  }

  normalizeEnvValue(value: string) {
    if (value === "true" || value === "false") return value === "true";
    if (!isNaN(Number(value))) return Number(value);
    return value;
  }

  overwriteFromEnv(obj: any, prefix?: string): any {
    Object.keys(obj).forEach((key) => {
      const envName = ((prefix ? prefix + "_" : "") + key).toUpperCase();

      if (process.env[envName]) {
        obj[key] = this.normalizeEnvValue(process.env[envName]!);
      }

      if (utils.isPlainObject(obj[key])) {
        obj[key] = this.overwriteFromEnv(
          obj[key],
          (prefix ? prefix + "_" : "") + key
        );
      }
    });

    if (!prefix) {
      Object.keys(process.env)
        .filter((k) => k.startsWith("MOL_"))
        .forEach((k) => {
          const dotted = k
            .substring(4)
            .split("__")
            .map((s) => _.camelCase(s))
            .join(".");
          obj = utils.dotSet(
            obj,
            dotted,
            this.normalizeEnvValue(process.env[k]!)
          );
        });
    }

    return obj;
  }

  mergeOptions(configFromFile: any) {
    this.config = _.defaultsDeep(configFromFile, ServiceBroker.defaultOptions);

    this.config = this.overwriteFromEnv(this.config);

    if (this.flags.silent) this.config.logger = false;
    if (this.flags.hot) this.config.hotReload = true;
  }

  isDirectory(p: string) {
    try {
      return fs.lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  }

  isServiceFile(p: string) {
    try {
      return !fs.lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  }
  async startServiceWithOwnBroker(serviceFile: string) {
    const broker = new ServiceBroker({
      ...this.config,
      nodeID: `${this.config.nodeID || utils.getNodeID()}-${path.basename(
        serviceFile,
        path.extname(serviceFile)
      )}`,
    });

    broker.runner = this;
    broker.loadService(serviceFile);

    await broker.start();

    if (this.flags.repl) {
      broker.repl();
    }

    return broker;
  }
  loadServicesBroker(_folder = "./services", _fileMask = "**/*.service.js") {
    // if (1 == 1) {
    //   return; //
    // }
    if (cluster.isPrimary) {
      return;
    }
    let filepath = process.env.filepath;
    console.log(filepath, "test_path"); //
    if (filepath) {
      console.log(filepath, "test_path");
    } else {
      return;
    }
    this.watchFolders.length = 0;
    let fileMask = _fileMask || "**/*.service.ts";
    const serviceDir = process.env.SERVICEDIR || "";
    const svcDir = path.isAbsolute(serviceDir)
      ? serviceDir
      : path.resolve(process.cwd(), serviceDir); //
    let serviceFiles;
    let folder = _folder || svcDir;
    if (Array.isArray(fileMask)) {
      serviceFiles = fileMask.map((f) => path.join(folder, f));
    } else {
      let baseDir = path.resolve(folder);
      serviceFiles = glob(fileMask, {
        cwd: baseDir, // 从 baseDir 开始查找
        nodir: true, // 只返回文件
        absolute: true, // 返回绝对路径
        dot: true, // 包括以 . 开头的文件
      });
    }
    serviceFiles.forEach((s) => {
      let config = _.cloneDeep(this.config);
      config.metrics = {
        enable: false,
      }; //
      config.mixin;
      config.nodeID = `${config.nodeID || utils.getNodeID()}-${path.basename(
        s,
        path.extname(s)
      )}`;
      let broker = new ServiceBroker(config);
      broker.loadService(s); //
      broker.start().then(() => {
        //
        console.log(`${s} start success`); //
      });
    });
  }
  /**
   * Load services (完整逻辑)
   */
  loadServices() {
    this.watchFolders.length = 0;
    const fileMask = this.flags.mask || "**/*.service.ts";
    const serviceDir = process.env.SERVICEDIR || "";
    const svcDir = path.isAbsolute(serviceDir)
      ? serviceDir
      : path.resolve(process.cwd(), serviceDir);

    let patterns = this.servicePaths;

    if (process.env.SERVICES || process.env.SERVICEDIR) {
      if (this.isDirectory(svcDir) && !process.env.SERVICES) {
        this.loadServicesBroker(svcDir, fileMask);
        if (this.config.hotReload) this.watchFolders.push(svcDir);
      } else if (process.env.SERVICES) {
        patterns = process.env.SERVICES.split(",");
      }
    }

    if (patterns.length > 0) {
      let serviceFiles: string[] = [];

      patterns
        .map((s) => s.trim())
        .forEach((p) => {
          const skipping = p.startsWith("!");
          if (skipping) p = p.slice(1);

          if (p.startsWith("npm:")) {
            this.loadNpmModule(p.slice(4));
            return;
          }

          let files: string[] = [];
          const svcPath = path.isAbsolute(p) ? p : path.resolve(svcDir, p);

          if (this.isDirectory(svcPath)) {
            if (this.config.hotReload) this.watchFolders.push(svcPath);
            files = glob(`${svcPath}/${fileMask}`, { absolute: true });
          } else if (this.isServiceFile(svcPath)) {
            files = [svcPath];
          } else if (this.isServiceFile(`${svcPath}.service.js`)) {
            files = [`${svcPath}.service.js`];
          } else {
            files = glob(p, { cwd: svcDir, absolute: true });
          }
          if (skipping) {
            serviceFiles = serviceFiles.filter((f) => !files.includes(f));
          } else {
            serviceFiles.push(...files);
          } //
        });
      _.uniq(serviceFiles).forEach((f) => {
        this.broker.loadService(f);
      });
    }
  }

  loadNpmModule(name: string) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const svc = require(name);
    return this.broker.createService(svc);
  }

  startWorkers(instances?: number) {
    let stopping = false;

    cluster.on("exit", (worker, code) => {
      if (!stopping) {
        if (process.env.NODE_ENV === "production" && code !== 0) {
          logger.info(`Worker #${worker.id} restarting...`);
          cluster.fork();
        } else {
          process.exit(code ?? 0);
        }
      }
    });

    const count =
      Number.isInteger(instances) && instances! > 0
        ? instances!
        : os.cpus().length;

    logger.info(`Starting ${count} workers...`);
    for (let i = 0; i < count; i++) cluster.fork();

    stopSignals.forEach((signal) => {
      process.on(signal, () => {
        stopping = true;
        cluster.disconnect(() => process.exit(0));
      });
    });
  }

  startBroker() {
    if (cluster.isPrimary) {
      this.worker = cluster.worker ?? null;
      if (this.worker) {
        this.config.nodeID =
          (this.config.nodeID || utils.getNodeID()) + "-" + this.worker.id;
      }

      this.broker = new ServiceBroker({ ...this.config });
      this.broker.runner = this;
    //   this.loadServices();
      if (this.watchFolders.length > 0) {
        this.broker.runner.folders = this.watchFolders;
      }
      return this.broker.start().then(() => {
        if (this.flags.repl && (!this.worker || this.worker.id === 1)) {
          this.broker.repl();
        }
        return this.broker; //
      });
    } else {
      // console.log(process.env.filename)///
      this.broker = new ServiceBroker({
        ...this.config,
        metrics: {
          enabled: false,
        },
      }); //
      this.broker.runner = this;
      this.broker.loadService(process.env.filename); //
      return this.broker.start().then(() => {
        console.log("worker start"); //
      });
    }
  }

  private _run() {
    return Promise.resolve()
      .then(() => this.loadEnvFile())
      .then(() => this.loadConfigFile())
      .then((cfg) => {
        this.mergeOptions(cfg);
      })
      .then(() => this.startBroker())
      .catch((err) => {
        logger.error(err); //
        // logger.error(err);
        // process.exit(1);
      });
  }

  restartBroker() {
    if (this.broker && this.broker.started) {
      return this.broker
        .stop()
        .catch((err: unknown) => logger.error(err))
        .then(() => this._run());
    }
    return this._run();
  }

  start(args: string[]) {
    if (cluster.isPrimary) {
      return Promise.resolve()
        .then(() => this.processFlags(args))
        .then(() => {
          if (this.flags.instances !== undefined && cluster.isPrimary) {
            return this.startWorkers(this.flags.instances);
          }
          return this._run();
        })
        .then(() => {
          //
        });
    } else {
      return Promise.resolve()
        .then(() => this.processFlags(args))
        .then(() => {
          if (this.flags.instances !== undefined && cluster.isPrimary) {
            return this.startWorkers(this.flags.instances);
          }
          return this._run();
        })
        .then(() => {
          //
        });
    }
  }
}
function main() {
  const n = new MoleculerRunner(); //
  n.start(process.argv);
  if (cluster.isPrimary) {
    let fileMask = "**/*.service.ts";
    const serviceDir = process.env.SERVICEDIR || "";
    const svcDir = path.isAbsolute(serviceDir)
      ? serviceDir
      : path.resolve(process.cwd(), serviceDir); //
    let serviceFiles;
    let folder = svcDir;
    if (Array.isArray(fileMask)) {
      serviceFiles = fileMask.map((f) => path.join(folder, f));
    } else {
      let baseDir = path.resolve(folder);
      serviceFiles = glob(fileMask, {
        cwd: baseDir, // 从 baseDir 开始查找
        nodir: true, // 只返回文件
        absolute: true, // 返回绝对路径
        dot: true, // 包括以 . 开头的文件
      });
    }
    let arr: any[] = [];
    let startFork = (s: string) => {
      let w = cluster.fork({
        filename: s,
      });
      w.on("exit", (code, signal) => {
        logger.info(`Worker #${w.id} ${s} restarting...`);
        startFork(s);
      });
    };
    serviceFiles.forEach((s) => {
      startFork(s); //
    }); //
  }
}
main();
