import "moleculer";

declare module "moleculer" {
  interface ServiceSchema {
    workflows?: {
      [key: string]: WorkflowSchema;
    };
    testApi?: {
      name?: string;
    }; //
  }
  interface ServiceBroker {
    wf: WorkflowServiceBrokerMethods;
  }
  interface ActionSchema {
    auth?: "required" | null | undefined;
  }
}
