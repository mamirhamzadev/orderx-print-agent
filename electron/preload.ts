import { contextBridge, ipcRenderer } from "electron";
import type { AgentStatusSnapshot } from "../service/protocol";
import type { UpdateState } from "./updater";

export type PrintAgentBridge = {
  getStatus: () => Promise<AgentStatusSnapshot>;
  setPendingCode: (code: string) => Promise<AgentStatusSnapshot>;
  unpair: () => Promise<AgentStatusSnapshot>;
  onStatus: (listener: (status: AgentStatusSnapshot) => void) => () => void;
  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  onUpdateState: (listener: (state: UpdateState) => void) => () => void;
};

const printAgent: PrintAgentBridge = {
  getStatus: () => ipcRenderer.invoke("agent:getStatus"),
  setPendingCode: (code: string) =>
    ipcRenderer.invoke("agent:setPendingCode", code),
  unpair: () => ipcRenderer.invoke("agent:unpair"),
  onStatus: (listener) => {
    const wrapped = (_event: unknown, status: AgentStatusSnapshot) => {
      listener(status);
    };
    ipcRenderer.on("agent:status", wrapped);
    return () => {
      ipcRenderer.removeListener("agent:status", wrapped);
    };
  },
  getUpdateState: () => ipcRenderer.invoke("update:getState"),
  checkForUpdates: () => ipcRenderer.invoke("update:check"),
  installUpdate: () => ipcRenderer.invoke("update:install"),
  onUpdateState: (listener) => {
    const wrapped = (_event: unknown, state: UpdateState) => {
      listener(state);
    };
    ipcRenderer.on("update:state", wrapped);
    return () => {
      ipcRenderer.removeListener("update:state", wrapped);
    };
  },
};

contextBridge.exposeInMainWorld("printAgent", printAgent);
