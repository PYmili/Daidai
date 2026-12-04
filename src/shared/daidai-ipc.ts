import type { DaidaiManifestSummary } from './daidai-manifest'

/** `daidai:list-manifests` 的只读响应；清单内容始终来自主进程。 */
export interface DaidaiManifestList {
  readonly manifests: readonly DaidaiManifestSummary[]
  readonly warnings: readonly string[]
}
