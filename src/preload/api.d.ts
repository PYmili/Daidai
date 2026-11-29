/**
 * 渲染器可调用的主进程 API。
 * 接入 IPC 时在这里声明方法，并在 src/preload/index.ts 中通过 contextBridge 暴露。
 */
export interface DaidaiApi {}
