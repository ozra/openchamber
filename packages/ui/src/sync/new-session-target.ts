import { CHAT_DRAFT_PROJECT_ID } from "@/lib/chatDirectories"
import { isVSCodeRuntime } from "@/lib/desktop"
import { isVSCodeWithoutWorkspace } from "@/lib/vscodeBootstrap"
import type { NewSessionDraftState } from "./session-ui-store"

export function resolveNewSessionTarget(
  options: Partial<NewSessionDraftState> | undefined,
  explicitDirectoryIsChat: boolean,
  canRestoreProject: boolean,
): NewSessionDraftState["target"] {
  if (isVSCodeRuntime()) return isVSCodeWithoutWorkspace() ? "chat" : "project"
  if (options?.target) return options.target
  if (options?.selectedProjectId === CHAT_DRAFT_PROJECT_ID) return "chat"
  if (options?.selectedProjectId !== undefined) return "project"
  if (options?.directoryOverride !== undefined) return explicitDirectoryIsChat ? "chat" : "project"
  return canRestoreProject ? "project" : "chat"
}
